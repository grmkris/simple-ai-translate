import { SHARE_CODE_REGEX } from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Option, Schema, Stream } from 'effect'
import { makeListenerStream } from '../workers/webgpu.ts'
import { collectOutgoingItems, type ReceivedFileRecord, type SharePackId } from './ModelPacker.ts'
import {
  applyRemoteIce,
  attachReceiverChannel,
  decodeCreateResp,
  decodeSdp,
  fetchRoomState,
  makePeerConnection,
  parseJsonSafe,
  postSignal,
  renderQrDataUrl,
  runHostTransfer,
  type ActiveTransfer,
  type TransferEmitter,
} from './WebRtcTransport.ts'

export const NearbyPhase = Schema.Literals([
  'idle',
  'creating',
  'waiting',
  'connecting',
  'transferring',
  'done',
  'error',
])
export type NearbyPhase = typeof NearbyPhase.Type

export const NearbyRole = Schema.Literals(['send', 'receive'])
export type NearbyRole = typeof NearbyRole.Type

export const QueuedShareFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  size: Schema.Number,
})
export type QueuedShareFile = typeof QueuedShareFile.Type

export const ReceivedShareFile = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  mimeType: Schema.String,
  size: Schema.Number,
  objectUrl: Schema.String,
  isImage: Schema.Boolean,
})
export type ReceivedShareFile = typeof ReceivedShareFile.Type

export const NearbySnapshot = Schema.Struct({
  phase: NearbyPhase,
  role: NearbyRole,
  code: Schema.String,
  shareUrl: Schema.String,
  qrDataUrl: Schema.String,
  percent: Schema.Number,
  transferredBytes: Schema.Number,
  totalBytes: Schema.Number,
  speedMbps: Schema.Number,
  currentName: Schema.String,
  itemCount: Schema.Number,
  installedModels: Schema.Boolean,
  receivedFiles: Schema.Array(ReceivedShareFile),
  error: Schema.NullOr(Schema.String),
})
export type NearbySnapshot = typeof NearbySnapshot.Type

export const INITIAL_NEARBY_SNAPSHOT: NearbySnapshot = {
  phase: 'idle',
  role: 'send',
  code: '',
  shareUrl: '',
  qrDataUrl: '',
  percent: 0,
  transferredBytes: 0,
  totalBytes: 0,
  speedMbps: 0,
  currentName: '',
  itemCount: 0,
  installedModels: false,
  receivedFiles: [],
  error: null,
}

export class NearbyShareFailure extends Schema.TaggedError<NearbyShareFailure>()('NearbyShareFailure', {
  reason: Schema.String,
}) {}

export interface NearbyShareService {
  readonly readInitialShareCode: () => Effect.Effect<string | null>
  readonly stateStream: () => Stream.Stream<NearbySnapshot>
  readonly addSendFiles: (files: ReadonlyArray<File>) => Effect.Effect<ReadonlyArray<QueuedShareFile>>
  readonly removeSendFile: (id: string) => Effect.Effect<ReadonlyArray<QueuedShareFile>>
  readonly startSend: (packs: ReadonlyArray<SharePackId>) => Effect.Effect<void, NearbyShareFailure>
  readonly startReceive: (code: string) => Effect.Effect<void, NearbyShareFailure>
  readonly cancel: () => Effect.Effect<void>
  readonly getReceivedFile: (id: string) => Effect.Effect<File | undefined>
}

const POLL_INTERVAL_MS = 1_200

