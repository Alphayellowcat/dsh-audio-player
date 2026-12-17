window.__ModuleLoader__.load({
  id: '@dsh-local/view-91564f83-10eb-4044-a494-6e6bdf0dde8e',
  factory(require) {
    'use strict'

    const React = require('react')
    const h = React.createElement
    const {
      useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
    } = React

    const PACKAGE = '@dsh-local/view-91564f83-10eb-4044-a494-6e6bdf0dde8e'
    const NS = 'dshAudioViewer'
    const TAB_KIND = `${PACKAGE}:audio-preview`
    const TAB_ID = `${PACKAGE}:audio-preview-tab`
    const NODE_KIND = `${PACKAGE}:audio-cards`
    const STREAM_ROUTE = '/api/dsh-audio-viewer-91564f83/attachment'
    const WORKSPACE_AUDIO_ROUTE = '/api/dsh-audio-viewer-91564f83/file'
    const STREAM_INFO_ROUTE = '/api/dsh-audio-viewer-91564f83/stream-info'
    const STORAGE_PREFIX = 'dsh.audio-viewer.91564f83.v1'
    const DB_NAME = 'dsh-audio-viewer-91564f83'
    const STORE_NAME = 'local-audio'
    const DB_VERSION = 1
    const deliveredAudioCache = new Map()
    const deliveredAudioLoads = new Map()
    let deliveredAudioCacheBytes = 0
    const DELIVERED_AUDIO_CACHE_LIMIT = 128 * 1024 * 1024

    function rememberDeliveredAudio(key, entry) {
      if (deliveredAudioCache.has(key)) return
      deliveredAudioCache.set(key, entry)
      deliveredAudioCacheBytes += entry.bytes
      while (deliveredAudioCacheBytes > DELIVERED_AUDIO_CACHE_LIMIT && deliveredAudioCache.size > 1) {
        const oldest = deliveredAudioCache.keys().next().value
        const removed = deliveredAudioCache.get(oldest)
        deliveredAudioCache.delete(oldest)
        deliveredAudioCacheBytes -= removed?.bytes ?? 0
      }
    }

    function loadDeliveredAudio(cacheKey, sessionId, path, mime, readBytes) {
      const cached = deliveredAudioCache.get(cacheKey)
      if (cached !== undefined) return Promise.resolve(cached)
      const existing = deliveredAudioLoads.get(cacheKey)
      if (existing !== undefined) return existing
      const pending = Promise.resolve()
        .then(() => readBytes(sessionId, path))
        .then(result => {
          if (!result || result.ok !== true || result.value?.data === undefined) {
            throw new Error('delivered audio read failed')
          }
          const data = result.value.data
          const entry = {
            blob: new Blob([data], { type: mime === 'audio/*' ? 'application/octet-stream' : mime }),
            bytes: data.byteLength,
          }
          entry.url = URL.createObjectURL(entry.blob)
          rememberDeliveredAudio(cacheKey, entry)
          return entry
        })
        .finally(() => { deliveredAudioLoads.delete(cacheKey) })
      deliveredAudioLoads.set(cacheKey, pending)
      return pending
    }

    /*
     * This is a schema marker for our own small local records. They never enter
     * the DSH Session log or model context.
     */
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
    })

    const VIDEO_MIME = Object.freeze({
      m4v: 'video/mp4',
      mp4: 'video/mp4',
      webm: 'video/webm',
    })

    const EXTENSIONS = Object.keys(AUDIO_MIME)
    const ACCEPT = ['audio/*', ...EXTENSIONS.map(extension => `.${extension}`)].join(',')

    const CSS = `
.dsh-audio-viewer, .dsh-audio-viewer * { box-sizing: border-box; }
.dsh-audio-cards { display: flex; flex-direction: column; gap: 8px; width: 100%; padding: 2px 0 4px; }
.dsh-audio-cards[data-role="user"] { align-items: flex-end; }
.dsh-audio-cards[data-role="assistant"] { align-items: flex-start; }
.dsh-audio-player { width: min(100%, 560px); min-width: 0; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-family: inherit; }
.dsh-audio-player--preview { width: 100%; padding: 18px; border-radius: 16px; background: var(--dsw-alias-bg-layer-2); }
.dsh-audio-player audio { display: none; }
.dsh-audio-player-main { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dsh-audio-play { flex: none; width: 38px; height: 38px; display: grid; place-items: center; padding: 0; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); cursor: pointer; transition: background-color 120ms ease, border-color 120ms ease, transform 120ms ease; }
.dsh-audio-player--preview .dsh-audio-play { width: 52px; height: 52px; }
.dsh-audio-play:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-overlay); }
.dsh-audio-play:active:not(:disabled) { transform: scale(.96); }
.dsh-audio-play:disabled { opacity: .45; cursor: not-allowed; }
.dsh-audio-play:focus-visible, .dsh-audio-icon-button:focus-visible, .dsh-audio-pill:focus-visible, .dsh-audio-range:focus-visible, .dsh-audio-link-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-audio-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.dsh-audio-heading { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dsh-audio-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 600; line-height: 20px; color: var(--dsw-alias-label-primary); }
.dsh-audio-player--preview .dsh-audio-name { font-size: 17px; line-height: 24px; white-space: normal; overflow-wrap: anywhere; }
.dsh-audio-type { flex: none; padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; }
.dsh-audio-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 16px; }
.dsh-audio-meta > span { overflow-wrap: anywhere; }
.dsh-audio-dot { opacity: .6; }
.dsh-audio-progress-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; min-width: 0; }
.dsh-audio-player--preview .dsh-audio-progress-row { margin-top: 16px; gap: 10px; }
.dsh-audio-time { flex: none; min-width: 34px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }
.dsh-audio-time--total { text-align: right; }
.dsh-audio-range { flex: 1 1 auto; min-width: 0; height: 20px; margin: 0; cursor: pointer; accent-color: var(--dsw-alias-brand-primary); }
.dsh-audio-range:disabled { cursor: not-allowed; opacity: .55; }
.dsh-audio-error { margin-top: 8px; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.dsh-audio-icon-button { flex: none; width: 26px; height: 26px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dsh-audio-icon-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dsh-audio-icon-button:disabled { opacity: .45; cursor: not-allowed; }
.dsh-audio-link-button { padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12px; line-height: 16px; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.dsh-audio-link-button:hover { text-decoration-thickness: 2px; }
.dsh-audio-shelf { width: 100%; margin: 0 auto 8px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); transition: border-color 120ms ease, background-color 120ms ease; }
.dsh-audio-shelf[data-drag-active="true"] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.dsh-audio-shelf-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; min-width: 0; }
.dsh-audio-shelf-title { display: inline-flex; flex: none; align-items: center; gap: 6px; color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600; line-height: 20px; }
.dsh-audio-shelf-title svg { color: var(--dsw-alias-brand-primary); }
.dsh-audio-shelf-hint { flex: 1 1 160px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsh-audio-pill { flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 16px; cursor: pointer; }
.dsh-audio-pill:hover { border-color: var(--dsw-alias-brand-primary); }
.dsh-audio-shelf-notice { margin-top: 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsh-audio-shelf-notice[role="alert"] { color: var(--dsw-alias-state-error-primary); }
.dsh-audio-shelf-list { display: flex; flex-direction: column; gap: 8px; max-height: 238px; margin-top: 8px; overflow-y: auto; padding: 1px; }
.dsh-audio-shelf .dsh-audio-player { background: var(--dsw-alias-bg-layer-2); }
.dsh-audio-preview { display: flex; flex-direction: column; gap: 14px; width: 100%; min-width: 0; height: 100%; padding: 18px 16px 20px; overflow: auto; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.dsh-audio-preview-kicker { display: flex; align-items: center; gap: 7px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsh-audio-preview-kicker svg { color: var(--dsw-alias-brand-primary); }
.dsh-audio-preview-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; flex: 1 1 auto; min-height: 180px; padding: 28px 18px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 16px; text-align: center; color: var(--dsw-alias-label-primary); }
.dsh-audio-preview-empty-icon { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.dsh-audio-preview-empty-title { margin: 0; font-size: 15px; font-weight: 600; line-height: 22px; color: var(--dsw-alias-label-primary); }
.dsh-audio-preview-empty-hint { margin: 0; max-width: 280px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.dsh-audio-preview-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.dsh-audio-preview-alert { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 19px; }
.dsh-video-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dsh-video-head .dsh-audio-name { flex: 1 1 auto; }
.dsh-video-player { display: block; width: 100%; max-height: 70vh; min-height: 120px; border-radius: 12px; background: #000; outline: none; }
.dsh-video-player:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-audio-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 220px; color: inherit; }
.dsh-audio-title svg { flex: none; color: var(--dsw-alias-brand-primary); }
.dsh-audio-title-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .dsh-audio-play, .dsh-audio-shelf { transition: none; } }
`

    const EN = Object.freeze({
      'player.play': 'Play',
      'player.pause': 'Pause',
      'player.seek': 'Audio progress',
      'player.elapsed': 'Elapsed time',
      'player.total': 'Total duration',
      'player.loadFailed': 'This audio could not be loaded.',
      'player.retry': 'Retry',
      'player.openInPreview': 'Open in preview',
      'player.typeAudio': 'Audio',
      'player.loading': 'Loading audio…',
      'card.file': 'Conversation attachment',
      'card.url': 'Audio link',
      'card.local': 'Local file',
      'card.deliverable': 'Delivered audio',
      'shelf.title': 'Local audio',
      'shelf.hint': 'Choose audio, or drop audio files here to add them to this session.',
      'shelf.drop': 'Drop to add audio to this session.',
      'shelf.pick': 'Choose audio',
      'shelf.remove': 'Remove {name} from local audio',
      'shelf.loading': 'Loading local audio…',
      'shelf.unsupported': 'Only audio files can be added.',
      'shelf.skipped': 'Some files were skipped because they are not audio.',
      'shelf.memoryOnly': 'This browser could not save local audio; files remain available only until this page closes.',
      'shelf.saveFailed': 'Local audio could not be added.',
      'preview.title': 'Audio player',
      'preview.kicker': 'Independent player',
      'preview.emptyTitle': 'Nothing playing yet',
      'preview.emptyHint': 'Click an audio file or audio link in the conversation.',
      'preview.note': 'This preview player and the audio cards each have their own playback instance. Different audios can play at the same time.',
      'preview.loadingLocal': 'Loading this local audio…',
      'preview.missingLocal': 'This local audio is no longer stored in this browser. Choose it again from local audio above the composer.',
      'video.title': 'Video player',
      'video.kicker': 'Video preview',
      'video.loading': 'Loading video…',
      'video.note': 'Plays in the right-side preview with native browser controls. Seeking and fullscreen depend on the browser decoder.',
      'video.loadFailed': 'This video could not be played in the browser.',
    })

    const ZH = Object.freeze({
      'player.play': '播放',
      'player.pause': '暂停',
      'player.seek': '播放进度',
      'player.elapsed': '已播放时长',
      'player.total': '总时长',
      'player.loadFailed': '无法加载此音频。',
      'player.retry': '重试',
      'player.openInPreview': '在预览栏打开',
      'player.typeAudio': '音频',
      'player.loading': '正在加载音频…',
      'card.file': '会话附件',
      'card.url': '音频链接',
      'card.local': '本机文件',
      'card.deliverable': '交付音频',
      'shelf.title': '本机音频',
      'shelf.hint': '选择音频，或把音频文件拖到这里，添加到当前会话。',
      'shelf.drop': '松开以添加到当前会话的本机音频。',
      'shelf.pick': '选择音频',
      'shelf.remove': '从本机音频中移除 {name}',
      'shelf.loading': '正在读取本机音频…',
      'shelf.unsupported': '仅支持添加音频文件。',
      'shelf.skipped': '已跳过非音频文件。',
      'shelf.memoryOnly': '当前浏览器无法保存本机音频，文件仅在本次页面打开期间可用。',
      'shelf.saveFailed': '无法添加本机音频。',
      'preview.title': '音频播放器',
      'preview.kicker': '独立播放器',
      'preview.emptyTitle': '还没有可播放的音频',
      'preview.emptyHint': '点击会话中的音频文件或音频链接。',
      'preview.note': '此预览播放器与消息音频卡片各自持有独立播放实例，不同音频可以同时播放。',
      'preview.loadingLocal': '正在读取这个本机音频…',
      'preview.missingLocal': '这个本机音频已不在此浏览器中保存，请在输入框上方重新选择。',
      'video.title': '视频播放器',
      'video.kicker': '视频预览',
      'video.loading': '正在加载视频…',
      'video.note': '视频在右侧预览栏中使用浏览器原生控件播放；能否拖动和全屏取决于浏览器的解码支持。',
      'video.loadFailed': '浏览器无法播放这个视频。',
    })

    const LOCALES = Object.freeze({
      zh: ZH, en: EN, ja: EN, es: EN, fr: EN, de: EN, ru: EN, pt: EN,
    })

    /** @param {string} name @returns {string} lower-case suffix without the dot. */
    function extensionOf(name) {
      const clean = String(name ?? '')
      const dot = clean.lastIndexOf('.')
      return dot < 0 ? '' : clean.slice(dot + 1).toLowerCase()
    }

    /** @param {string} name @returns {string | undefined} MIME inferred from a common audio suffix. */
    function audioMimeFromName(name) {
      return AUDIO_MIME[extensionOf(name)]
    }

    /** @param {string} name @returns {string | undefined} MIME inferred from a common video suffix. */
    function videoMimeFromName(name) {
      return VIDEO_MIME[extensionOf(name)]
    }

    /** @param {File} file @returns {boolean} whether local selection accepts this file as audio. */
    function isAudioFile(file) {
      if (file === null || typeof file !== 'object') return false
      const type = typeof file.type === 'string' ? file.type.toLowerCase() : ''
      if (type.startsWith('audio/')) return true
      if (type !== '' && !type.startsWith('application/')) return false
      return audioMimeFromName(file.name) !== undefined
    }

    /** @param {File} file @returns {string} MIME shown for a local record. */
    function localMime(file) {
      const type = typeof file.type === 'string' ? file.type.trim().toLowerCase() : ''
      if (type.startsWith('audio/')) return type.split(';', 1)[0]
      return audioMimeFromName(file.name) ?? 'audio/*'
    }

    /** @param {string} name @returns {string} compact type badge text. */
    function typeBadge(name, mime) {
      const extension = extensionOf(name)
      if (extension !== '') return extension.toUpperCase().slice(0, 6)
      if (typeof mime === 'string' && mime.startsWith('audio/')) {
        return mime.slice(6).split(';', 1)[0].toUpperCase().slice(0, 6)
      }
      return 'AUDIO'
    }

    /** @param {number} bytes @returns {string} short byte-size text. */
    function formatBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes < 0) return ''
      if (bytes < 1024) return `${Math.round(bytes)} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = bytes
      let index = -1
      do {
        value /= 1024
        index += 1
      } while (value >= 1024 && index < units.length - 1)
      return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`
    }

    /** @param {number} seconds @returns {string} elapsed/total media time. */
    function formatTime(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) return '--:--'
      const whole = Math.floor(seconds)
      const hours = Math.floor(whole / 3600)
      const minutes = Math.floor(whole / 60) % 60
      const rest = whole % 60
      const pad = value => String(value).padStart(2, '0')
      return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`
    }

    /** Remove fenced code blocks and inline code spans so code examples do not become audio cards. */
    function withoutCode(text) {
      if (typeof text !== 'string' || text === '') return ''
      return text
        .replace(/^[ \t]{0,3}(?:```|~~~)[^\n]*\n[\s\S]*?^[ \t]{0,3}(?:```|~~~)[ \t]*$/gm, ' ')
        .replace(/`+[^`\n]*`+/g, ' ')
    }

    /** Trim prose punctuation that is not part of a bare URL. */
    function trimBareUrl(raw) {
      let value = raw.replace(/&amp;/g, '&').replace(/[.,;:!?]+$/u, '')
      const pairs = [['(', ')'], ['[', ']'], ['{', '}']]
      for (const [open, close] of pairs) {
        while (value.endsWith(close) && value.split(open).length < value.split(close).length) {
          value = value.slice(0, -1)
        }
      }
      return value
    }

    /** Build one serializable URL source, or null when it is not a supported HTTP(S) audio link. */
    function sourceFromUrl(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return null
      const candidate = raw.trim().replace(/&amp;/g, '&')
      if (!/^(?:https?:)?\/\//i.test(candidate)) return null
      let url
      try {
        url = new URL(candidate, typeof location !== 'undefined' ? location.href : 'http://localhost/')
      } catch {
        return null
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
      let decodedPath
      try {
        decodedPath = decodeURIComponent(url.pathname)
      } catch {
        decodedPath = url.pathname
      }
      const basename = decodedPath.split('/').filter(Boolean).at(-1) ?? ''
      const name = basename === '' ? url.hostname : basename
      const mime = audioMimeFromName(name)
      if (mime === undefined) return null
      return { key: `url:${url.href}`, kind: 'url', name, mime, url: url.href }
    }

    /**
     * Find ordinary Markdown, reference, autolink, and bare HTTP(S) audio URLs
     * in prose. Images and code examples are ignored. Results keep source order,
     * with one card for a repeated identical URL in one message.
     */
    function linksInText(text) {
      // Every accepted target is an absolute or protocol-relative HTTP(S) URL.
      if (typeof text !== 'string' || !text.includes('//')) return []
      const without = withoutCode(text)
      if (without === '') return []
      const definitions = new Map()
      const definitionPattern = /^[ \t]{0,3}\[([^\]\n]+)\]:[ \t]*(?:<([^>\n]+)>|(\S+))(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?[ \t]*$/gm
      for (const match of without.matchAll(definitionPattern)) {
        definitions.set(match[1].trim().toLowerCase(), match[2] ?? match[3])
      }
      const scan = without.replace(definitionPattern, ' ')
      const found = []
      const add = (raw, index) => {
        const source = sourceFromUrl(raw)
        if (source !== null) found.push({ source, index })
      }
      const inline = /(!?)\[([^\]\n]+)\]\(\s*(?:<([^>\n]+)>|([^\s)]+))(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)/g
      for (const match of scan.matchAll(inline)) {
        if (match[1] === '!') continue
        add(match[3] ?? match[4], match.index)
      }
      // Mask complete inline links and images before looking for bare URLs so
      // an image destination or a URL inside a link label is not counted twice.
      const masked = scan.replace(inline, match => ' '.repeat(match.length))
      const reference = /(!?)\[([^\]\n]+)\]\[([^\]\n]*)\]/g
      for (const match of masked.matchAll(reference)) {
        if (match[1] === '!') continue
        const label = (match[3].trim() || match[2].trim()).toLowerCase()
        const target = definitions.get(label)
        if (target !== undefined) add(target, match.index)
      }
      const bareScan = masked.replace(reference, match => ' '.repeat(match.length))
      for (const match of bareScan.matchAll(/<((?:https?:\/\/)[^>\s]+)>/gi)) add(match[1], match.index)
      const bare = /https?:\/\/[^\s<>"'`]+/gi
      for (const match of bareScan.matchAll(bare)) add(trimBareUrl(match[0]), match.index)
      found.sort((left, right) => left.index - right.index)
      const seen = new Set()
      const result = []
      for (const entry of found) {
        if (seen.has(entry.source.key)) continue
        seen.add(entry.source.key)
        result.push(entry.source)
      }
      return result
    }

    /**
     * Project durable message content blocks to audio-card sources. Only the
     * event's own content is inspected; no model request or Session event is
     * created by this projection.
     */
    function audioItemsFromContent(content) {
      if (!Array.isArray(content)) return []
      const items = []
      const seen = new Set()
      const add = source => {
        if (source === null || seen.has(source.key)) return
        seen.add(source.key)
        items.push(source)
      }
      for (const block of content) {
        if (block?.type === 'file' && block.attachment !== null && typeof block.attachment === 'object') {
          const attachment = block.attachment
          const name = typeof attachment.name === 'string' ? attachment.name : ''
          const mime = audioMimeFromName(name)
          const bytes = attachment.bytes
          if (mime === undefined || typeof attachment.attachmentId !== 'string'
            || attachment.attachmentId === '' || typeof name !== 'string'
            || !Number.isSafeInteger(bytes) || bytes < 0) continue
          add({
            key: `file:${attachment.attachmentId}`,
            kind: 'attachment',
            name,
            mime,
            size: bytes,
            attachment: { attachmentId: attachment.attachmentId, name, bytes },
          })
        } else if (block?.type === 'text' && typeof block.text === 'string') {
          for (const source of linksInText(block.text)) add(source)
        }
      }
      return items
    }

    /** Validate the small serializable source shapes that may be written to localStorage. */
    function sanitizeSource(raw) {
      if (raw === null || typeof raw !== 'object' || typeof raw.key !== 'string' || raw.key === '') return null
      if (typeof raw.name !== 'string' || raw.name === '' || typeof raw.mime !== 'string' || raw.mime === '') return null
      if (raw.kind === 'url') {
        const url = sourceFromUrl(raw.url)
        if (url === null) return null
        return { key: raw.key, kind: 'url', name: raw.name, mime: raw.mime, url: url.url }
      }
      if (raw.kind === 'attachment') {
        const a = raw.attachment
        if (a === null || typeof a !== 'object' || typeof a.attachmentId !== 'string' || a.attachmentId === ''
          || typeof a.name !== 'string' || a.name === '' || !Number.isSafeInteger(a.bytes) || a.bytes < 0
          || audioMimeFromName(a.name) === undefined) return null
        return {
          key: raw.key, kind: 'attachment', name: raw.name, mime: raw.mime, size: a.bytes,
          attachment: { attachmentId: a.attachmentId, name: a.name, bytes: a.bytes },
        }
      }
      if (raw.kind === 'local') {
        if (typeof raw.localId !== 'string' || raw.localId === '') return null
        return {
          key: raw.key, kind: 'local', name: raw.name, mime: raw.mime,
          ...(Number.isFinite(raw.size) && raw.size >= 0 ? { size: raw.size } : {}),
          localId: raw.localId,
        }
      }
      return null
    }

    /** Ask the running page's carrier for the right authenticated base to a Host stream. */
    function hostBase() {
      const transport = typeof globalThis === 'object' ? globalThis.__DSH_TRANSPORT__ : undefined
      const fromCarrier = transport !== null && typeof transport === 'object' ? transport.streamBaseUrl : undefined
      try {
        if (typeof location !== 'undefined' && typeof location.origin === 'string'
          && location.origin !== '' && location.origin !== 'null') {
          return location.origin
        }
        if (typeof fromCarrier === 'string' && fromCarrier !== '') return fromCarrier
        if (typeof location !== 'undefined') return location.href
      } catch {
        // Fall through to a relative URL; an unsupported carrier will surface as a load error.
      }
      return undefined
    }

    function attachmentUrl(sessionId, attachment) {
      if (attachment === null || typeof attachment !== 'object') return null
      const query = new URLSearchParams({
        sessionId,
        attachmentId: attachment.attachmentId,
        name: attachment.name,
        bytes: String(attachment.bytes),
      })
      try {
        return new URL(`${STREAM_ROUTE}?${query.toString()}`, hostBase()).href
      } catch {
        return `${STREAM_ROUTE}?${query.toString()}`
      }
    }

    function workspaceAudioUrl(sessionId, path) {
      if (typeof path !== 'string' || path === '') return null
      const query = new URLSearchParams({ sessionId, path })
      try {
        return new URL(`${WORKSPACE_AUDIO_ROUTE}?${query.toString()}`, hostBase()).href
      } catch {
        return `${WORKSPACE_AUDIO_ROUTE}?${query.toString()}`
      }
    }

    let mediaServerCache = null
    let mediaServerPromise = null

    function loadMediaServer() {
      if (mediaServerCache !== null) return Promise.resolve(mediaServerCache)
      if (mediaServerPromise !== null) return mediaServerPromise
      const base = hostBase()
      if (typeof base !== 'string' || base === '') return Promise.reject(new Error('media server URL unavailable'))
      let url
      try {
        url = new URL(STREAM_INFO_ROUTE, base).href
      } catch {
        return Promise.reject(new Error('media server URL invalid'))
      }
      mediaServerPromise = fetch(url, { credentials: 'same-origin', cache: 'no-store' })
        .then(response => {
          if (!response.ok) throw new Error(`media server info ${response.status}`)
          return response.json()
        })
        .then(info => {
          if (info === null || typeof info !== 'object'
            || typeof info.baseUrl !== 'string' || typeof info.token !== 'string') {
            throw new Error('media server info invalid')
          }
          mediaServerCache = { baseUrl: info.baseUrl, token: info.token }
          return mediaServerCache
        })
        .catch(error => {
          mediaServerPromise = null
          throw error
        })
      return mediaServerPromise
    }

    function useMediaServer() {
      const [state, setState] = useState(() => mediaServerCache === null
        ? { status: 'loading', info: null }
        : { status: 'ready', info: mediaServerCache })
      useEffect(() => {
        if (mediaServerCache !== null) {
          setState({ status: 'ready', info: mediaServerCache })
          return undefined
        }
        let alive = true
        loadMediaServer().then(
          info => { if (alive) setState({ status: 'ready', info }) },
          () => { if (alive) setState({ status: 'error', info: null }) },
        )
        return () => { alive = false }
      }, [])
      return state
    }

    function loopbackFileUrl(info, sessionId, path) {
      const query = new URLSearchParams({ token: info.token, sessionId, path })
      return `${info.baseUrl}/file?${query.toString()}`
    }

    /* --------------------------------------------------------------------- */
    /* Local, Session-partitioned playback positions                         */
    /* --------------------------------------------------------------------- */

    function createPositionStore() {
      const prefix = `${STORAGE_PREFIX}.positions.`
      const cache = new Map()
      const read = sessionId => {
        if (cache.has(sessionId)) return cache.get(sessionId)
        let positions = {}
        try {
          if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(`${prefix}${sessionId}`)
            if (raw !== null) {
              const saved = JSON.parse(raw)
              if (saved !== null && typeof saved === 'object' && saved.version === 1
                && saved.positions !== null && typeof saved.positions === 'object'
                && !Array.isArray(saved.positions)) positions = saved.positions
            }
          }
        } catch {
          // Unavailable storage keeps a memory-only copy for this page.
        }
        cache.set(sessionId, positions)
        return positions
      }
      const write = (sessionId, positions) => {
        cache.set(sessionId, positions)
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(`${prefix}${sessionId}`, JSON.stringify({ version: 1, positions }))
          }
        } catch {
          // A quota or disabled storage never interrupts playback.
        }
      }
      return {
        get(sessionId, instanceKey) {
          const record = read(sessionId)[instanceKey]
          if (record === null || typeof record !== 'object'
            || !Number.isFinite(record.time) || record.time < 0) return undefined
          return record
        },
        set(sessionId, instanceKey, position) {
          const positions = read(sessionId)
          positions[instanceKey] = {
            time: Number.isFinite(position.time) && position.time >= 0 ? position.time : 0,
            duration: Number.isFinite(position.duration) && position.duration >= 0 ? position.duration : 0,
            wasPlaying: position.wasPlaying === true,
            ended: position.ended === true,
            updatedAt: Date.now(),
          }
          write(sessionId, positions)
        },
        forget(sessionId, predicate) {
          const positions = read(sessionId)
          let changed = false
          for (const key of Object.keys(positions)) {
            if (predicate(key)) {
              delete positions[key]
              changed = true
            }
          }
          if (changed) write(sessionId, positions)
        },
      }
    }

    /* --------------------------------------------------------------------- */
    /* Per-Session selection of the right-sidebar preview source              */
    /* --------------------------------------------------------------------- */

    function createPreviewStore() {
      const prefix = `${STORAGE_PREFIX}.preview.`
      const cache = new Map()
      const listeners = new Map()
      const notify = sessionId => {
        const group = listeners.get(sessionId)
        if (group === undefined) return
        for (const listener of [...group]) {
          try {
            listener()
          } catch (error) {
            console.error('[dsh-audio-viewer] preview subscription failed', error)
          }
        }
      }
      const read = sessionId => {
        if (cache.has(sessionId)) return cache.get(sessionId)
        let source = null
        try {
          if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(`${prefix}${sessionId}`)
            if (raw !== null) {
              const saved = JSON.parse(raw)
              if (saved !== null && typeof saved === 'object' && saved.version === 1) {
                source = sanitizeSource(saved.source)
              }
            }
          }
        } catch {
          source = null
        }
        cache.set(sessionId, source)
        return source
      }
      const write = (sessionId, source) => {
        cache.set(sessionId, source)
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(`${prefix}${sessionId}`, JSON.stringify({ version: 1, source }))
          }
        } catch {
          // The selected source still renders for this page when persistence is unavailable.
        }
        notify(sessionId)
      }
      return {
        get(sessionId) {
          return read(sessionId)
        },
        set(sessionId, raw) {
          const previous = read(sessionId)
          if (raw === null) {
            if (previous === null) return
            write(sessionId, null)
            return
          }
          const next = sanitizeSource(raw)
          if (next === null) return
          if (previous !== null && previous.key === next.key) return
          write(sessionId, next)
        },
        subscribe(sessionId, listener) {
          let group = listeners.get(sessionId)
          if (group === undefined) {
            group = new Set()
            listeners.set(sessionId, group)
          }
          group.add(listener)
          return () => {
            group.delete(listener)
            if (group.size === 0) listeners.delete(sessionId)
          }
        },
      }
    }

    /* --------------------------------------------------------------------- */
    /* Per-Session local audio library, backed by IndexedDB when available    */
    /* --------------------------------------------------------------------- */

    function randomLocalId() {
      try {
        if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
      } catch {
        // Fall through to a collision-resistant local id.
      }
      return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
    }

    function createLocalLibrary() {
      const sessions = new Map()
      const listeners = new Map()
      let dbPromise = null
      const empty = () => ({ status: 'idle', items: [], persistent: true })
      const entry = sessionId => {
        let value = sessions.get(sessionId)
        if (value === undefined) {
          value = { state: empty(), loaded: false, loading: null }
          sessions.set(sessionId, value)
        }
        return value
      }
      const emit = sessionId => {
        const group = listeners.get(sessionId)
        if (group === undefined) return
        for (const listener of [...group]) {
          try {
            listener()
          } catch (error) {
            console.error('[dsh-audio-viewer] local audio subscription failed', error)
          }
        }
      }
      const setState = (sessionId, next) => {
        entry(sessionId).state = next
        emit(sessionId)
      }
      const getDb = () => {
        if (dbPromise !== null) return dbPromise
        if (typeof indexedDB === 'undefined') return Promise.resolve(null)
        const pending = new Promise((resolve, reject) => {
          let request
          try {
            request = indexedDB.open(DB_NAME, DB_VERSION)
          } catch (error) {
            reject(error)
            return
          }
          request.onupgradeneeded = () => {
            const db = request.result
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
              store.createIndex('sessionId', 'sessionId', { unique: false })
            }
          }
          request.onsuccess = () => {
            const db = request.result
            db.onversionchange = () => {
              db.close()
              if (dbPromise === pending) dbPromise = null
            }
            resolve(db)
          }
          request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
          request.onblocked = () => reject(new Error('IndexedDB open is blocked'))
        })
        dbPromise = pending
        pending.catch(() => {
          if (dbPromise === pending) dbPromise = null
        })
        return pending
      }
      const readRecords = (db, sessionId) => new Promise((resolve, reject) => {
        let transaction
        try {
          transaction = db.transaction(STORE_NAME, 'readonly')
          const request = transaction.objectStore(STORE_NAME).index('sessionId').getAll(sessionId)
          request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : [])
          request.onerror = () => reject(request.error ?? new Error('Local audio read failed'))
        } catch (error) {
          reject(error)
        }
      })
      const putRecord = (db, record) => new Promise((resolve, reject) => {
        let transaction
        try {
          transaction = db.transaction(STORE_NAME, 'readwrite')
          transaction.oncomplete = () => resolve()
          transaction.onerror = () => reject(transaction.error ?? new Error('Local audio write failed'))
          transaction.onabort = () => reject(transaction.error ?? new Error('Local audio write aborted'))
          transaction.objectStore(STORE_NAME).put(record)
        } catch (error) {
          reject(error)
        }
      })
      const deleteRecord = (db, id) => new Promise((resolve, reject) => {
        let transaction
        try {
          transaction = db.transaction(STORE_NAME, 'readwrite')
          transaction.oncomplete = () => resolve()
          transaction.onerror = () => reject(transaction.error ?? new Error('Local audio removal failed'))
          transaction.onabort = () => reject(transaction.error ?? new Error('Local audio removal aborted'))
          transaction.objectStore(STORE_NAME).delete(id)
        } catch (error) {
          reject(error)
        }
      })
      const ensureLoaded = sessionId => {
        const slot = entry(sessionId)
        if (slot.loaded) return Promise.resolve()
        if (slot.loading !== null) return slot.loading
        slot.loading = (async () => {
          if (slot.state.status === 'idle') setState(sessionId, { ...slot.state, status: 'loading' })
          let records = []
          let persistent = true
          try {
            const db = await getDb()
            if (db === null) persistent = false
            else records = await readRecords(db, sessionId)
          } catch (error) {
            console.error('[dsh-audio-viewer] local audio storage is unavailable', error)
            persistent = false
          }
          const merged = new Map(records.filter(record => record !== null && typeof record === 'object').map(record => [record.id, record]))
          for (const record of slot.state.items) merged.set(record.id, record)
          const items = [...merged.values()].sort((left, right) => (left.addedAt ?? 0) - (right.addedAt ?? 0))
          slot.loaded = true
          slot.loading = null
          setState(sessionId, { status: 'ready', items, persistent })
        })()
        return slot.loading
      }
      const add = async (sessionId, files) => {
        await ensureLoaded(sessionId)
        const slot = entry(sessionId)
        let persistent = slot.state.persistent
        let db = null
        if (persistent) {
          try {
            db = await getDb()
          } catch (error) {
            console.error('[dsh-audio-viewer] local audio storage is unavailable', error)
          }
          if (db === null) persistent = false
        }
        const added = []
        let baseTime = Date.now()
        for (const file of files) {
          const name = typeof file.name === 'string' && file.name !== '' ? file.name : 'audio'
          const mime = localMime(file)
          const record = {
            id: randomLocalId(), sessionId, name, mime, size: file.size, addedAt: baseTime, blob: file,
          }
          baseTime += 1
          if (db !== null) {
            try {
              await putRecord(db, record)
            } catch (error) {
              console.error('[dsh-audio-viewer] local audio could not be persisted', error)
              persistent = false
              db = null
            }
          }
          added.push(record)
        }
        setState(sessionId, { status: 'ready', items: [...slot.state.items, ...added], persistent: slot.state.persistent && persistent })
        return { added, persistent: slot.state.persistent }
      }
      const remove = async (sessionId, id) => {
        const slot = entry(sessionId)
        if (!slot.state.items.some(record => record.id === id)) return
        try {
          const db = await getDb()
          if (db !== null) await deleteRecord(db, id)
        } catch (error) {
          console.error('[dsh-audio-viewer] local audio could not be removed from storage', error)
        }
        setState(sessionId, { ...slot.state, items: slot.state.items.filter(record => record.id !== id) })
      }
      return {
        get(sessionId) {
          return entry(sessionId).state
        },
        subscribe(sessionId, listener) {
          let group = listeners.get(sessionId)
          if (group === undefined) {
            group = new Set()
            listeners.set(sessionId, group)
          }
          group.add(listener)
          return () => {
            group.delete(listener)
            if (group.size === 0) listeners.delete(sessionId)
          }
        },
        ensureLoaded,
        add,
        remove,
      }
    }

    /* --------------------------------------------------------------------- */
    /* Shared read-only icon primitives (inline, no Host component imports)   */
    /* --------------------------------------------------------------------- */

    function WaveIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 2.5, y: 8, width: 2.2, height: 4, rx: 1.1, fill: 'currentColor' }),
        h('rect', { x: 6.1, y: 5, width: 2.2, height: 10, rx: 1.1, fill: 'currentColor' }),
        h('rect', { x: 9.7, y: 2.5, width: 2.2, height: 15, rx: 1.1, fill: 'currentColor' }),
        h('rect', { x: 13.3, y: 6, width: 2.2, height: 8, rx: 1.1, fill: 'currentColor' }),
      )
    }

    function PlayIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'currentColor', 'aria-hidden': true },
        h('path', { d: 'M6.5 4.3a1 1 0 0 1 1.52-.85l8.05 5.7a1 1 0 0 1 0 1.7l-8.05 5.7a1 1 0 0 1-1.52-.85V4.3Z' }),
      )
    }

    function PauseIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'currentColor', 'aria-hidden': true },
        h('rect', { x: 5, y: 3.5, width: 3.5, height: 13, rx: 1 }),
        h('rect', { x: 11.5, y: 3.5, width: 3.5, height: 13, rx: 1 }),
      )
    }

    function CloseIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'm5.5 5.5 9 9m0-9-9 9' }),
      )
    }

    function PlusIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M10 4v12M4 10h12' }),
      )
    }

    function StyleTag() {
      return h('style', { 'data-dsh-audio-viewer': '' }, CSS)
    }

    function useStore(store, sessionId) {
      const subscribe = useCallback(listener => store.subscribe(sessionId, listener), [store, sessionId])
      const getSnapshot = useCallback(() => store.get(sessionId), [store, sessionId])
      return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    }

    function useLocalLibrary(library, sessionId) {
      const state = useStore(library, sessionId)
      useEffect(() => {
        void library.ensureLoaded(sessionId)
      }, [library, sessionId])
      return state
    }

    /* --------------------------------------------------------------------- */
    /* One owned audio element per mounted player                            */
    /* --------------------------------------------------------------------- */

    function AudioPlayer({
      t, sessionId, instanceKey, source, blob, variant = 'card', positionStore, onRemove, removeLabel, onOpen, openLabel, deferSeekUntilUpgrade = false,
    }) {
      const audioRef = useRef(null)
      const [objectUrl, setObjectUrl] = useState(null)
      const [status, setStatus] = useState('loading')
      const [playing, setPlaying] = useState(false)
      const [currentTime, setCurrentTime] = useState(0)
      const [duration, setDuration] = useState(0)
      const readyRef = useRef(false)
      const latestRef = useRef({ playing: false, currentTime: 0, duration: 0, ended: false })
      const lastTimeSaveRef = useRef(0)
      const pendingSeekRef = useRef(null)
      const resumeAfterUpgradeRef = useRef(false)
      const sourceKind = source.kind

      useEffect(() => {
        if (sourceKind !== 'local' && sourceKind !== 'file') {
          setObjectUrl(null)
          return undefined
        }
        if (!(blob instanceof Blob)) {
          setObjectUrl(null)
          return undefined
        }
        const url = URL.createObjectURL(blob)
        setObjectUrl(url)
        return () => { URL.revokeObjectURL(url) }
      }, [sourceKind, blob])

      const mediaSrc = sourceKind === 'local' || sourceKind === 'file'
        ? (typeof source.url === 'string' && source.url !== '' ? source.url : objectUrl)
        : sourceKind === 'loopback'
          ? source.url
        : sourceKind === 'workspace'
          ? workspaceAudioUrl(sessionId, source.path)
          : sourceKind === 'attachment'
            ? attachmentUrl(sessionId, source.attachment)
            : sourceKind === 'url'
              ? source.url
              : null

      useEffect(() => {
        // Switching Session remounts this component with fresh refs; that must
        // stay paused. Only an in-place source upgrade (stream -> Blob) may
        // carry the current playing state across the reload.
        const awaitingLocalUrl = mediaSrc === null && (sourceKind === 'local' || sourceKind === 'file') && blob instanceof Blob
        if (awaitingLocalUrl) {
          setStatus('loading')
          return
        }
        resumeAfterUpgradeRef.current = latestRef.current.playing === true
        readyRef.current = false
        latestRef.current = { playing: false, currentTime: 0, duration: 0, ended: false }
        setStatus(mediaSrc === null && !awaitingLocalUrl ? 'error' : 'loading')
        setPlaying(false)
        setCurrentTime(0)
        setDuration(0)
        const audio = audioRef.current
        if (audio !== null && mediaSrc !== null) {
          try { audio.load() } catch { /* The media error event reports an unusable source. */ }
        }
      }, [mediaSrc])

      // Capture the element for the lifetime of this source. On unmount React
      // clears refs before passive cleanup, but the captured element still has
      // the final playback position.
      useEffect(() => {
        const audio = audioRef.current
        if (audio === null) return undefined
        const save = ended => {
          if (!readyRef.current) return
          const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : latestRef.current.duration
          const endedNow = ended === true || audio.ended === true || latestRef.current.ended === true
          positionStore.set(sessionId, instanceKey, {
            time: endedNow ? 0 : (Number.isFinite(audio.currentTime) ? audio.currentTime : latestRef.current.currentTime),
            duration: d,
            wasPlaying: endedNow ? false : latestRef.current.playing,
            ended: endedNow,
          })
        }
        const onPageHide = () => { save(false) }
        window.addEventListener('pagehide', onPageHide)
        return () => {
          window.removeEventListener('pagehide', onPageHide)
          save(false)
        }
      }, [sessionId, instanceKey, mediaSrc, positionStore])

      const saveNow = ended => {
        if (!readyRef.current) return
        const audio = audioRef.current
        if (audio === null) return
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : latestRef.current.duration
        const endedNow = ended === true || audio.ended === true || latestRef.current.ended === true
        positionStore.set(sessionId, instanceKey, {
          time: endedNow ? 0 : audio.currentTime,
          duration: d,
          wasPlaying: endedNow ? false : latestRef.current.playing,
          ended: endedNow,
        })
      }

      const onLoadedMetadata = () => {
        const audio = audioRef.current
        if (audio === null) return
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
        latestRef.current.duration = d
        setDuration(d)
        const saved = positionStore.get(sessionId, instanceKey)
        const pending = pendingSeekRef.current
        const savedTime = saved !== undefined && saved.ended !== true && saved.time > 0 ? saved.time : null
        const desiredTime = pending ?? savedTime
        if (desiredTime !== null && d > 0) {
          const target = Math.min(Math.max(desiredTime, 0), Math.max(0, d - 0.05))
          if (pending !== null) pendingSeekRef.current = null
          try {
            audio.currentTime = target
            latestRef.current.currentTime = target
            setCurrentTime(target)
          } catch {
            // A container that cannot seek simply starts from its beginning.
          }
        }
        readyRef.current = true
        setStatus('ready')
        if (resumeAfterUpgradeRef.current) {
          resumeAfterUpgradeRef.current = false
          try {
            const attempt = audio.play()
            if (attempt !== undefined && typeof attempt.catch === 'function') {
              attempt.catch(() => { /* Keep the upgraded source paused if playback is refused. */ })
            }
          } catch {
            // The upgraded source remains paused at the restored position.
          }
        }
      }

      const onDurationChange = () => {
        const audio = audioRef.current
        if (audio === null) return
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
        latestRef.current.duration = d
        if (d > 0) setDuration(d)
      }

      const onTimeUpdate = () => {
        const audio = audioRef.current
        if (audio === null) return
        if (pendingSeekRef.current !== null) return
        const time = Number.isFinite(audio.currentTime) ? audio.currentTime : 0
        latestRef.current.currentTime = time
        setCurrentTime(time)
        if (readyRef.current) {
          const now = Date.now()
          if (now - lastTimeSaveRef.current >= 500) {
            lastTimeSaveRef.current = now
            saveNow(false)
          }
        }
      }

      const onPlay = () => {
        latestRef.current.playing = true
        latestRef.current.ended = false
        setPlaying(true)
        saveNow(false)
      }

      const onPause = () => {
        latestRef.current.playing = false
        setPlaying(false)
        const audio = audioRef.current
        const ended = audio !== null && audio.ended === true
        if (ended) latestRef.current.ended = true
        saveNow(ended)
      }

      const onEnded = () => {
        latestRef.current.playing = false
        latestRef.current.ended = true
        setPlaying(false)
        saveNow(true)
      }

      const onPlaying = () => { setStatus('ready') }
      const onCanPlay = () => { if (readyRef.current) setStatus('ready') }
      const onError = () => {
        readyRef.current = false
        latestRef.current.playing = false
        setPlaying(false)
        setStatus('error')
      }

      const toggle = () => {
        const audio = audioRef.current
        if (audio === null || mediaSrc === null) return
        if (playing) {
          audio.pause()
          return
        }
        try {
          const attempt = audio.play()
          if (attempt !== undefined && typeof attempt.catch === 'function') {
            attempt.catch(error => {
              if (error?.name !== 'NotAllowedError' && error?.name !== 'AbortError') {
                // A load/decoding failure also reaches onError; keep the paused view usable.
                setStatus('error')
              }
            })
          }
        } catch {
          setStatus('error')
        }
      }

      const retry = () => {
        const audio = audioRef.current
        if (audio === null || mediaSrc === null) return
        setStatus('loading')
        try { audio.load() } catch { setStatus('error') }
      }

      const seek = event => {
        const audio = audioRef.current
        const target = Number(event.target.value)
        if (audio === null || !Number.isFinite(target)) return
        const bounded = Math.min(Math.max(target, 0), duration > 0 ? duration : target)
        let canSeek = false
        try {
          canSeek = audio.seekable.length > 0
            && audio.seekable.end(audio.seekable.length - 1) >= Math.max(0, bounded - 0.05)
        } catch { /* An unseekable resource reports an empty range. */ }
        if (!canSeek && deferSeekUntilUpgrade) {
          pendingSeekRef.current = bounded
          latestRef.current.currentTime = bounded
          latestRef.current.ended = false
          setCurrentTime(bounded)
          return
        }
        try { audio.currentTime = bounded } catch { return }
        latestRef.current.currentTime = bounded
        latestRef.current.ended = false
        setCurrentTime(bounded)
        saveNow(false)
      }

      const mime = typeof source.mime === 'string' && source.mime !== '' ? source.mime : 'audio/*'
      const badge = typeBadge(source.name, mime)
      const originLabel = source.kind === 'local'
        ? t('card.local')
        : source.kind === 'url' ? t('card.url')
          : source.kind === 'file' || source.kind === 'workspace' || source.kind === 'loopback'
            ? t('card.deliverable') : t('card.file')
      const seekable = status !== 'error' && duration > 0 && Number.isFinite(duration)
      const shownTime = Math.min(currentTime, duration > 0 ? duration : currentTime)
      const totalText = duration > 0 ? formatTime(duration) : '--:--'
      const elapsedLabel = `${t('player.elapsed')}: ${formatTime(shownTime)}`
      const totalLabel = `${t('player.total')}: ${totalText}`
      const metaChildren = [
        h('span', { key: 'mime' }, mime),
        h('span', { key: 'dot-1', className: 'dsh-audio-dot', 'aria-hidden': true }, '·'),
        h('span', { key: 'origin' }, originLabel),
      ]
      if (source.size !== undefined && Number.isFinite(source.size) && source.size >= 0) {
        metaChildren.push(h('span', { key: 'dot-2', className: 'dsh-audio-dot', 'aria-hidden': true }, '·'))
        metaChildren.push(h('span', { key: 'size' }, formatBytes(source.size)))
      }
      if (typeof onOpen === 'function') {
        metaChildren.push(h('button', {
          key: 'open', type: 'button', className: 'dsh-audio-link-button', onClick: onOpen,
        }, openLabel ?? t('player.openInPreview')))
      }
      return h('div', {
        className: `dsh-audio-viewer dsh-audio-player dsh-audio-player--${variant}`,
        'data-dsh-audio-player': variant,
        'data-audio-kind': source.kind,
        'data-audio-playing': playing ? 'true' : 'false',
        'aria-busy': status === 'loading' ? 'true' : undefined,
      },
        h('audio', {
          ref: audioRef, src: mediaSrc ?? undefined, preload: 'metadata', playsInline: true,
          'aria-hidden': true, tabIndex: -1,
          onLoadedMetadata, onDurationChange, onTimeUpdate, onPlay, onPause, onEnded,
          onPlaying, onCanPlay, onError,
        }),
        h('div', { className: 'dsh-audio-player-main' },
          h('button', {
            type: 'button', className: 'dsh-audio-play', onClick: toggle,
            disabled: mediaSrc === null || status === 'error',
            'aria-label': playing ? t('player.pause') : t('player.play'),
            title: playing ? t('player.pause') : t('player.play'),
          }, playing ? h(PauseIcon, { size: variant === 'preview' ? 20 : 16 }) : h(PlayIcon, { size: variant === 'preview' ? 20 : 16 })),
          h('div', { className: 'dsh-audio-info' },
            h('div', { className: 'dsh-audio-heading' },
              h('span', { className: 'dsh-audio-name', title: source.name }, source.name),
              h('span', { className: 'dsh-audio-type', title: mime }, badge),
            ),
            h('div', { className: 'dsh-audio-meta' }, ...metaChildren),
          ),
          typeof onRemove === 'function' && h('button', {
            type: 'button', className: 'dsh-audio-icon-button', onClick: onRemove,
            'aria-label': removeLabel ?? t('shelf.remove', { name: source.name }),
            title: removeLabel ?? t('shelf.remove', { name: source.name }),
          }, h(CloseIcon, { size: 14 })),
        ),
        h('div', { className: 'dsh-audio-progress-row' },
          h('span', { className: 'dsh-audio-time', 'aria-label': elapsedLabel }, formatTime(shownTime)),
          h('input', {
            type: 'range', className: 'dsh-audio-range', min: 0, max: duration > 0 ? duration : 1,
            step: 0.01, value: seekable ? shownTime : 0, disabled: !seekable, onChange: seek,
            'aria-label': t('player.seek'),
            'aria-valuetext': `${formatTime(shownTime)} / ${totalText}`,
          }),
          h('span', { className: 'dsh-audio-time dsh-audio-time--total', 'aria-label': totalLabel }, totalText),
        ),
        status === 'error' && h('div', { className: 'dsh-audio-error', role: 'alert' },
          h('span', null, t('player.loadFailed'), ' '),
          mediaSrc !== null && h('button', {
            type: 'button', className: 'dsh-audio-link-button', onClick: retry,
          }, t('player.retry')),
        ),
      )
    }

    /* --------------------------------------------------------------------- */
    /* Conversation Chat node renderer for audio cards                        */
    /* --------------------------------------------------------------------- */

    function AudioCardsView({ node, sessionId, t, positionStore, onOpenPreview }) {
      const items = Array.isArray(node?.data?.items)
        ? node.data.items.filter(item => extensionOf(item.name) === 'mp3')
        : []
      if (items.length === 0) return null
      return h('div', {
        className: 'dsh-audio-cards', 'data-role': node.data.role ?? 'assistant', 'data-dsh-audio-cards': '',
      },
        h(StyleTag),
        ...items.map(item => h(AudioPlayer, {
          key: item.key,
          t, sessionId, source: item, variant: 'card', positionStore,
          instanceKey: `card:${node.key}:${item.key}`,
          onOpen: item.kind === 'url' ? () => { onOpenPreview(sessionId, item) } : undefined,
        })),
      )
    }

    /* --------------------------------------------------------------------- */
    /* Local audio area above the composer (choose or drop local files)      */
    /* --------------------------------------------------------------------- */

    function LocalAudioShelf({ sessionId, t, library, previewStore, positionStore }) {
      const state = useLocalLibrary(library, sessionId)
      const inputRef = useRef(null)
      const [dragActive, setDragActive] = useState(false)
      const [notice, setNotice] = useState(null)
      const busyRef = useRef(false)

      const addFiles = async fileList => {
        const files = Array.from(fileList ?? [])
        if (files.length === 0 || busyRef.current) return
        const accepted = files.filter(isAudioFile)
        const rejected = files.length - accepted.length
        if (accepted.length === 0) {
          if (rejected > 0) setNotice({ error: true, text: t('shelf.unsupported') })
          return
        }
        busyRef.current = true
        try {
          const result = await library.add(sessionId, accepted)
          if (!result.persistent) setNotice({ error: false, text: t('shelf.memoryOnly') })
          else if (rejected > 0) setNotice({ error: false, text: t('shelf.skipped') })
          else setNotice(null)
        } catch (error) {
          console.error('[dsh-audio-viewer] local audio could not be added', error)
          setNotice({ error: true, text: t('shelf.saveFailed') })
        } finally {
          busyRef.current = false
        }
      }

      const onPick = () => {
        if (inputRef.current !== null) inputRef.current.click()
      }
      const onInput = event => {
        void addFiles(event.target.files)
        event.target.value = ''
      }
      const claimDrag = event => {
        // The local audio zone owns file drags that land on it. Do not let the
        // shared composer attachment intake also turn these into model input
        // attachments or replace the allowed drop effect while this zone is
        // locked/running. The synthetic window dragend below resets any drag
        // state the shared document-level overlay had from another target.
        event.preventDefault()
        event.stopPropagation()
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
      }
      const onDragEnter = event => {
        if (event.dataTransfer?.types?.includes?.('Files') !== true) return
        claimDrag(event)
        setDragActive(true)
      }
      const onDragOver = event => {
        if (event.dataTransfer?.types?.includes?.('Files') !== true) return
        claimDrag(event)
        try { event.dataTransfer.dropEffect = 'copy' } catch { /* Some carriers expose a read-only dropEffect. */ }
        setDragActive(true)
      }
      const onDragLeave = event => {
        if (event.currentTarget.contains(event.relatedTarget)) return
        // Let dragleave bubble so the shared overlay's nested-enter counter
        // returns to zero if a drag entered the page outside this zone first.
        setDragActive(false)
      }
      const onDrop = event => {
        setDragActive(false)
        if (event.dataTransfer === null) return
        if ((event.dataTransfer.files?.length ?? 0) === 0) return
        claimDrag(event)
        void addFiles(event.dataTransfer.files)
        try {
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('dragend'))
        } catch {
          // The local drop is already handled; this only clears shared drag state.
        }
      }

      const remove = async record => {
        const current = previewStore.get(sessionId)
        if (current !== null && current.kind === 'local' && current.localId === record.id) previewStore.set(sessionId, null)
        positionStore.forget(sessionId, key => key === `local:${record.id}` || key === `preview:local:${record.id}`)
        try {
          await library.remove(sessionId, record.id)
        } catch (error) {
          console.error('[dsh-audio-viewer] local audio could not be removed', error)
          setNotice({ error: true, text: t('shelf.saveFailed') })
        }
      }

      const items = Array.isArray(state.items) ? state.items : []
      return h('section', {
        className: 'dsh-audio-viewer dsh-audio-shelf',
        'aria-label': t('shelf.title'),
        'data-dsh-audio-shelf': '',
        'data-drag-active': dragActive ? 'true' : 'false',
        onDragEnter, onDragOver, onDragLeave, onDrop,
      },
        h(StyleTag),
        h('div', { className: 'dsh-audio-shelf-bar' },
          h('span', { className: 'dsh-audio-shelf-title' }, h(WaveIcon, { size: 16 }), h('span', null, t('shelf.title'))),
          h('span', { className: 'dsh-audio-shelf-hint' }, dragActive ? t('shelf.drop') : t('shelf.hint')),
          h('button', { type: 'button', className: 'dsh-audio-pill', onClick: onPick }, h(PlusIcon, { size: 14 }), h('span', null, t('shelf.pick'))),
          h('input', {
            ref: inputRef, type: 'file', multiple: true, accept: ACCEPT, hidden: true,
            tabIndex: -1, 'aria-hidden': true, onChange: onInput,
          }),
        ),
        state.status === 'loading' && h('div', { className: 'dsh-audio-shelf-notice', role: 'status' }, t('shelf.loading')),
        notice !== null && h('div', { className: 'dsh-audio-shelf-notice', role: notice.error ? 'alert' : 'status' }, notice.text),
        items.length > 0 && h('div', { className: 'dsh-audio-shelf-list' },
          ...items.map(record => h(AudioPlayer, {
            key: record.id,
            t, sessionId, source: {
              key: `local:${record.id}`, kind: 'local', name: record.name, mime: record.mime, size: record.size,
              localId: record.id,
            },
            blob: record.blob, variant: 'card', positionStore, instanceKey: `local:${record.id}`,
            onRemove: () => { void remove(record) }, removeLabel: t('shelf.remove', { name: record.name }),
          })),
        ),
      )
    }

    /* --------------------------------------------------------------------- */
    /* Independent right-sidebar preview player                               */
    /* --------------------------------------------------------------------- */

    function PreviewTitle({ sessionId, t, useTabInfo, previewStore }) {
      // The framework-bound hook keeps this title subscribed to its own tab
      // occurrence and navigation while the selected audio comes from the
      // plugin-owned per-Session store.
      useTabInfo()
      const source = useStore(previewStore, sessionId)
      const label = source?.name || t('preview.title')
      return h('span', { className: 'dsh-audio-title', title: label, 'data-dsh-audio-preview-title': '' },
        h(WaveIcon, { size: 14 }),
        h('span', { className: 'dsh-audio-title-text' }, label),
      )
    }

    function PreviewBody({ sessionId, t, useTabInfo, previewStore, localLibrary, positionStore }) {
      useTabInfo()
      const source = useStore(previewStore, sessionId)
      const library = useLocalLibrary(localLibrary, sessionId)
      let content = null
      if (source === null) {
        content = h('div', { className: 'dsh-audio-preview-empty' },
          h('span', { className: 'dsh-audio-preview-empty-icon' }, h(WaveIcon, { size: 28 })),
          h('p', { className: 'dsh-audio-preview-empty-title' }, t('preview.emptyTitle')),
          h('p', { className: 'dsh-audio-preview-empty-hint' }, t('preview.emptyHint')),
        )
      } else if (source.kind === 'local' && library.status !== 'ready') {
        content = h('div', { className: 'dsh-audio-preview-empty', role: 'status' },
          h('span', { className: 'dsh-audio-preview-empty-icon' }, h(WaveIcon, { size: 28 })),
          h('p', { className: 'dsh-audio-preview-empty-hint' }, t('preview.loadingLocal')),
        )
      } else if (source.kind === 'local') {
        const record = library.items.find(item => item.id === source.localId)
        if (record === undefined) {
          content = h('div', { className: 'dsh-audio-preview-empty', role: 'alert' },
            h('span', { className: 'dsh-audio-preview-empty-icon' }, h(WaveIcon, { size: 28 })),
            h('p', { className: 'dsh-audio-preview-empty-hint' }, t('preview.missingLocal')),
          )
        } else {
          content = h(AudioPlayer, {
            key: `${sessionId}|preview:${source.key}`,
            t, sessionId, source, blob: record.blob, variant: 'preview', positionStore,
            instanceKey: `preview:${source.key}`,
          })
        }
      } else {
        content = h(AudioPlayer, {
          key: `${sessionId}|preview:${source.key}`,
          t, sessionId, source, variant: 'preview', positionStore,
          instanceKey: `preview:${source.key}`,
        })
      }
      return h('div', { className: 'dsh-audio-viewer dsh-audio-preview', 'data-dsh-audio-preview': '' },
        h(StyleTag),
        h('div', { className: 'dsh-audio-preview-kicker' }, h(WaveIcon, { size: 16 }), h('span', null, t('preview.kicker'))),
        content,
        h('p', { className: 'dsh-audio-preview-note' }, t('preview.note')),
      )
    }

    /* --------------------------------------------------------------------- */
    /* Delivered audio files and audio document preview                       */
    /* --------------------------------------------------------------------- */

    function basenameOfPath(value) {
      const text = String(value ?? '')
      const index = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'))
      return (index < 0 ? text : text.slice(index + 1)) || 'audio'
    }

    function resourceAudioName(address) {
      try {
        return basenameOfPath(decodeURIComponent(String(address ?? '')))
      } catch {
        return basenameOfPath(address)
      }
    }

    function resourceFileFromAddress(address) {
      const prefix = 'dsh-resource://file/session/'
      if (typeof address !== 'string' || !address.startsWith(prefix)) return null
      const end = address.search(/[?#]/)
      const rest = address.slice(prefix.length, end === -1 ? undefined : end).split('/')
      if (rest.length < 2 || rest[0] === '') return null
      try {
        return {
          sessionId: decodeURIComponent(rest[0]),
          path: rest.slice(1).map(decodeURIComponent).join('/'),
        }
      } catch {
        return null
      }
    }

    function AudioDocumentBody({ content, resourceAddress, t, positionStore }) {
      const name = resourceAudioName(resourceAddress)
      const mime = audioMimeFromName(name) ?? 'audio/*'
      const revision = content?.kind === 'renderer' ? content.revision : null
      const file = resourceFileFromAddress(resourceAddress)
      const media = useMediaServer()
      useEffect(() => {
        if (revision === null) return
        if (media.status === 'ready' && file !== null) content.loaded?.('audio-loopback')
        else if (media.status === 'error' || (media.status === 'ready' && file === null)) content.failed?.()
      }, [revision, media.status, resourceAddress])
      let body
      if (media.status === 'loading') {
        body = h('p', { className: 'dsh-audio-preview-note' }, t('player.loading'))
      } else if (media.status === 'error' || file === null) {
        body = h('p', { className: 'dsh-audio-preview-alert', role: 'alert' }, t('player.loadFailed'))
      } else {
        body = h(AudioPlayer, {
          t, sessionId: file.sessionId, variant: 'preview', positionStore,
          source: {
            kind: 'loopback', key: `document:${resourceAddress}`, name, mime,
            url: loopbackFileUrl(media.info, file.sessionId, file.path),
          },
          instanceKey: `document:${resourceAddress}`,
        })
      }
      return h('div', { className: 'dsh-audio-viewer dsh-audio-preview', 'data-dsh-audio-document': '' },
        h(StyleTag),
        h('div', { className: 'dsh-audio-preview-kicker' }, h(WaveIcon, { size: 16 }), h('span', null, t('preview.kicker'))),
        body,
        h('p', { className: 'dsh-audio-preview-note' }, t('preview.note')),
      )
    }

    function VideoDocumentBody({ content, resourceAddress, t }) {
      const name = resourceAudioName(resourceAddress)
      const mime = videoMimeFromName(name) ?? 'video/mp4'
      const revision = content?.kind === 'renderer' ? content.revision : null
      const file = resourceFileFromAddress(resourceAddress)
      const media = useMediaServer()
      const [failed, setFailed] = useState(false)

      useEffect(() => {
        setFailed(false)
        if (revision === null) return
        if (media.status === 'ready' && file !== null) content.loaded?.('video-loopback')
        else if (media.status === 'error' || (media.status === 'ready' && file === null)) content.failed?.()
      }, [revision, media.status, resourceAddress])

      const body = media.status === 'loading'
        ? h('p', { className: 'dsh-audio-preview-note' }, t('video.loading'))
        : media.status === 'error' || file === null || failed
          ? h('p', { className: 'dsh-audio-preview-alert', role: 'alert' }, t('video.loadFailed'))
          : h('video', {
            className: 'dsh-video-player',
            src: loopbackFileUrl(media.info, file.sessionId, file.path),
            controls: true, playsInline: true, preload: 'metadata', 'aria-label': t('video.title'),
            onError: () => setFailed(true),
          })

      return h('div', { className: 'dsh-audio-viewer dsh-audio-preview', 'data-dsh-video-document': '' },
        h(StyleTag),
        h('div', { className: 'dsh-audio-preview-kicker' }, h(WaveIcon, { size: 16 }), h('span', null, t('video.kicker'))),
        h('div', { className: 'dsh-video-head' },
          h('span', { className: 'dsh-audio-name' }, name),
          h('span', { className: 'dsh-audio-type' }, typeBadge(name, mime)),
        ),
        body,
        h('p', { className: 'dsh-audio-preview-note' }, t('video.note')),
      )
    }

    function DeliveredAudioItem({ file, sessionId, t, positionStore, openFile }) {
      const path = file.path
      const name = basenameOfPath(path)
      const mime = audioMimeFromName(name) ?? 'audio/*'
      const media = useMediaServer()
      if (media.status === 'loading') {
        return h('div', { className: 'dsh-audio-player', 'data-audio-deliverable': '' },
          h('div', { className: 'dsh-audio-info' },
            h('div', { className: 'dsh-audio-heading' }, h('span', { className: 'dsh-audio-name' }, name)),
            h('div', { className: 'dsh-audio-meta' }, h('span', null, t('player.loading'))),
          ),
        )
      }
      if (media.status === 'error') {
        return h('div', { className: 'dsh-audio-player', 'data-audio-deliverable': '' },
          h('div', { className: 'dsh-audio-info' },
            h('div', { className: 'dsh-audio-heading' }, h('span', { className: 'dsh-audio-name' }, name)),
            h('div', { className: 'dsh-audio-error', role: 'alert' }, t('player.loadFailed')),
          ),
        )
      }
      return h(AudioPlayer, {
        t, sessionId, variant: 'card', positionStore,
        source: {
          kind: 'loopback', key: `deliverable:${path}`, name, mime,
          url: loopbackFileUrl(media.info, sessionId, path),
        },
        instanceKey: `deliverable:${path}`,
        onOpen: () => openFile(path),
        openLabel: t('player.openInPreview'),
      })
    }

    function DeliveredAudioCards(props) {
      const turnData = props.turn?.data?.get?.('deliverables')
      const presented = Array.isArray(turnData?.presented) ? turnData.presented : []
      const seen = new Set()
      const files = presented.filter(file => {
        if (!file || typeof file.path !== 'string') return false
        // Match Codex: only MP3 gets an inline player. Other delivered audio
        // (for example FLAC) stays a normal file card and opens in the right preview.
        if (extensionOf(file.path) !== 'mp3' || seen.has(file.path)) return false
        seen.add(file.path)
        return true
      })
      if (files.length === 0) return null
      return h('div', {
        className: 'dsh-audio-cards dsh-audio-deliverables', 'data-role': 'assistant',
        'data-dsh-audio-deliverables': '',
      },
        h(StyleTag),
        ...files.map(file => h(DeliveredAudioItem, {
          key: `${file.seq}:${file.index}:${file.path}`,
          file, sessionId: props.sessionId, t: props.t, positionStore: props.positionStore,
          readBytes: props.readBytes, openFile: props.openFile,
        })),
      )
    }

    /* --------------------------------------------------------------------- */
    /* Registration                                                           */
    /* --------------------------------------------------------------------- */

    return {
      inject: ['slots', 'locale', 'uiConversation', 'sidebarRight', 'sidebarRightTabs', 'remote', 'remote.workspaceFiles', 'documentPreviews'],
      /** Pure projections used by the package's dependency-free unit checks. */
      __test: Object.freeze({
        audioItemsFromContent,
        linksInText,
        sourceFromUrl,
        audioMimeFromName,
        videoMimeFromName,
        typeBadge,
        formatTime,
        formatBytes,
        isAudioFile,
        sanitizeSource,
      }),
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        const positionStore = createPositionStore()
        const previewStore = createPreviewStore()
        const localLibrary = createLocalLibrary()
        const readFileBytes = (sessionId, path, signal) =>
          ctx.remote.workspaceFiles.readBytes(sessionId, path, {}, signal)
        const readFileRange = (sessionId, path, offset, length, signal) =>
          ctx.remote.workspaceFiles.readBytes(sessionId, path, { range: { offset, length } }, signal)
        if (typeof location !== 'undefined') void loadMediaServer().catch(() => {})

        ctx.effect(() => ctx.locale.register(NS, LOCALES), 'dsh-audio-viewer: dictionaries')

        /*
         * A separate Definition adds rows after durable messages that actually
         * carry audio. It is non-exclusive: the existing user and assistant
         * renderers keep ownership of their messages. The projected kinds stay
         * plain JSON and are never appended to the Session log.
         */
        const audioCardsDefinition = {
          kind: NODE_KIND,
          target: 'chat',
          match(event) {
            if (event.type === 'user/message') {
              if (event.surfaceOp !== undefined && event.surfaceOp !== 'append') return null
              if (event.data?.source?.kind !== 'user') return null
              if (audioItemsFromContent(event.data.content).length === 0) return null
              return { id: `user:${String(event.data.id)}`, role: 'start' }
            }
            if (event.type === 'assistant/message') {
              if (event.surfaceOp !== undefined && event.surfaceOp !== 'append') return null
              const message = event.data?.message
              if (message === null || typeof message !== 'object') return null
              if (audioItemsFromContent(message.content).length === 0) return null
              return { id: `assistant:${String(message.id)}`, role: 'start' }
            }
            return null
          },
          start(_context, match) {
            const event = match.event
            if (event.type === 'user/message') {
              return { role: 'user', items: audioItemsFromContent(event.data.content) }
            }
            if (event.type === 'assistant/message') {
              return { role: 'assistant', items: audioItemsFromContent(event.data.message.content) }
            }
            return { role: 'assistant', items: [] }
          },
          update(context) {
            return context.state
          },
          buildViewNode(context) {
            if (context.state === undefined || context.state.items.length === 0) return null
            const start = context.start ?? context.matches[0]
            if (start === undefined) return null
            const anchorSeq = start.event.seq + 0.2
            return {
              key: context.key,
              kind: NODE_KIND,
              id: context.id,
              target: 'chat',
              anchorSeq,
              location: start.location ?? { kind: 'unresolved' },
              visibility: 'visible',
              // Sit beside the message outside the Turn process disclosure.
              groupTree: 'turn',
              data: context.state,
            }
          },
        }
        ctx.uiConversation.events.register(audioCardsDefinition)

        const onOpenPreview = (sessionId, source) => {
          const normalized = sanitizeSource(source)
          if (normalized === null) return
          previewStore.set(sessionId, normalized)
          try {
            if (ctx.sidebarRight.mounted.getSnapshot() !== sessionId) return
            const open = ctx.sidebarRight.openTabs.getSnapshot()
              .filter(tab => tab.sessionId === sessionId && tab.kind === TAB_KIND)
            if (open.length > 0) {
              ctx.sidebarRight.focus(open[0].tabId)
              const activeTab = typeof ctx.sidebarRight.active === 'function' ? ctx.sidebarRight.active() : undefined
              if (activeTab !== undefined && activeTab.kind === TAB_KIND) return
            }
            ctx.sidebarRight.openTab(TAB_KIND, { params: { sourceKey: normalized.key } })
          } catch (error) {
            console.error('[dsh-audio-viewer] preview player could not be opened', error)
          }
        }

        const AudioCardsNode = props => h(AudioCardsView, { ...props, positionStore, onOpenPreview })
        ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
          name: 'conversation.chat.node', key: NODE_KIND, locale: NS,
        }, AudioCardsNode))

        const DeliveredAudioTail = props => h(DeliveredAudioCards, {
          ...props, positionStore, readBytes: readFileBytes,
        })
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail', id: `${PACKAGE}:delivered-audio`, locale: NS,
        }, DeliveredAudioTail))

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          multiple: false,
          title: () => t('preview.title'),
        }), 'dsh-audio-viewer: preview tab type')

        const PreviewTitleView = props => h(PreviewTitle, { ...props, previewStore })
        ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS,
        }, PreviewTitleView))

        const PreviewBodyView = props => h(PreviewBody, {
          ...props, previewStore, localLibrary, positionStore,
        })
        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NS,
        }, PreviewBodyView))

        const AUDIO_DOCUMENT_ID = `${PACKAGE}:audio-document`
        const AUDIO_EXTENSIONS = Object.keys(AUDIO_MIME)
        ctx.effect(() => ctx.documentPreviews.register({
          id: AUDIO_DOCUMENT_ID,
          extensions: AUDIO_EXTENSIONS,
          binaryExtensions: AUDIO_EXTENSIONS,
          priority: 'extension',
          title: () => t('preview.title'),
          loading: 'renderer',
          wrap: false,
        }), 'dsh-audio-viewer: audio document preview metadata')
        const AudioDocumentView = props => h(AudioDocumentBody, { ...props, positionStore })
        ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
          name: 'sidebar.right.tab.document', key: AUDIO_DOCUMENT_ID, locale: NS,
        }, AudioDocumentView))

        const VIDEO_DOCUMENT_ID = `${PACKAGE}:video-document`
        const VIDEO_EXTENSIONS = Object.keys(VIDEO_MIME)
        ctx.effect(() => ctx.documentPreviews.register({
          id: VIDEO_DOCUMENT_ID,
          extensions: VIDEO_EXTENSIONS,
          binaryExtensions: VIDEO_EXTENSIONS,
          priority: 'extension',
          title: () => t('video.title'),
          loading: 'renderer',
          wrap: false,
        }), 'dsh-audio-viewer: video document preview metadata')
        const VideoDocumentView = VideoDocumentBody
        ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
          name: 'sidebar.right.tab.document', key: VIDEO_DOCUMENT_ID, locale: NS,
        }, VideoDocumentView))

        /*
         * Chat's Markdown anchors are the only public DOM representation of an
         * audio link. Capture an ordinary left click before the Host's link
         * delegate runs, and open our registered right-Sidebar player instead.
         * The listener exists only for this Client plugin's lifetime.
         */
        if (typeof document !== 'undefined') {
          const onLinkClick = event => {
            if (event.defaultPrevented || event.button !== 0) return
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const path = typeof event.composedPath === 'function' ? event.composedPath() : []
            let anchor = null
            for (const candidate of path) {
              if (candidate !== null && typeof candidate === 'object' && candidate.tagName === 'A') {
                anchor = candidate
                break
              }
            }
            if (anchor === null || typeof anchor.getAttribute !== 'function') return
            const raw = anchor.getAttribute('href')
            if (raw === null) return
            if (typeof anchor.closest === 'function' && anchor.closest('[data-dsh-audio-viewer], .dsh-audio-viewer') !== null) return
            if (typeof anchor.closest !== 'function' || anchor.closest('[data-chat-flow-kind]') === null) return
            const source = sourceFromUrl(raw)
            if (source === null) return
            const sessionId = ctx.sidebarRight.mounted.getSnapshot()
            if (sessionId === undefined) return
            event.preventDefault()
            event.stopPropagation()
            if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
            onOpenPreview(sessionId, source)
          }
          ctx.effect(() => {
            document.addEventListener('click', onLinkClick, true)
            return () => { document.removeEventListener('click', onLinkClick, true) }
          }, 'dsh-audio-viewer: audio link capture')
        }

        /*
         * Registered last so LIFO effect disposal runs it first: while our type
         * and renderers are still registered, close only occurrences whose kind
         * is exactly this plugin's tab kind in every adopted Session. Unrelated
         * tabs are untouched. As with every right-Sidebar provider, layouts of
         * Sessions not adopted in this window are not reachable through the
         * current controller's closeIn and are not rewritten here.
         */
        ctx.effect(() => () => {
          try {
            const owned = ctx.sidebarRight.openTabs.getSnapshot().filter(tab => tab.kind === TAB_KIND)
            for (const tab of owned) ctx.sidebarRight.closeIn(tab.sessionId, tab.tabId)
          } catch (error) {
            console.error('[dsh-audio-viewer] preview tabs could not be closed during unload', error)
          }
        }, 'dsh-audio-viewer: close owned preview tabs')
      },
    }
  },
})
