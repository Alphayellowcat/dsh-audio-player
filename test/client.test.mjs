import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Script } from 'node:vm'
import vm from 'node:vm'

const PACKAGE = '@dsh-local/view-91564f83-10eb-4044-a494-6e6bdf0dde8e'
const TAB_KIND = `${PACKAGE}:audio-preview`
const TAB_ID = `${PACKAGE}:audio-preview-tab`
const NODE_KIND = `${PACKAGE}:audio-cards`

const source = readFileSync(resolve(import.meta.dirname, '../client.js'), 'utf8')
const sandbox = {
  window: { __ModuleLoader__: { load() {} } },
  console,
  URL,
  URLSearchParams,
  Blob,
  Uint8Array,
  Date,
  Math,
  Number,
  String,
  Object,
  Array,
  Set,
  Map,
  JSON,
  Error,
  Promise,
  setTimeout,
  clearTimeout,
}
const context = vm.createContext(sandbox)
let definition
sandbox.window.__ModuleLoader__.load = value => { definition = value }
new Script(source, { filename: 'client.js' }).runInContext(context)

const hookNames = [
  'createElement', 'useCallback', 'useEffect', 'useMemo', 'useRef', 'useState', 'useSyncExternalStore',
]
const stubReact = {
  createElement(type, props, ...children) {
    return { type, props: { ...(props ?? {}), children } }
  },
  ...Object.fromEntries(hookNames.filter(name => name !== 'createElement').map(name => [name, () => undefined])),
}
const client = definition.factory(name => {
  if (name === 'react') return stubReact
  throw new Error(`unexpected runtime import: ${name}`)
})
const {
  audioItemsFromContent, linksInText, sourceFromUrl, audioMimeFromName, videoMimeFromName,
  typeBadge, formatTime, formatBytes, isAudioFile, sanitizeSource,
} = client.__test

const ID = 'a'.repeat(64)
const MP3 = { attachmentId: ID, name: 'meeting.mp3', bytes: 2048 }
const TXT = { attachmentId: 'b'.repeat(64), name: 'notes.txt', bytes: 5 }
// Values returned from the vm realm have that realm's Object/Array prototypes.
const plain = value => JSON.parse(JSON.stringify(value))

