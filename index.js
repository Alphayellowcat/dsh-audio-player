/**
 * Authenticated, read-only audio attachment streaming for the conversation
 * audio viewer. The browser half lives in client.js.
 *
 * A request is answered only when its session log currently references the
 * exact file attachment as an audio file. The Host reads that stored reference
 * through ctx.attachments; it never accepts a filesystem path from the client.
 */

import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'

const ROUTE = '/api/dsh-audio-viewer-91564f83/attachment';
const FILE_ROUTE = '/api/dsh-audio-viewer-91564f83/file';
const STREAM_INFO_ROUTE = '/api/dsh-audio-viewer-91564f83/stream-info';
const AUDIO_CHUNK_BYTES = 1024 * 1024;

const AUDIO_MIME = Object.freeze({
  aac: 'audio/aac',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
  amr: 'audio/amr',
  ape: 'audio/ape',
  caf: 'audio/x-caf',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  m4b: 'audio/mp4',
  mid: 'audio/midi',
  midi: 'audio/midi',
  mp2: 'audio/mpeg',
  mp3: 'audio/mpeg',
  mpga: 'audio/mpeg',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
  wave: 'audio/wav',
  weba: 'audio/webm',
  wma: 'audio/x-ms-wma',
});

const VIDEO_MIME = Object.freeze({
  m4v: 'video/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
});

const NO_STORE_HEADERS = Object.freeze({
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "sandbox; default-src 'none'",
});

/** Services used by the attachment and delivered-file routes. */
export const inject = ['connection', 'attachments', 'sessionQuery', 'workspaceFiles'];

/**
 * Register the read-only attachment route for this plugin's lifetime.
 * @param {object} ctx Host Context carrying connection, attachments and sessionQuery.
 */
export function apply(ctx) {
  let loopbackPromise
  const getLoopback = () => {
    if (loopbackPromise === undefined) loopbackPromise = startLoopbackServer(ctx)
    return loopbackPromise
  }
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['GET', 'HEAD'],
    requestBody: 'buffered',
    fetch: request => serveAttachment(ctx, request),
  }), 'dsh-audio-viewer: attachment stream route');
  ctx.effect(() => ctx.connection.fetch.register({
    path: FILE_ROUTE,
    methods: ['GET', 'HEAD'],
    requestBody: 'buffered',
    fetch: request => serveWorkspaceAudio(ctx, request),
  }), 'dsh-audio-viewer: delivered audio stream route');
  ctx.effect(() => ctx.connection.fetch.register({
    path: STREAM_INFO_ROUTE,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => {
      try {
        const media = await getLoopback()
        return new Response(JSON.stringify(media.info), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE_HEADERS },
        })
      } catch {
        return new Response('media server unavailable', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', ...NO_STORE_HEADERS },
        })
      }
    },
  }), 'dsh-audio-viewer: loopback media server info')
  ctx.effect(() => () => {
    const pending = loopbackPromise
    loopbackPromise = undefined
    if (pending !== undefined) {
      void pending.then(
        media => {
          media.server.close()
          media.server.closeAllConnections?.()
        },
        () => {},
      )
    }
  }, 'dsh-audio-viewer: close loopback media server')
}

/**
 * @param {string} name Stored display filename.
 * @returns {string | undefined} Supported audio MIME type, inferred from the suffix.
 */
function audioMime(name) {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return undefined;
  return AUDIO_MIME[name.slice(dot + 1).toLowerCase()];
}

/**
 * @param {Request} request Fetch request from the authenticated owner route.
 * @returns {Response} Plain-text error with no-store headers.
 */
