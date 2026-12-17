import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../index.js'

const ROUTE = '/api/dsh-audio-viewer-91564f83/attachment'
const FILE_ROUTE = '/api/dsh-audio-viewer-91564f83/file'
const STREAM_INFO_ROUTE = '/api/dsh-audio-viewer-91564f83/stream-info'
const ID = 'a'.repeat(64)
const NAME = 'voice sample.mp3'
const BYTES = new TextEncoder().encode('0123456789abcdef')
const REF = { attachmentId: ID, name: NAME, bytes: BYTES.byteLength }

function fixture({ events, bytes = BYTES } = {}) {
  const effects = []
  let route
  let fileRoute
  let streamInfoRoute
  const calls = { readSession: 0, readFile: 0, stat: 0, readBytes: 0 }
  const ctx = {
    effect(fn, label) {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    connection: {
      fetch: {
        register(value) {
          if (value.path === ROUTE) route = value
          else if (value.path === FILE_ROUTE) fileRoute = value
          else if (value.path === STREAM_INFO_ROUTE) streamInfoRoute = value
          else assert.fail(`unexpected route ${value.path}`)
          return () => { route = undefined; fileRoute = undefined; streamInfoRoute = undefined }
        },
      },
    },
    sessionQuery: {
      async readSession(sessionId) {
        calls.readSession += 1
        if (sessionId !== 'session-1') throw new Error('not found')
        return {
          session: { id: sessionId },
          events: events ?? [
            {
              type: 'user/message',
              data: {
                content: [
                  { type: 'text', text: 'Listen to this' },
                  { type: 'file', attachment: REF },
                ],
              },
            },
          ],
        }
      },
    },
    attachments: {
      async *readFileStream(ref, signal) {
        calls.readFile += 1
        assert.deepEqual(ref, REF)
        for (let offset = 0; offset < bytes.length; offset += 3) {
          if (signal?.aborted) throw signal.reason ?? new Error('aborted')
          yield bytes.subarray(offset, offset + 3)
        }
      },
    },
    workspaceFiles: {
      async scopeOf(sessionId) {
        if (sessionId !== 'session-1') return undefined
        return { workspaceRoot: 'F:\\work' }
      },
      async stat(_scope, path) {
        calls.stat += 1
        return { absolutePath: path, version: 'v1', bytes: bytes.byteLength }
      },
      async readBytes(_scope, path, options) {
        calls.readBytes += 1
        const offset = options?.range?.offset ?? 0
        const length = options?.range?.length ?? (bytes.byteLength - offset)
        const data = bytes.slice(offset, offset + length)
        return {
          absolutePath: path, version: 'v1', bytes: bytes.byteLength,
          offset, data, eof: offset + data.byteLength >= bytes.byteLength,
        }
      },
    },
  }
  apply(ctx)
  assert.ok(route)
  assert.ok(fileRoute)
  assert.ok(streamInfoRoute)
  return { route, fileRoute, streamInfoRoute, ctx, calls }
}

function request(query = { sessionId: 'session-1', attachmentId: ID, name: NAME, bytes: String(REF.bytes) }, init = {}) {
  const url = new URL(ROUTE, 'http://127.0.0.1')
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, value)
  }
  return new Request(url, init)
}

function fileRequest(query = { sessionId: 'session-1', path: 'F:\\work\\clip.mp3' }, init = {}) {
  const url = new URL(FILE_ROUTE, 'http://127.0.0.1')
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, value)
  }
  return new Request(url, init)
}

test('registers one authenticated exact GET/HEAD route', () => {
  const { route, ctx, calls } = fixture()
  assert.equal(route.path, ROUTE)
  assert.deepEqual(route.methods, ['GET', 'HEAD'])
  assert.equal(route.requestBody, 'buffered')
  assert.equal(typeof route.fetch, 'function')
  assert.equal(typeof ctx.effect, 'function')
  assert.equal(calls.readSession, 0)
})