const beginHostSession = async (
  packs: ReadonlyArray<SharePackId>,
  files: ReadonlyArray<File>,
  emitter: TransferEmitter,
  setActive: (next: ActiveTransfer) => void,
): Promise<void> => {
  emitter.emit({ ...INITIAL_NEARBY_SNAPSHOT, phase: 'creating', role: 'send' })
  const items = await collectOutgoingItems(packs, files)
  if (items.length === 0) throw new Error('Select at least one downloaded model or file to share.')
  const totalBytes = items.reduce((sum, item) => sum + item.size, 0)
  let roomCode = ''
  const { pc, gatheredIce } = makePeerConnection(() => roomCode, 'host')
  const channel = pc.createDataChannel('nearby-share', { ordered: true })
  const offer = await pc.createOffer()
  await pc.setLocalDescription(offer)
  const createRes = await postSignal('/api/share/rooms', { offer: JSON.stringify(offer), ice: gatheredIce })
  if (!createRes.ok) throw new Error('Could not open sharing room.')
  const parsedCode = decodeCreateResp(await createRes.json())
  if (Option.isNone(parsedCode)) throw new Error('Invalid room response.')
  roomCode = parsedCode.value.code
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://t.kris.gg'
  const shareUrl = `${origin}/?share=${roomCode}`
  const qrDataUrl = await renderQrDataUrl(shareUrl)
  const appliedIce = new Set<string>()
  let answerApplied = false

  const poll = async () => {
    const state = await fetchRoomState(roomCode)
    if (state === null) return
    if (!answerApplied && state.answer !== null) {
      const ans = decodeSdp(parseJsonSafe(state.answer))
      if (Option.isSome(ans)) {
        answerApplied = true
        emitter.emit({ phase: 'connecting' })
        await pc.setRemoteDescription(ans.value)
      }
    }
    if (answerApplied) await applyRemoteIce(pc, state.peerIce, appliedIce)
  }

  const transfer: ActiveTransfer = {
    pc,
    cancelled: false,
    pollTimer: setInterval(() => {
      if (!transfer.cancelled) poll().catch(() => undefined)
    }, POLL_INTERVAL_MS),
  }
  setActive(transfer)
  channel.addEventListener('open', () => {
    if (transfer.pollTimer !== undefined) clearInterval(transfer.pollTimer)
    runHostTransfer(channel, items, totalBytes, transfer, emitter).catch((err: unknown) => {
      emitter.emit({ phase: 'error', error: err instanceof Error ? err.message : 'Send failed.' })
    })
  })
  emitter.emit({ phase: 'waiting', code: roomCode, shareUrl, qrDataUrl, totalBytes, itemCount: items.length })
}

const beginPeerSession = async (
  rawCode: string,
  emitter: TransferEmitter,
  setActive: (next: ActiveTransfer) => void,
): Promise<void> => {
  const code = rawCode.trim().toUpperCase()
  if (!SHARE_CODE_REGEX.test(code)) throw new Error('Enter a valid 6-character share code.')
  emitter.emit({ ...INITIAL_NEARBY_SNAPSHOT, phase: 'connecting', role: 'receive', code })
  const room = await fetchRoomState(code)
  if (room === null) throw new Error('Share code not found or expired.')
  const offer = decodeSdp(parseJsonSafe(room.offer))
  if (Option.isNone(offer)) throw new Error('Invalid offer SDP.')
  const { pc, gatheredIce } = makePeerConnection(() => code, 'peer')
  const appliedIce = new Set<string>()
  const transfer: ActiveTransfer = {
    pc,
    cancelled: false,
    pollTimer: setInterval(() => {
      if (transfer.cancelled) return
      fetchRoomState(code)
        .then((state) => (state !== null ? applyRemoteIce(pc, state.hostIce, appliedIce) : undefined))
        .catch(() => undefined)
    }, POLL_INTERVAL_MS),
  }
  setActive(transfer)
  pc.addEventListener('datachannel', (event) => {
    if (transfer.pollTimer !== undefined) clearInterval(transfer.pollTimer)
    attachReceiverChannel(event.channel, transfer, emitter)
  })
  await pc.setRemoteDescription(offer.value)
  await applyRemoteIce(pc, room.hostIce, appliedIce)
  const answer = await pc.createAnswer()
  await pc.setLocalDescription(answer)
  const ansRes = await postSignal(`/api/share/rooms/${code}/answer`, {
    answer: JSON.stringify(answer),
    ice: gatheredIce,
  })
  if (!ansRes.ok) throw new Error('Could not join sharing room.')
}