function failure(request, status, message, extra = {}) {
  return new Response(request.method === 'HEAD' ? null : message, {
    status,
    headers: { ...NO_STORE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', ...extra },
  });
}

/**
 * Resolve one exact stored file reference from the named session's visible log.
 * Only user and assistant message file blocks can contribute an audio attachment.
 * @param {{ events?: readonly object[] }} snapshot Session log snapshot.
 * @param {{ attachmentId: string, name: string, bytes: number }} requested Client request fields.
 * @returns {{ attachmentId: string, name: string, bytes: number } | undefined} Matching durable reference.
 */
function referencedAudio(snapshot, requested) {
  const events = Array.isArray(snapshot?.events) ? snapshot.events : [];
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    let content;
    if (event?.type === 'user/message') content = event.data?.content;
    else if (event?.type === 'assistant/message') content = event.data?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (block?.type !== 'file') continue;
      const attachment = block.attachment;
      if (attachment === null || typeof attachment !== 'object') continue;
      if (attachment.attachmentId !== requested.attachmentId
        || attachment.name !== requested.name
        || attachment.bytes !== requested.bytes
        || typeof attachment.name !== 'string'
        || audioMime(attachment.name) === undefined) continue;
      return attachment;
    }
  }
  return undefined;
}

/**
 * Check that this session actually delivered the exact audio path it asks to stream.
 * Only the visible deliverables/presented declarations grant access.
 * @param {{ events?: readonly object[] }} snapshot Session log snapshot.
 * @param {string} requestedPath Path from the request query.
 * @returns {boolean} Whether a delivered audio declaration names that path.
 */
function referencedDeliveredAudio(snapshot, requestedPath) {
  const events = Array.isArray(snapshot?.events) ? snapshot.events : [];
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event?.type !== 'deliverables/presented') continue;
    const files = Array.isArray(event.data?.files) ? event.data.files : [];
    for (const file of files) {
      if (file?.path === requestedPath && audioMime(file.path) !== undefined) return true;
    }
  }
  return false;
}

/**
 * Parse one HTTP Range header. Multi-range and non-byte ranges are refused.
 * @param {string} header Range request header.
 * @param {number} total Complete attachment byte length.
 * @returns {{ start: number, end: number } | null | 'invalid'} Null means no header; invalid means unsatisfiable.
 */
function parseRange(header, total) {
  if (header === null) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (match === null || (match[1] === '' && match[2] === '') || total <= 0) return 'invalid';
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? total - 1 : Number(match[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)
      || start < 0 || start >= total || end < start) return 'invalid';
    end = Math.min(end, total - 1);
  }
  return { start, end };
}

/**
 * Expose one bounded byte interval of an async attachment stream as a Web stream.
 * The stored source is read on demand; the rest is stopped as soon as a range is complete.
 * @param {AsyncIterable<Uint8Array>} iterable Verified attachment bytes from the Host store.
 * @param {number} start First byte to expose.
 * @param {number} length Number of bytes to expose.
 * @returns {ReadableStream<Uint8Array>} Backpressured response body.
 */
function byteStream(iterable, start, length) {
  const iterator = iterable[Symbol.asyncIterator]();
  let skipped = 0;
  let remaining = length;
  let closed = false;
  let cancelled = false;
  const stop = async () => {
    if (closed) return;
    closed = true;
    try {
      await iterator.return?.();
    } catch {
      // The response is already complete or cancelled; a source close error is not delivered again.
    }
  };
  return new ReadableStream({
    async pull(controller) {
      try {
        while (remaining > 0) {
          const next = await iterator.next();
          if (cancelled) return;
          if (next.done) {
            closed = true;
            controller.error(new Error('attachment stream ended before its recorded length'));
            return;
          }
          let chunk = next.value instanceof Uint8Array ? next.value : new Uint8Array(next.value);
          if (skipped < start) {
            const amount = Math.min(chunk.byteLength, start - skipped);
            skipped += amount;
            chunk = chunk.subarray(amount);
          }
          if (chunk.byteLength === 0) continue;
          if (chunk.byteLength > remaining) chunk = chunk.subarray(0, remaining);
          remaining -= chunk.byteLength;
          controller.enqueue(chunk);
          if (remaining === 0) {
            await stop();
            if (!cancelled) controller.close();
          }
          return;
        }
        await stop();
        if (!cancelled) controller.close();
      } catch (error) {
        closed = true;
        try {
          await iterator.return?.();
        } catch {
          // Keep the original stream error.
        }
        if (!cancelled) controller.error(error);
      }
    },
    async cancel() {
      cancelled = true;
      await stop();
    },
  });
}

