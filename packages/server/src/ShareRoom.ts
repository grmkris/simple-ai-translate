import * as Cloudflare from '@alchemy.run/cloudflare'
import type { ShareRole, ShareRoomState } from '@simple-ai-translate/protocol'
import { Clock, Effect } from 'effect'

const ROOM_TTL_MS = 5 * 60 * 1_000
const MAX_ICE_CANDIDATES = 64

export interface ShareRoomShape {
  readonly createOffer: (offer: string, ice: ReadonlyArray<string>) => Effect.Effect<ShareRoomState>
  readonly setAnswer: (answer: string, ice: ReadonlyArray<string>) => Effect.Effect<ShareRoomState | null>
  readonly addIce: (role: ShareRole, candidates: ReadonlyArray<string>) => Effect.Effect<ShareRoomState | null>
  readonly getState: () => Effect.Effect<ShareRoomState | null>
}

export class ShareRoom extends Cloudflare.DurableObject<ShareRoom, ShareRoomShape>()('ShareRoom') {}

const mergeIce = (existing: ReadonlyArray<string>, incoming: ReadonlyArray<string>): ReadonlyArray<string> => {
  const seen = new Set(existing)
  const merged = [...existing]
  for (const item of incoming) {
    if (merged.length >= MAX_ICE_CANDIDATES) break
    if (!seen.has(item)) {
      seen.add(item)
      merged.push(item)
    }
  }
  return merged
}

export default ShareRoom.make(
  Effect.succeed(
    Effect.sync(() => {
      let room: ShareRoomState | null = null

      const readActive = Effect.gen(function* () {
        if (room === null) return null
        const now = yield* Clock.currentTimeMillis
        if (now > room.expiresAt) {
          room = null
          return null
        }
        return room
      })

      return {
        createOffer: (offer, ice) =>
          Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis
            room = {
              offer,
              answer: null,
              hostIce: mergeIce([], ice),
              peerIce: [],
              expiresAt: now + ROOM_TTL_MS,
            }
            return room
          }),
        setAnswer: (answer, ice) =>
          Effect.gen(function* () {
            const active = yield* readActive
            if (active === null) return null
            room = {
              ...active,
              answer,
              peerIce: mergeIce(active.peerIce, ice),
            }
            return room
          }),
        addIce: (role, candidates) =>
          Effect.gen(function* () {
            const active = yield* readActive
            if (active === null) return null
            room =
              role === 'host'
                ? { ...active, hostIce: mergeIce(active.hostIce, candidates) }
                : { ...active, peerIce: mergeIce(active.peerIce, candidates) }
            return room
          }),
        getState: () => readActive,
      }
    }),
  ),
)
