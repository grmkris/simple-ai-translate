import { ShareCreateResponse, ShareRoomState, type ShareRole } from '@simple-ai-translate/protocol'
import { Match, Option, Schema } from 'effect'
import {
  installIncomingItem,
  type IncomingItemMeta,
  type OutgoingShareItem,
  type ReceivedFileRecord,
} from './ModelPacker.ts'

export interface ActiveTransfer {
  readonly pc: RTCPeerConnection
  readonly pollTimer: ReturnType<typeof setInterval> | undefined
  cancelled: boolean
}

interface ReceivedFileSummary {
  readonly id: string
  readonly name: string
  readonly mimeType: string
  readonly size: number
  readonly objectUrl: string
  readonly isImage: boolean
}

export interface TransferProgressPatch {
  readonly phase?: 'idle' | 'creating' | 'waiting' | 'connecting' | 'transferring' | 'done' | 'error'
  readonly role?: 'send' | 'receive'
  readonly code?: string
  readonly shareUrl?: string
  readonly qrDataUrl?: string
  readonly percent?: number
  readonly transferredBytes?: number
  readonly totalBytes?: number
  readonly speedMbps?: number
  readonly currentName?: string
  readonly itemCount?: number
  readonly installedModels?: boolean
  readonly receivedFiles?: ReadonlyArray<ReceivedFileSummary>
  readonly error?: string | null
}

export interface TransferEmitter {
  readonly emit: (patch: TransferProgressPatch) => void
  readonly stopActive: () => void
  readonly receivedFilesMap: Map<string, ReceivedFileRecord>
}

const CHUNK_SIZE = 64 * 1024
const HIGH_WATER_MARK = 1024 * 1024
const LOW_WATER_MARK = 256 * 1024

const SdpDescription = Schema.Struct({
  type: Schema.Literals(['offer', 'answer', 'pranswer', 'rollback']),
  sdp: Schema.optionalKey(Schema.String),
})
export const decodeSdp = Schema.decodeUnknownOption(SdpDescription)
export const decodeCreateResp = Schema.decodeUnknownOption(ShareCreateResponse)
export const decodeRoomState = Schema.decodeUnknownOption(ShareRoomState)

const WireControl = Schema.Union([
  Schema.TaggedStruct('Manifest', { itemCount: Schema.Number, totalBytes: Schema.Number }),
  Schema.TaggedStruct('ItemStart', {
    id: Schema.String,
    kind: Schema.Literals(['cache', 'piper', 'file']),
    name: Schema.String,
    cacheName: Schema.optionalKey(Schema.String),
    url: Schema.optionalKey(Schema.String),
    mimeType: Schema.String,
    size: Schema.Number,
  }),
  Schema.TaggedStruct('ItemEnd', { id: Schema.String }),
  Schema.TaggedStruct('Done', {}),
])
const decodeWireControl = Schema.decodeUnknownOption(WireControl)

export const parseJsonSafe = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export const postSignal = (path: string, body: unknown): Promise<Response> =>
  fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

export const fetchRoomState = async (code: string): Promise<ShareRoomState | null> => {
  try {
    const res = await fetch(`/api/share/rooms/${code}`)
    if (!res.ok) return null
    const parsed = decodeRoomState(await res.json())
    return Option.isSome(parsed) ? parsed.value : null
  } catch {
    return null
  }
}

export const renderQrDataUrl = async (url: string): Promise<string> => {
  const { renderSVG } = await import('uqr')
  const svg = renderSVG(url, { border: 2, ecc: 'M' })
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const waitForBufferLow = (channel: RTCDataChannel): Promise<void> =>
  new Promise((resolve) => {
    if (channel.bufferedAmount <= LOW_WATER_MARK || channel.readyState !== 'open') {
      resolve()
      return
    }
    const onLow = () => {
      channel.removeEventListener('bufferedamountlow', onLow)
      resolve()
    }
    channel.addEventListener('bufferedamountlow', onLow)
  })

const streamItemChunks = async (
  channel: RTCDataChannel,
  item: OutgoingShareItem,
  onBytes: (delta: number) => void,
  isCancelled: () => boolean,
): Promise<void> => {
  channel.send(
    JSON.stringify({
      _tag: 'ItemStart',
      id: item.id,
      kind: item.kind,
      name: item.name,
      ...(item.cacheName !== undefined ? { cacheName: item.cacheName } : {}),
      ...(item.url !== undefined ? { url: item.url } : {}),
      mimeType: item.mimeType,
      size: item.size,
    }),
  )
  const blob = await item.read()
  let offset = 0
  while (offset < blob.size) {
    if (isCancelled() || channel.readyState !== 'open') return
    if (channel.bufferedAmount > HIGH_WATER_MARK) await waitForBufferLow(channel)
    const slice = await blob.slice(offset, offset + CHUNK_SIZE).arrayBuffer()
    channel.send(slice)
    offset += slice.byteLength
    onBytes(slice.byteLength)
  }
  channel.send(JSON.stringify({ _tag: 'ItemEnd', id: item.id }))
}

export const makePeerConnection = (codeRef: () => string, role: ShareRole) => {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] })
  const gatheredIce: Array<string> = []
  pc.addEventListener('icecandidate', (event) => {
    if (event.candidate === null) return
    const serialized = JSON.stringify(event.candidate.toJSON())
    gatheredIce.push(serialized)
    const code = codeRef()
    if (code.length === 6) {
      postSignal(`/api/share/rooms/${code}/ice`, { role, candidates: [serialized] }).catch(() => undefined)
    }
  })
  return { pc, gatheredIce }
}