/**
 * Serve one exact audio attachment for an already authenticated owner request.
 * @param {object} ctx Host Context carrying services.
 * @param {Request} request Fetch request.
 * @returns {Promise<Response>} Full, ranged, HEAD, or a no-store refusal.
 */
async function serveAttachment(ctx, request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return failure(request, 405, 'method not allowed', { Allow: 'GET, HEAD' });
  }
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return failure(request, 400, 'invalid request URL');
  }
  const sessionId = url.searchParams.get('sessionId');
  const attachmentId = url.searchParams.get('attachmentId');
  const name = url.searchParams.get('name');
  const byteText = url.searchParams.get('bytes');
  const bytes = byteText === null || !/^\d+$/.test(byteText) ? NaN : Number(byteText);
  if (sessionId === null || sessionId.length === 0 || sessionId.length > 256
    || attachmentId === null || attachmentId.length === 0 || attachmentId.length > 256
    || name === null || name.length === 0 || name.length > 1024
    || !Number.isSafeInteger(bytes) || bytes <= 0) {
    return failure(request, 400, 'missing or invalid audio attachment reference');
  }
  if (audioMime(name) === undefined) return failure(request, 403, 'only audio attachments are served');

  let found;
  try {
    const snapshot = await ctx.sessionQuery.readSession(sessionId);
    found = referencedAudio(snapshot, { attachmentId, name, bytes });
  } catch {
    return failure(request, 404, 'audio attachment is not available');
  }
  if (found === undefined) return failure(request, 404, 'audio attachment is not referenced by this session');

  const mime = audioMime(found.name);
  const total = found.bytes;
  const range = parseRange(request.headers.get('range'), total);
  if (range === 'invalid') {
    return failure(request, 416, 'requested range is not satisfiable', { 'Content-Range': `bytes */${total}` });
  }
  const start = range === null ? 0 : range.start;
  const end = range === null ? total - 1 : range.end;
  const length = end - start + 1;
  const headers = {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'Content-Length': String(length),
    'Content-Security-Policy': "sandbox; default-src 'none'",
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    ...(range === null ? {} : { 'Content-Range': `bytes ${start}-${end}/${total}` }),
  };
  const status = range === null ? 200 : 206;
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  try {
    const bytesOut = total === 0
      ? new Uint8Array(0)
      : byteStream(ctx.attachments.readFileStream(found, request.signal), start, length);
    return new Response(bytesOut, { status, headers });
  } catch {
    return failure(request, 404, 'audio attachment could not be read');
  }
}

/**
 * Stream one delivered audio file through bounded byte ranges. The client never
 * supplies an arbitrary path: the path must be an audio declaration in this
 * session's own deliverables/presented events.
 * @param {object} ctx Host Context carrying sessionQuery and workspaceFiles.
 * @param {Request} request Fetch request.
 * @returns {Promise<Response>} Ranged audio bytes, HEAD metadata, or a no-store refusal.
 */
