import { Effect, Queue, Stream } from 'effect'

export interface PointerPoint {
  readonly x: number
  readonly y: number
}

export type VoiceGestureMode = 'send' | 'edit' | 'cancel'

const GESTURE_THRESHOLD_PX = 55

export const defaultVoiceReleaseMode = (voiceAutoSend: boolean): 'send' | 'edit' => (voiceAutoSend ? 'send' : 'edit')

export const resolveVoiceReleaseMode = (
  origin: PointerPoint | null,
  current: PointerPoint,
  voiceAutoSend: boolean,
): VoiceGestureMode => {
  const baseMode = defaultVoiceReleaseMode(voiceAutoSend)
  if (origin === null) return baseMode
  const dx = current.x - origin.x
  const dy = current.y - origin.y
  if (dy < -GESTURE_THRESHOLD_PX) return 'cancel'
  if (dx < -GESTURE_THRESHOLD_PX) return voiceAutoSend ? 'edit' : 'send'
  return baseMode
}

export const windowPointerMoveStream = (): Stream.Stream<PointerPoint> =>
  typeof window === 'undefined'
    ? Stream.empty
    : Stream.callback<PointerPoint>((queue) => {
        const listener = (event: PointerEvent) => {
          Queue.offerUnsafe(queue, { x: event.clientX, y: event.clientY })
        }
        return Effect.acquireRelease(
          Effect.sync(() => {
            window.addEventListener('pointermove', listener, { passive: true })
            return listener
          }),
          (registered) =>
            Effect.sync(() => {
              window.removeEventListener('pointermove', registered)
            }),
        )
      })

export const windowPasteFilesStream = (): Stream.Stream<ReadonlyArray<File>> =>
  typeof window === 'undefined'
    ? Stream.empty
    : Stream.callback<ReadonlyArray<File>>((queue) => {
        const listener = (event: ClipboardEvent) => {
          const fileList = event.clipboardData?.files
          if (fileList === undefined || fileList.length === 0) return
          const files = Array.from(fileList)
          if (files.some((file) => file.type.startsWith('image/'))) event.preventDefault()
          Queue.offerUnsafe(queue, files)
        }
        return Effect.acquireRelease(
          Effect.sync(() => {
            window.addEventListener('paste', listener)
            return listener
          }),
          (registered) =>
            Effect.sync(() => {
              window.removeEventListener('paste', registered)
            }),
        )
      })