test('serves a referenced audio attachment byte-for-byte', async () => {
  const { route, calls } = fixture()
  const response = await route.fetch(request())
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'audio/mpeg')
  assert.equal(response.headers.get('content-length'), String(BYTES.byteLength))
  assert.equal(response.headers.get('accept-ranges'), 'bytes')
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.match(response.headers.get('content-security-policy') ?? '', /sandbox/)
  assert.match(response.headers.get('cache-control') ?? '', /private/)
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), BYTES)
  assert.equal(calls.readFile, 1)
})

test('serves HEAD metadata without a body or a file read', async () => {
  const { route, calls } = fixture()
  const response = await route.fetch(request(undefined, { method: 'HEAD' }))
  assert.equal(response.status, 200)
  assert.equal(response.body, null)
  assert.equal(response.headers.get('content-length'), String(BYTES.byteLength))
  assert.equal(response.headers.get('content-type'), 'audio/mpeg')
  assert.equal(calls.readFile, 0)
})

test('answers a single byte range with 206 and Content-Range', async () => {
  const { route } = fixture()
  const response = await route.fetch(request(undefined, { headers: { Range: 'bytes=2-9' } }))
  assert.equal(response.status, 206)
  assert.equal(response.headers.get('content-range'), `bytes 2-9/${BYTES.byteLength}`)
  assert.equal(response.headers.get('content-length'), '8')
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), BYTES.subarray(2, 10))
})

test('supports open-ended and suffix ranges', async () => {
  const { route } = fixture()
  const open = await route.fetch(request(undefined, { headers: { Range: 'bytes=12-' } }))
  assert.equal(open.status, 206)
  assert.deepEqual(new Uint8Array(await open.arrayBuffer()), BYTES.subarray(12))
  const suffix = await route.fetch(request(undefined, { headers: { Range: 'bytes=-5' } }))
  assert.equal(suffix.status, 206)
  assert.equal(suffix.headers.get('content-range'), `bytes 11-15/${BYTES.byteLength}`)
  assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()), BYTES.subarray(-5))
})

test('refuses unsatisfiable and multi-range requests with 416', async () => {
  const { route, calls } = fixture()
  for (const Range of ['bytes=16-', 'bytes=8-3', 'bytes=-0', 'bytes=0-1,4-5', 'items=0-1']) {
    const response = await route.fetch(request(undefined, { headers: { Range } }))
    assert.equal(response.status, 416, Range)
    assert.equal(response.headers.get('content-range'), `bytes */${BYTES.byteLength}`)
    assert.equal(calls.readFile, 0)
  }
})

test('only serves audio file blocks that the named session actually references', async () => {
  const { route, calls } = fixture()
  const cases = [
    [request({ sessionId: 'other', attachmentId: ID, name: NAME, bytes: String(REF.bytes) }), 404],
    [request({ sessionId: 'session-1', attachmentId: 'b'.repeat(64), name: NAME, bytes: String(REF.bytes) }), 404],
    [request({ sessionId: 'session-1', attachmentId: ID, name: 'other.mp3', bytes: String(REF.bytes) }), 404],
    [request({ sessionId: 'session-1', attachmentId: ID, name: NAME, bytes: '2' }), 404],
    [request({ sessionId: 'session-1', attachmentId: ID, name: 'notes.txt', bytes: String(REF.bytes) }), 403],
  ]
  for (const [input, status] of cases) {
    const response = await route.fetch(input)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
  }
  assert.equal(calls.readFile, 0)

  const txt = new TextEncoder().encode('not audio')
  const nonAudio = fixture({
    bytes: txt,
    events: [{ type: 'user/message', data: { content: [{ type: 'file', attachment: { attachmentId: ID, name: 'notes.txt', bytes: txt.length } }] } }],
  })
  const refused = await nonAudio.route.fetch(request({ sessionId: 'session-1', attachmentId: ID, name: 'notes.txt', bytes: String(txt.length) }))
  assert.equal(refused.status, 403)
  assert.equal(nonAudio.calls.readFile, 0)
})

test('also finds audio file blocks in assistant messages and earlier log entries', async () => {
  const { route } = fixture({
    events: [
      { type: 'user/message', data: { content: [{ type: 'file', attachment: REF }] } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'later' }] } } },
    ],
  })
  const response = await route.fetch(request())
  assert.equal(response.status, 200)
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), BYTES)
})