async function serveWorkspaceAudio(ctx, request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return failure(request, 405, 'method not allowed', { Allow: 'GET, HEAD' });
  }
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return failure(request, 400, 'invalid request URL');
  }
  const sessionId = url.searchParams.get('sessionId');
  const path = url.searchParams.get('path');
  if (sessionId === null || sessionId.length === 0 || sessionId.length > 256
    || path === null || path.length === 0 || path.length > 4096) {
    return failure(request, 400, 'missing or invalid delivered audio reference');
  }
  const mime = audioMime(path);
  if (mime === undefined) return failure(request, 403, 'only audio files are served');

  let snapshot;
  try {
    snapshot = await ctx.sessionQuery.readSession(sessionId);
  } catch {
    return failure(request, 404, 'delivered audio is not available');
  }
  if (!referencedDeliveredAudio(snapshot, path)) {
    return failure(request, 404, 'audio file is not delivered by this session');
  }

  let scope;
  let stat;
  try {
    scope = await ctx.workspaceFiles.scopeOf(sessionId, request.signal);
    if (scope === undefined) return failure(request, 404, 'delivered audio is not available');
    stat = await ctx.workspaceFiles.stat(scope, path, request.signal);
  } catch {
    return failure(request, 404, 'delivered audio could not be read');
  }
  const total = stat?.bytes;
  if (!Number.isSafeInteger(total) || total < 0) {
    return failure(request, 404, 'delivered audio size is unavailable');
  }
  const requestedRange = parseRange(request.headers.get('range'), total);
  if (requestedRange === 'invalid') {
    return failure(request, 416, 'requested range is not satisfiable', { 'Content-Range': `bytes */${total}` });
  }
  let start = requestedRange === null ? 0 : requestedRange.start;
  let end = requestedRange === null ? total - 1 : requestedRange.end;
  let status = requestedRange === null ? 200 : 206;
  if (end - start + 1 > AUDIO_CHUNK_BYTES) {
    end = start + AUDIO_CHUNK_BYTES - 1;
    status = 206;
  }
  let length = total === 0 ? 0 : end - start + 1;
  const headers = {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'Content-Length': String(length),
    'Content-Security-Policy': "sandbox; default-src 'none'",
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    ...(status === 206 ? { 'Content-Range': `bytes ${start}-${end}/${total}` } : {}),
  };
  if (request.method === 'HEAD' || total === 0) return new Response(null, { status, headers });

  let read;
  try {
    read = await ctx.workspaceFiles.readBytes(scope, path, { range: { offset: start, length } }, request.signal);
  } catch {
    return failure(request, 404, 'delivered audio could not be read');
  }
  const data = read?.data;
  if (!(data instanceof Uint8Array)) return failure(request, 404, 'delivered audio could not be read');
  if (data.byteLength !== length) {
    length = data.byteLength;
    end = start + length - 1;
    headers['Content-Length'] = String(length);
    if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;
  }
  return new Response(data, { status, headers });
}

/**
 * @param {string} name Display filename.
 * @returns {string | undefined} Supported video MIME type.
 */
function videoMime(name) {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return undefined;
  return VIDEO_MIME[name.slice(dot + 1).toLowerCase()];
}

/** @param {string} name Potential workspace media filename. @returns {string | undefined} */
function mediaMime(name) {
  return audioMime(name) ?? videoMime(name);
}

/**
 * Start an authenticated loopback HTTP media server. Unlike the DSH `/api`
 * bridge this response carries an ordinary Content-Length, so Chromium marks
 * the complete byte range seekable. It binds only to 127.0.0.1 and requires
 * the per-activation random token before reading anything.
 * @param {object} ctx Host Context.
 * @returns {Promise<{server: import('node:http').Server, info: {baseUrl: string, token: string}}>}
 */