test('the built artifact is the package ModuleLoader id and only imports React', () => {
  assert.equal(definition.id, PACKAGE)
  assert.equal(typeof definition.factory, 'function')
  assert.deepEqual(plain(client.inject), ['slots', 'locale', 'uiConversation', 'sidebarRight', 'sidebarRightTabs', 'remote', 'remote.workspaceFiles', 'documentPreviews'])
  assert.equal(typeof client.apply, 'function')
  assert.doesNotMatch(source, /require\(['"](?!react['"])/)
})

test('recognizes common audio types and ignores other file attachments', () => {
  assert.equal(audioMimeFromName('Voice.MP3'), 'audio/mpeg')
  assert.equal(audioMimeFromName('a.flac'), 'audio/flac')
  assert.equal(audioMimeFromName('a.m4a'), 'audio/mp4')
  assert.equal(audioMimeFromName('a.wav'), 'audio/wav')
  assert.equal(audioMimeFromName('a.mp4'), undefined)
  assert.equal(videoMimeFromName('Clip.MP4'), 'video/mp4')
  assert.equal(videoMimeFromName('clip.webm'), 'video/webm')
  assert.equal(videoMimeFromName('a.mp3'), undefined)
  assert.equal(audioMimeFromName('a'), undefined)
  assert.equal(typeBadge('a.mp3', 'audio/mpeg'), 'MP3')
  assert.equal(typeBadge('noext', 'audio/ogg'), 'OGG')
  assert.equal(typeBadge('noext', ''), 'AUDIO')
})

test('projects durable audio FileBlocks and text links in source order without duplicates', () => {
  const content = [
    { type: 'text', text: 'Hear [the clip](https://cdn.example/a.mp3?x=1&amp;y=2) and ![image](https://cdn.example/a.mp3).' },
    { type: 'file', attachment: MP3 },
    { type: 'file', attachment: TXT },
    {
      type: 'text',
      text: 'Again https://cdn.example/a.mp3?x=1&y=2 and <https://cdn.example/b.ogg>.',
    },
  ]
  const items = audioItemsFromContent(content)
  assert.equal(items.length, 3)
  assert.deepEqual(plain(items.map(item => [item.kind, item.name, item.mime])), [
    ['url', 'a.mp3', 'audio/mpeg'],
    ['attachment', 'meeting.mp3', 'audio/mpeg'],
    ['url', 'b.ogg', 'audio/ogg'],
  ])
  assert.equal(items[0].url, 'https://cdn.example/a.mp3?x=1&y=2')
  assert.equal(items[1].attachment.attachmentId, ID)
  assert.equal(items[1].size, 2048)
})

test('finds Markdown references and excludes code spans and fenced examples', () => {
  const text = [
    'Listen [here][clip] and `[not](https://code.example/no.mp3)`.',
    '```markdown',
    '[not this](https://code.example/no.wav)',
    '```',
    'Also https://media.example/path/stream.flac).',
    '',
    '[clip]: https://media.example/path/clip.m4a "Title"',
  ].join('\n')
  const links = linksInText(text)
  assert.deepEqual(plain(links.map(link => link.name)), ['clip.m4a', 'stream.flac'])
})

test('only accepts HTTP(S) links with supported audio suffixes', () => {
  assert.equal(sourceFromUrl('not-a-url'), null)
  assert.equal(sourceFromUrl('file:///tmp/a.mp3'), null)
  assert.equal(sourceFromUrl('data:audio/mp3;base64,AAAA'), null)
  assert.equal(sourceFromUrl('/relative/a.mp3'), null)
  assert.equal(sourceFromUrl('javascript:alert(1)//a.mp3'), null)
  assert.equal(sourceFromUrl('https://example.com/a.mp4'), null)
  assert.equal(sourceFromUrl('https://example.com/%E9%9F%B3%E9%A2%91%20demo.wav').name, '音频 demo.wav')
  assert.equal(sourceFromUrl('//example.com/a.mp3').url, 'http://example.com/a.mp3')
})

test('formats duration with minutes, hours, and unknown total', () => {
  assert.equal(formatTime(0), '0:00')
  assert.equal(formatTime(9.9), '0:09')
  assert.equal(formatTime(61), '1:01')
  assert.equal(formatTime(3661), '1:01:01')
  assert.equal(formatTime(Number.NaN), '--:--')
  assert.equal(formatTime(Number.POSITIVE_INFINITY), '--:--')
  assert.equal(formatTime(-1), '--:--')
  assert.equal(formatBytes(1024), '1.0 KB')
  assert.equal(formatBytes(10 * 1024 * 1024), '10 MB')
})

test('accepts audio files by MIME or known suffix and rejects video, images, and text', () => {
  const file = (name, type) => ({ name, type, size: 1 })
  assert.equal(isAudioFile(file('a.bin', 'audio/ogg')), true)
  assert.equal(isAudioFile(file('a.mp3', '')), true)
  assert.equal(isAudioFile(file('a.wav', 'application/octet-stream')), true)
  assert.equal(isAudioFile(file('a.mp4', 'video/mp4')), false)
  assert.equal(isAudioFile(file('a.png', 'image/png')), false)
  assert.equal(isAudioFile(file('a.mp3', 'image/png')), false)
  assert.equal(isAudioFile(file('a.txt', 'text/plain')), false)
  assert.equal(isAudioFile(file('a.weba', 'audio/webm')), true)
})

test('sanitizes persisted preview sources and rejects malformed shapes', () => {
  const url = { key: 'url:https://example.com/a.mp3', kind: 'url', name: 'a.mp3', mime: 'audio/mpeg', url: 'https://example.com/a.mp3' }
  assert.deepEqual(plain(sanitizeSource(url)), url)
  assert.equal(sanitizeSource({ ...url, url: 'file:///a.mp3' }), null)
  assert.equal(sanitizeSource({ ...url, kind: 'other' }), null)
  assert.equal(sanitizeSource({ ...url, kind: 'local', localId: '' }), null)
  assert.equal(sanitizeSource({ key: `file:${ID}`, kind: 'attachment', name: 'a.exe', mime: 'application/octet-stream', attachment: { attachmentId: ID, name: 'a.exe', bytes: 1 } }), null)
})

test('registers its own node, tail, document renderer, tab, title, and body without a local shelf', () => {
  const store = {
    effects: [], slots: new Map(), events: [], types: [], opened: [], focused: [], closed: [],
    documentPreviews: [],
    inventory: [{ sessionId: 's1', tabId: 'tab1', kind: 'browser', contentId: 'unrelated' }],
  }
  const t = key => key
  let currentSession
  const ctx = {
    effect(fn, label) {
      const cleanup = fn()
      const record = { label, cleanup }
      store.effects.push(record)
      return () => { void cleanup?.() }
    },
    locale: { bind: () => t, register: (ns, dicts) => { assert.equal(ns, 'dshAudioViewer'); assert.ok(dicts.zh['shelf.title']); return () => {} } },
    uiConversation: { events: { register(definition) { store.events.push(definition); return () => {} } } },
    slots: {
      inject(name, callback) { callback(); return () => {} },
      register(options, component) {
        store.slots.set(`${options.name}:${options.key ?? options.id}`, { options, component })
        return () => {}
      },
    },
    sidebarRightTabs: { register(definition) { store.types.push(definition); return () => {} } },
    remote: { workspaceFiles: { readBytes: async () => ({ ok: false, error: { message: 'unused in this test' } }) } },
    documentPreviews: { register(definition) { store.documentPreviews.push(definition); return () => {} } },
    sidebarRight: {
      mounted: { getSnapshot: () => currentSession },
      openTabs: { getSnapshot: () => store.inventory },
      openTab(kind, options) {
        store.opened.push({ kind, options })
        store.inventory.push({ sessionId: 's1', tabId: 'tab-new', kind, contentId: 'content' })
      },
      focus(tabId) { store.focused.push(tabId) },
      active() { return store.focused.length > 0 ? { kind: TAB_KIND } : undefined },
      closeIn(sessionId, tabId) { store.closed.push({ sessionId, tabId }) },
    },
  }
  client.apply(ctx)

  assert.equal(store.events.length, 1)
  const d = store.events[0]
  assert.equal(d.kind, NODE_KIND)
  assert.equal(d.target, 'chat')
  assert.ok(store.slots.has(`conversation.chat.node:${NODE_KIND}`))
  assert.ok(!store.slots.has(`conversation.input.dock:${PACKAGE}:local-audio`))
  assert.ok(store.slots.has(`conversation.chat.turnTail:${PACKAGE}:delivered-audio`))
  assert.ok(store.slots.has(`sidebar.right.pane.tab.title:${TAB_ID}`))
  assert.ok(store.slots.has(`sidebar.right.pane.tab:${TAB_ID}`))
  assert.deepEqual(store.documentPreviews.map(definition => [definition.id, definition.loading, definition.priority]), [
    [`${PACKAGE}:audio-document`, 'bytes-complete', 'extension'],
    [`${PACKAGE}:video-document`, 'renderer', 'extension'],
  ])
  assert.ok(store.documentPreviews[0].extensions.includes('mp3'))
  assert.ok(store.documentPreviews[0].binaryExtensions.includes('flac'))
  assert.ok(store.documentPreviews[1].extensions.includes('mp4'))
  assert.ok(store.documentPreviews[1].binaryExtensions.includes('webm'))
  assert.ok(store.slots.has(`sidebar.right.tab.document:${PACKAGE}:audio-document`))
  assert.ok(store.slots.has(`sidebar.right.tab.document:${PACKAGE}:video-document`))
  assert.equal(store.types.length, 1)
  assert.equal(store.types[0].kind, TAB_KIND)
  assert.equal(store.types[0].id, TAB_ID)
  assert.equal(store.types[0].multiple, false)
  assert.equal(store.types[0].title(), 'preview.title')

  // A plain message and an assistant message with only ordinary text do not match.
  assert.equal(d.match({ type: 'user/message', surfaceOp: 'append', data: { id: 'm1', source: { kind: 'user' }, content: [{ type: 'text', text: 'hello' }] } }), null)
  assert.equal(d.match({ type: 'assistant/message', surfaceOp: 'append', data: { message: { id: 'm2', content: [{ type: 'text', text: 'hello [site](https://example.com)' }] } } }), null)
  // Injected context, replacements, and other event types do not add cards.
  assert.equal(d.match({ type: 'user/message', surfaceOp: 'append', data: { id: 'm3', source: { kind: 'system' }, content: [{ type: 'file', attachment: MP3 }] } }), null)
  assert.equal(d.match({ type: 'user/message', surfaceOp: { op: 'replace', startSeq: 0, endSeq: 1 }, data: { id: 'm4', source: { kind: 'user' }, content: [{ type: 'file', attachment: MP3 }] } }), null)
  assert.equal(d.match({ type: 'tool/result', data: { message: { content: [{ type: 'file', attachment: MP3 }] } } }), null)

  const ev = { type: 'user/message', seq: 7, time: 1, surfaceOp: 'append', data: { id: 'm5', source: { kind: 'user' }, content: [{ type: 'text', text: 'https://example.com/a.mp3' }, { type: 'file', attachment: MP3 }] } }
  const match = d.match(ev)
  assert.deepEqual(plain(match), { id: 'user:m5', role: 'start' })
  const state = d.start({}, { event: ev, role: 'start' })
  assert.equal(state.items.length, 2)
  assert.equal(d.update({ state }, { event: ev }), state)
  const node = d.buildViewNode({
    key: 'key', id: 'user:m5', matches: [], start: { event: ev, location: { kind: 'turn' } }, state,
  })
  assert.equal(node.kind, NODE_KIND)
  assert.equal(node.target, 'chat')
  assert.equal(node.anchorSeq, 7.2)
  assert.equal(node.groupTree, 'turn')
  assert.equal(node.visibility, 'visible')
  assert.equal(node.data, state)

  const assistantEvent = { type: 'assistant/message', seq: 12, surfaceOp: 'append', data: { message: { id: 'am1', content: [{ type: 'text', text: 'Try [clip](https://example.com/clip.wav)' }] } } }
  const assistantState = d.start({}, { event: assistantEvent, role: 'start' })
  assert.equal(assistantState.role, 'assistant')
  assert.equal(assistantState.items.length, 1)
  assert.equal(assistantState.items[0].name, 'clip.wav')

  // The card renderer opens the independent tab once and reveals existing occurrences.
  const cards = store.slots.get(`conversation.chat.node:${NODE_KIND}`).component
  const rendered = cards({ sessionId: 's1', t, node: { key: 'key', data: state } })
  assert.equal(typeof rendered.props.onOpenPreview, 'function')
  currentSession = 's1'
  rendered.props.onOpenPreview('s1', state.items[0])
  assert.deepEqual(plain(store.opened.at(-1)), { kind: TAB_KIND, options: { params: { sourceKey: state.items[0].key } } })
  rendered.props.onOpenPreview('s1', state.items[0])
  assert.equal(store.focused.at(-1), 'tab-new')
  assert.equal(store.opened.length, 1)
  currentSession = undefined
  rendered.props.onOpenPreview('s1', state.items[1])
  assert.equal(store.opened.length, 1)

  // Re-running unload cleanup closes only exact matching kinds.
  const teardown = store.effects.findLast(effect => effect.label === 'dsh-audio-viewer: close owned preview tabs')
  assert.ok(teardown)
  teardown.cleanup()
  assert.deepEqual(plain(store.closed), [{ sessionId: 's1', tabId: 'tab-new' }])
})