test('rejects malformed parameters and unsupported methods with no-store errors', async () => {
  const { route, calls } = fixture()
  const invalid = [
    request({ sessionId: undefined, attachmentId: ID, name: NAME, bytes: String(REF.bytes) }),
    request({ sessionId: 'session-1', attachmentId: ID, name: '', bytes: String(REF.bytes) }),
    request({ sessionId: 'session-1', attachmentId: ID, name: NAME, bytes: '-1' }),
    request({ sessionId: 'session-1', attachmentId: ID, name: NAME, bytes: '1.5' }),
    request({ sessionId: 'session-1', attachmentId: ID, name: NAME, bytes: '0' }),
  ]
  for (const input of invalid) {
    const response = await route.fetch(input)
    assert.equal(response.status, 400)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
  }
  const post = await route.fetch(new Request(`http://127.0.0.1${ROUTE}`, { method: 'POST', body: 'x' }))
  assert.equal(post.status, 405)
  assert.equal(post.headers.get('allow'), 'GET, HEAD')
  assert.equal(calls.readSession, 0)
  assert.equal(calls.readFile, 0)
})

test('a null or corrupt session log cannot leak file bytes', async () => {
  const { route, calls } = fixture({ events: [null, { type: 'user/message', data: { content: [{ type: 'file', attachment: null }] } }] })
  const response = await route.fetch(request())
  assert.equal(response.status, 404)
  assert.equal(calls.readFile, 0)
})

const DELIVERED = 'F:\\work\\clip.mp3'
const deliveredEvents = [
  { type: 'deliverables/presented', data: { files: [{ path: DELIVERED, description: 'clip' }] } },
]

test('streams a delivered audio file with range and HEAD support', async () => {
  const { fileRoute, calls } = fixture({ events: deliveredEvents })
  const response = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: DELIVERED }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'audio/mpeg')
  assert.equal(response.headers.get('content-length'), String(BYTES.byteLength))
  assert.equal(response.headers.get('accept-ranges'), 'bytes')
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), BYTES)
  assert.equal(calls.readBytes, 1)

  const ranged = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: DELIVERED }, { headers: { Range: 'bytes=2-5' } }))
  assert.equal(ranged.status, 206)
  assert.equal(ranged.headers.get('content-range'), `bytes 2-5/${BYTES.byteLength}`)
  assert.deepEqual(new Uint8Array(await ranged.arrayBuffer()), BYTES.slice(2, 6))

  const head = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: DELIVERED }, { method: 'HEAD' }))
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), String(BYTES.byteLength))
  assert.equal((await head.arrayBuffer()).byteLength, 0)
})

test('only streams delivered audio names, not arbitrary audio paths', async () => {
  const { fileRoute, calls } = fixture({ events: deliveredEvents })
  const unknown = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: 'F:\\work\\other.mp3' }))
  assert.equal(unknown.status, 404)
  const text = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: 'F:\\work\\notes.txt' }))
  assert.equal(text.status, 403)
  const missing = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: undefined }))
  assert.equal(missing.status, 400)
  assert.equal(calls.readBytes, 0)
})

test('delivered audio responses are bounded to a seekable byte chunk', async () => {
  const big = new Uint8Array(1024 * 1024 + 10)
  big.fill(7)
  const { fileRoute } = fixture({ events: deliveredEvents, bytes: big })
  const first = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: DELIVERED }))
  assert.equal(first.status, 206)
  assert.equal(first.headers.get('content-range'), `bytes 0-1048575/${big.byteLength}`)
  assert.equal(first.headers.get('content-length'), '1048576')
  const firstBody = new Uint8Array(await first.arrayBuffer())
  assert.equal(firstBody.byteLength, 1048576)
  const tail = await fileRoute.fetch(fileRequest({ sessionId: 'session-1', path: DELIVERED }, { headers: { Range: 'bytes=1048576-' } }))
  assert.equal(tail.status, 206)
  assert.equal(tail.headers.get('content-range'), `bytes 1048576-1048585/${big.byteLength}`)
  assert.equal((await tail.arrayBuffer()).byteLength, 10)
})
