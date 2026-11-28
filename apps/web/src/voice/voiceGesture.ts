import { Effect, Queue, Stream } from 'effect'

export interface PointerPoint {
  readonly x: number
  readonly y: number
}

export type VoiceGestureMode = 'send' | 'draft' | 'edit' | 'cancel'

export type DesktopShortcut =
  | { readonly _tag: 'OpenLanguagePicker' }
  | { readonly _tag: 'OpenSettings' }
  | { readonly _tag: 'SwapLanguages' }
  | { readonly _tag: 'ToggleKeyboard' }
  | { readonly _tag: 'ToggleVoice' }
  | { readonly _tag: 'CancelVoice' }
  | { readonly _tag: 'FinishVoice' }

const GESTURE_THRESHOLD_PX = 50
const QUICK_TAP_MS = 280

export const defaultVoiceReleaseMode = (voiceAutoSend: boolean): 'send' | 'edit' => (voiceAutoSend ? 'send' : 'edit')

export const isQuickMouseTap = (
  pointerType: string,
  origin: PointerPoint | null,
  releasePoint: PointerPoint | undefined,
  pressAt: number,
  releaseAt: number | undefined,
): boolean => {
  if (pointerType !== 'mouse' || releaseAt === undefined) return false
  const elapsed = releaseAt - pressAt
  if (elapsed >= QUICK_TAP_MS) return false
  if (origin === null || releasePoint === undefined) return true
  const dist = Math.hypot(releasePoint.x - origin.x, releasePoint.y - origin.y)
  return dist < 16
}

export const resolveVoiceReleaseMode = (
  origin: PointerPoint | null,
  current: PointerPoint,
  voiceAutoSend: boolean,
): VoiceGestureMode => {
  const baseMode = defaultVoiceReleaseMode(voiceAutoSend)
  if (origin === null) return baseMode
  const dx = current.x - origin.x
  const dy = current.y - origin.y
  if (dx < -GESTURE_THRESHOLD_PX) return 'cancel'
  if (dy < -GESTURE_THRESHOLD_PX) return 'draft'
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

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

const metaShortcut = (key: string): DesktopShortcut | undefined => {
  if (key === 'k') return { _tag: 'OpenLanguagePicker' }
  if (key === ',') return { _tag: 'OpenSettings' }
  return undefined
}

const shortcutFromEvent = (event: KeyboardEvent, voiceRecording: boolean): DesktopShortcut | undefined => {
  if (event.repeat || event.altKey) return undefined
  const key = event.key.toLowerCase()
  if (event.metaKey || event.ctrlKey) return metaShortcut(key)
  if (isEditableTarget(event.target)) return undefined
  if (voiceRecording && event.key === 'Escape') return { _tag: 'CancelVoice' }
  if (voiceRecording && event.key === 'Enter') return { _tag: 'FinishVoice' }
  if (key === 'm') return { _tag: 'ToggleVoice' }
  if (key === 'k') return { _tag: 'ToggleKeyboard' }
  if (key === 's') return { _tag: 'SwapLanguages' }
  return undefined
}

export const windowShortcutStream = (voiceRecording: boolean): Stream.Stream<DesktopShortcut> =>
  typeof window === 'undefined'
    ? Stream.empty
    : Stream.callback<DesktopShortcut>((queue) => {
        const listener = (event: KeyboardEvent) => {
          const shortcut = shortcutFromEvent(event, voiceRecording)
          if (shortcut === undefined) return
          event.preventDefault()
          Queue.offerUnsafe(queue, shortcut)
        }
        return Effect.acquireRelease(
          Effect.sync(() => {
            window.addEventListener('keydown', listener)
            return listener
          }),
          (registered) =>
            Effect.sync(() => {
              window.removeEventListener('keydown', registered)
            }),
        )
      })