async function startLoopbackServer(ctx) {
  const token = randomBytes(24).toString('hex');
  const server = createServer((req, res) => {
    void handleLoopbackRequest(ctx, token, req, res).catch(() => {
      try {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end('media stream unavailable');
        } else if (!res.writableEnded) {
          res.destroy();
        }
      } catch {
        // The connection is already gone.
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  server.unref?.();
  const address = server.address();
  if (address === null || typeof address === 'string') {
    server.close();
    throw new Error('loopback media server has no TCP address');
  }
  return {
    server,
    info: { baseUrl: `http://127.0.0.1:${address.port}`, token },
  };
}

/**
 * @param {object} ctx Host Context.
 * @param {string} token Per-activation random capability.
 * @param {import('node:http').IncomingMessage} req Node request.
 * @param {import('node:http').ServerResponse} res Node response.
 */
async function handleLoopbackRequest(ctx, token, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Length': '0' });
    res.end();
    return;
  }
  let url;
  try {
    url = new URL(req.url ?? '/', 'http://127.0.0.1');
  } catch {
    res.writeHead(400, { 'Content-Length': '0' });
    res.end();
    return;
  }
  if (url.searchParams.get('token') !== token) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': '10' });
    res.end('forbidden');
    return;
  }
  if (url.pathname === '/file') {
    await serveLoopbackFile(ctx, req, res, url);
    return;
  }
  res.writeHead(404, { 'Content-Length': '0' });
  res.end();
}

/**
 * @param {import('node:http').ServerResponse} res Node response.
 * @param {number} status Status code.
 * @param {string} text Plain text.
 */
function nodeText(res, status, text) {
  const bytes = Buffer.byteLength(text);
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': String(bytes),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(text);
}

/**
 * Write one chunk with Node response backpressure and disconnect awareness.
 * @param {import('node:http').ServerResponse} res Node response.
 * @param {Uint8Array} data Bytes to write.
 * @param {AbortSignal} signal Aborted when the client disconnects.
 */
async function writeLoopbackChunk(res, data, signal) {
  if (signal.aborted || res.destroyed || res.writableEnded) throw new Error('media response closed');
  if (res.write(data)) return;
  await new Promise((resolve, reject) => {
    const cleanup = fn => {
      res.off('drain', onDrain);
      res.off('close', onClose);
      signal.removeEventListener('abort', onAbort);
      fn();
    };
    const onDrain = () => cleanup(resolve);
    const onClose = () => cleanup(() => reject(new Error('media response closed')));
    const onAbort = () => cleanup(() => reject(new Error('media response aborted')));
    res.once('drain', onDrain);
    res.once('close', onClose);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Stream a workspace file (audio or video) directly over loopback HTTP.
 * Standard Content-Length on the 206 is what makes the player freely seekable.
 * @param {object} ctx Host Context.
 * @param {import('node:http').IncomingMessage} req Node request.
 * @param {import('node:http').ServerResponse} res Node response.
 * @param {URL} url Parsed request URL.
 */
async function serveLoopbackFile(ctx, req, res, url) {
  const sessionId = url.searchParams.get('sessionId');
  const path = url.searchParams.get('path');
  if (sessionId === null || sessionId.length === 0 || sessionId.length > 256
    || path === null || path.length === 0 || path.length > 4096) {
    nodeText(res, 400, 'invalid media reference');
    return;
  }
  const mime = mediaMime(path);
  if (mime === undefined) {
    nodeText(res, 403, 'only audio or video files are served');
    return;
  }
  const abort = new AbortController();
  res.once('close', () => abort.abort());
  let scope;
  let stat;
  try {
    scope = await ctx.workspaceFiles.scopeOf(sessionId, abort.signal);
    if (scope === undefined) {
      nodeText(res, 404, 'session media unavailable');
      return;
    }
    stat = await ctx.workspaceFiles.stat(scope, path, abort.signal);
  } catch {
    if (!abort.signal.aborted) nodeText(res, 404, 'media unavailable');
    return;
  }
  const total = stat?.bytes;
  if (!Number.isSafeInteger(total) || total < 0) {
    nodeText(res, 404, 'media size unavailable');
    return;
  }
  const range = parseRange(typeof req.headers.range === 'string' ? req.headers.range : null, total);
  if (range === 'invalid') {
    res.writeHead(416, { 'Content-Range': `bytes */${total}`, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  const start = range === null ? 0 : range.start;
  const end = range === null ? total - 1 : range.end;
  const length = total === 0 ? 0 : end - start + 1;
  const headers = {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'Content-Length': String(length),
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    ...(range === null ? {} : { 'Content-Range': `bytes ${start}-${end}/${total}` }),
  };
  res.writeHead(range === null ? 200 : 206, headers);
  if (req.method === 'HEAD' || length === 0) {
    res.end();
    return;
  }
  try {
    let offset = start;
    let remaining = length;
    while (remaining > 0) {
      const chunkLength = Math.min(AUDIO_CHUNK_BYTES, remaining);
      const part = await ctx.workspaceFiles.readBytes(scope, path, {
        range: { offset, length: chunkLength },
      }, abort.signal);
      const data = part?.data;
      if (!(data instanceof Uint8Array) || data.byteLength === 0) throw new Error('short media read');
      await writeLoopbackChunk(res, data, abort.signal);
      offset += data.byteLength;
      remaining -= data.byteLength;
    }
    res.end();
  } catch {
    if (!res.writableEnded) res.destroy();
  }
}
