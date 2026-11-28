import { Schema } from 'effect'
import { isLocalLlmId, matchesLocalLlmCacheUrl } from '../chat/LocalLlmCatalog.ts'

export const SharePackId = Schema.Literals([
  'fast-translate',
  'whisper',
  'voices',
  'gemma-3-270m',
  'qwen3-0.6b',
  'gemma-3-1b',
  'gemma-4-e2b',
])
export type SharePackId = typeof SharePackId.Type

export interface OutgoingShareItem {
  readonly id: string
  readonly kind: 'cache' | 'piper' | 'file'
  readonly name: string
  readonly cacheName?: string
  readonly url?: string
  readonly mimeType: string
  readonly size: number
  readonly read: () => Promise<Blob>
}

export interface IncomingItemMeta {
  readonly id: string
  readonly kind: 'cache' | 'piper' | 'file'
  readonly name: string
  readonly cacheName?: string
  readonly url?: string
  readonly mimeType: string
  readonly size: number
}

export interface ReceivedFileRecord {
  readonly id: string
  readonly name: string
  readonly mimeType: string
  readonly size: number
  readonly objectUrl: string
  readonly isImage: boolean
  readonly file: File
}

const TRANSFORMERS_CACHE = 'transformers-cache'

const matchesPackUrl = (pack: SharePackId, url: string): boolean => {
  if (pack === 'fast-translate') return url.includes('opus-mt-')
  if (pack === 'whisper') return url.includes('whisper-base') || url.includes('whisper-small')
  if (pack === 'voices') return url.includes('Kokoro-82M')
  return isLocalLlmId(pack) && matchesLocalLlmCacheUrl(pack, url)
}

const shortUrlName = (url: string): string => {
  try {
    const parts = new URL(url).pathname.split('/').filter((segment) => segment.length > 0)
    return parts.at(-1) ?? 'model-file'
  } catch {
    return 'model-file'
  }
}

interface OpfsEntriesLike {
  readonly entries: () => AsyncIterable<readonly [string, FileSystemHandle]>
}

const hasEntries = (value: unknown): value is OpfsEntriesLike =>
  typeof value === 'object' && value !== null && 'entries' in value && typeof value.entries === 'function'

const isFileHandle = (handle: FileSystemHandle): handle is FileSystemFileHandle => handle.kind === 'file'

const collectCacheItems = async (packs: ReadonlyArray<SharePackId>): Promise<ReadonlyArray<OutgoingShareItem>> => {
  if (typeof caches === 'undefined' || packs.length === 0) return []
  const items: OutgoingShareItem[] = []
  try {
    const cache = await caches.open(TRANSFORMERS_CACHE)
    const keys = await cache.keys()
    let index = 0
    for (const req of keys) {
      if (!packs.some((pack) => matchesPackUrl(pack, req.url))) continue
      const resp = await cache.match(req)
      if (resp === undefined) continue
      const blob = await resp.blob()
      const mimeType = resp.headers.get('content-type') ?? (blob.type || 'application/octet-stream')
      index += 1
      items.push({
        id: `cache-${String(index)}`,
        kind: 'cache',
        name: shortUrlName(req.url),
        cacheName: TRANSFORMERS_CACHE,
        url: req.url,
        mimeType,
        size: blob.size,
        read: async () => blob,
      })
    }
  } catch {
    return items
  }
  return items
}

const collectPiperItems = async (): Promise<ReadonlyArray<OutgoingShareItem>> => {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return []
  }
  const items: OutgoingShareItem[] = []
  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('piper')
    if (!hasEntries(dir)) return []
    let index = 0
    for await (const [name, handle] of dir.entries()) {
      if (!isFileHandle(handle)) continue
      const file = await handle.getFile()
      index += 1
      items.push({
        id: `piper-${String(index)}`,
        kind: 'piper',
        name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        read: async () => file,
      })
    }
  } catch {
    return items
  }
  return items
}

export const collectOutgoingItems = async (
  packs: ReadonlyArray<SharePackId>,
  files: ReadonlyArray<File>,
): Promise<ReadonlyArray<OutgoingShareItem>> => {
  const cacheItems = await collectCacheItems(packs)
  const piperItems = packs.includes('voices') ? await collectPiperItems() : []
  const fileItems: OutgoingShareItem[] = files.map((file, idx) => ({
    id: `file-${String(idx + 1)}`,
    kind: 'file',
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    read: async () => file,
  }))
  return [...cacheItems, ...piperItems, ...fileItems]
}

export const installIncomingItem = async (
  meta: IncomingItemMeta,
  chunks: ReadonlyArray<ArrayBuffer>,
): Promise<{ readonly installedModel: boolean; readonly file?: ReceivedFileRecord }> => {
  const blob = new Blob([...chunks], { type: meta.mimeType })
  if (meta.kind === 'cache' && meta.url !== undefined) {
    if (typeof caches !== 'undefined') {
      const cache = await caches.open(meta.cacheName ?? TRANSFORMERS_CACHE)
      await cache.put(meta.url, new Response(blob, { headers: { 'content-type': meta.mimeType } }))
    }
    return { installedModel: true }
  }
  if (meta.kind === 'piper') {
    if (
      typeof navigator !== 'undefined' &&
      'storage' in navigator &&
      typeof navigator.storage.getDirectory === 'function'
    ) {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle('piper', { create: true })
      const handle = await dir.getFileHandle(meta.name, { create: true })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
    }
    return { installedModel: true }
  }
  const file = new File([blob], meta.name, { type: meta.mimeType })
  const objectUrl = URL.createObjectURL(file)
  return {
    installedModel: false,
    file: {
      id: meta.id,
      name: meta.name,
      mimeType: meta.mimeType,
      size: file.size,
      objectUrl,
      isImage: meta.mimeType.startsWith('image/'),
      file,
    },
  }
}