const readUrlShareCode = (): string | null => {
  if (typeof window === 'undefined') return null
  const url = new URL(window.location.href)
  const raw = url.searchParams.get('share')?.trim().toUpperCase() ?? ''
  if (!SHARE_CODE_REGEX.test(raw)) return null
  url.searchParams.delete('share')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  return raw
}

const makeBrowserNearbyShare = (): NearbyShareService => {
  let snapshot: NearbySnapshot = INITIAL_NEARBY_SNAPSHOT
  let active: ActiveTransfer | undefined
  let fileSeq = 0
  const queuedSendFiles = new Map<string, File>()
  const receivedFilesMap = new Map<string, ReceivedFileRecord>()
  const listeners = new Set<(next: NearbySnapshot) => void>()

  const emit = (patch: Partial<NearbySnapshot>) => {
    snapshot = { ...snapshot, ...patch }
    for (const listener of listeners) listener(snapshot)
  }

  const stopActive = () => {
    if (active === undefined) return
    active.cancelled = true
    if (active.pollTimer !== undefined) clearInterval(active.pollTimer)
    active.pc.close()
    active = undefined
  }

  const emitter: TransferEmitter = { emit, stopActive, receivedFilesMap }
  const listQueued = (): ReadonlyArray<QueuedShareFile> =>
    [...queuedSendFiles.entries()].map(([id, file]) => ({ id, name: file.name, size: file.size }))

  return {
    readInitialShareCode: () => Effect.sync(readUrlShareCode),
    stateStream: () => makeListenerStream(listeners),
    addSendFiles: (files) =>
      Effect.sync(() => {
        for (const file of files) {
          fileSeq += 1
          queuedSendFiles.set(`qf-${String(fileSeq)}`, file)
        }
        return listQueued()
      }),
    removeSendFile: (id) =>
      Effect.sync(() => {
        queuedSendFiles.delete(id)
        return listQueued()
      }),
    getReceivedFile: (id) => Effect.sync(() => receivedFilesMap.get(id)?.file),
    cancel: () =>
      Effect.sync(() => {
        stopActive()
        emit({ ...INITIAL_NEARBY_SNAPSHOT, receivedFiles: snapshot.receivedFiles })
      }),
    startSend: (packs) =>
      Effect.tryPromise({
        try: () => {
          stopActive()
          return beginHostSession(packs, [...queuedSendFiles.values()], emitter, (next) => {
            active = next
          })
        },
        catch: (error) => {
          const reason = error instanceof Error ? error.message : 'Could not start Nearby Share.'
          emit({ phase: 'error', error: reason })
          return new NearbyShareFailure({ reason })
        },
      }),
    startReceive: (code) =>
      Effect.tryPromise({
        try: () => {
          stopActive()
          return beginPeerSession(code, emitter, (next) => {
            active = next
          })
        },
        catch: (error) => {
          const reason = error instanceof Error ? error.message : 'Could not join share room.'
          emit({ phase: 'error', error: reason })
          return new NearbyShareFailure({ reason })
        },
      }),
  }
}

export class NearbyShare extends Context.Service<NearbyShare, NearbyShareService>()(
  '@simple-ai-translate/web/NearbyShare',
) {
  static readonly layerBrowser = Layer.sync(NearbyShare, makeBrowserNearbyShare)

  static readonly layerTest = (initialCode: string | null = null) =>
    Layer.succeed(
      NearbyShare,
      NearbyShare.of({
        readInitialShareCode: () => Effect.succeed(initialCode),
        stateStream: () => Stream.empty,
        addSendFiles: (files) =>
          Effect.succeed(files.map((f, idx) => ({ id: `qf-${String(idx)}`, name: f.name, size: f.size }))),
        removeSendFile: () => Effect.succeed([]),
        startSend: () => Effect.void,
        startReceive: () => Effect.void,
        cancel: () => Effect.void,
        getReceivedFile: () => Effect.succeed(undefined),
      }),
    )
}