export const applyRemoteIce = async (
  pc: RTCPeerConnection,
  candidates: ReadonlyArray<string>,
  applied: Set<string>,
): Promise<void> => {
  for (const raw of candidates) {
    if (applied.has(raw)) continue
    applied.add(raw)
    const parsed = parseJsonSafe(raw)
    if (typeof parsed === 'object' && parsed !== null) {
      await pc.addIceCandidate(parsed).catch(() => undefined)
    }
  }
}

export const runHostTransfer = async (
  channel: RTCDataChannel,
  items: ReadonlyArray<OutgoingShareItem>,
  totalBytes: number,
  transfer: ActiveTransfer,
  emitter: TransferEmitter,
): Promise<void> => {
  channel.binaryType = 'arraybuffer'
  channel.bufferedAmountLowThreshold = LOW_WATER_MARK
  const startedAt = Date.now()
  let sent = 0
  emitter.emit({ phase: 'transferring', totalBytes, transferredBytes: 0, percent: 0, itemCount: items.length })
  channel.send(JSON.stringify({ _tag: 'Manifest', itemCount: items.length, totalBytes }))
  for (const item of items) {
    if (transfer.cancelled) return
    emitter.emit({ currentName: item.name })
    await streamItemChunks(
      channel,
      item,
      (delta) => {
        sent += delta
        const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000)
        const speedMbps = Number((sent / 1_048_576 / elapsedSec).toFixed(1))
        const percent = totalBytes > 0 ? Math.min(99, Math.round((sent / totalBytes) * 100)) : 99
        emitter.emit({ transferredBytes: sent, percent, speedMbps })
      },
      () => transfer.cancelled,
    )
  }
  if (!transfer.cancelled && channel.readyState === 'open') {
    channel.send(JSON.stringify({ _tag: 'Done' }))
    emitter.emit({ phase: 'done', percent: 100, currentName: '' })
  }
}

const toFileSummary = (record: ReceivedFileRecord): ReceivedFileSummary => ({
  id: record.id,
  name: record.name,
  mimeType: record.mimeType,
  size: record.size,
  objectUrl: record.objectUrl,
  isImage: record.isImage,
})

export const attachReceiverChannel = (
  channel: RTCDataChannel,
  transfer: ActiveTransfer,
  emitter: TransferEmitter,
): void => {
  channel.binaryType = 'arraybuffer'
  let currentMeta: IncomingItemMeta | null = null
  let chunks: ArrayBuffer[] = []
  let receivedBytes = 0
  let totalBytes = 0
  let installedModels = false
  const receivedList: ReceivedFileSummary[] = []
  const startedAt = Date.now()

  const handleControl = async (raw: string) => {
    const parsed = decodeWireControl(parseJsonSafe(raw))
    if (Option.isNone(parsed)) return
    await Match.value(parsed.value).pipe(
      Match.tag('Manifest', async ({ itemCount, totalBytes: total }) => {
        totalBytes = total
        emitter.emit({ phase: 'transferring', itemCount, totalBytes: total, transferredBytes: 0, percent: 0 })
      }),
      Match.tag('ItemStart', async (meta) => {
        currentMeta = meta
        chunks = []
        emitter.emit({ currentName: meta.name })
      }),
      Match.tag('ItemEnd', async () => {
        if (currentMeta === null) return
        const outcome = await installIncomingItem(currentMeta, chunks)
        if (outcome.installedModel) installedModels = true
        if (outcome.file !== undefined) {
          emitter.receivedFilesMap.set(outcome.file.id, outcome.file)
          receivedList.push(toFileSummary(outcome.file))
        }
        currentMeta = null
        chunks = []
        emitter.emit({ installedModels, receivedFiles: [...receivedList] })
      }),
      Match.tag('Done', async () => {
        emitter.emit({
          phase: 'done',
          percent: 100,
          currentName: '',
          installedModels,
          receivedFiles: [...receivedList],
        })
        emitter.stopActive()
      }),
      Match.exhaustive,
    )
  }

  channel.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (transfer.cancelled) return
    if (typeof event.data === 'string') {
      handleControl(event.data).catch((err: unknown) => {
        emitter.emit({ phase: 'error', error: err instanceof Error ? err.message : 'Transfer decode failed.' })
      })
      return
    }
    if (event.data instanceof ArrayBuffer) {
      chunks.push(event.data)
      receivedBytes += event.data.byteLength
      const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000)
      const speedMbps = Number((receivedBytes / 1_048_576 / elapsedSec).toFixed(1))
      const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 50
      emitter.emit({ transferredBytes: receivedBytes, percent, speedMbps })
    }
  })
}
