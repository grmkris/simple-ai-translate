import { Subscription } from '@effect/ui'
import { HtmlSubscription } from '@effect/ui/html'
import type { ChatStreamEvent } from '@simple-ai-translate/protocol'
import { Effect, Match, Stream } from 'effect'
import { AppMessage } from './AppModel.ts'
import type { AppModel } from './AppModel.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { isLocalLlmId } from './chat/LocalLlmCatalog.ts'
import { NearbyShare } from './share/WebRtcShare.ts'
import { SpeechInput } from './voice/SpeechInput.ts'
import {
  type DesktopShortcut,
  windowPasteFilesStream,
  windowPointerMoveStream,
  windowShortcutStream,
} from './voice/voiceGesture.ts'

const mapStreamEvent = (assistantId: string) =>
  Match.type<ChatStreamEvent>().pipe(
    Match.tag('Delta', ({ text }) => AppMessage.ReceivedStreamDelta({ assistantId, text })),
    Match.tag('Done', ({ model, source, speakText, pronunciation, speakLanguage }) =>
      AppMessage.CompletedStream({ assistantId, model, source, speakText, pronunciation, speakLanguage }),
    ),
    Match.tag('Error', ({ message }) => AppMessage.FailedStream({ assistantId, message })),
    Match.exhaustive,
  )

const mapDesktopShortcut = Match.type<DesktopShortcut>().pipe(
  Match.tag('OpenLanguagePicker', () => AppMessage.OpenedLanguagePicker({ slot: 'mics' })),
  Match.tag('OpenSettings', () => AppMessage.OpenedSettingsSheet({ tab: 'general' })),
  Match.tag('SwapLanguages', () => AppMessage.ClickedSwapLanguages()),
  Match.tag('ToggleKeyboard', () => AppMessage.ToggledKeyboard({ open: true })),
  Match.tag('ToggleVoice', () => AppMessage.ToggledHandsFreeVoice()),
  Match.tag('CancelVoice', () => AppMessage.CancelledHoldVoice()),
  Match.tag('FinishVoice', () => AppMessage.ToggledHandsFreeVoice()),
  Match.exhaustive,
)

const isTransportPackBusy = (busyModelId: string | null): boolean => {
  if (busyModelId === null) return false
  if (busyModelId === 'pack:fast-translate') return true
  return busyModelId.startsWith('pack:') && isLocalLlmId(busyModelId.slice('pack:'.length))
}

const downloadProgressSub = (busyModelId: string | null) => {
  if (isTransportPackBusy(busyModelId) && busyModelId !== null) {
    return Subscription.make(
      `download-progress-${busyModelId}`,
      Stream.unwrap(
        Effect.gen(function* () {
          const transport = yield* ChatTransport
          return transport
            .downloadProgressStream()
            .pipe(Stream.map((percent) => AppMessage.ReceivedDownloadProgress({ percent })))
        }),
      ),
    )
  }
  if (busyModelId === 'pack:whisper') {
    return Subscription.make(
      'download-progress-whisper',
      Stream.unwrap(
        Effect.gen(function* () {
          const voice = yield* SpeechInput
          return voice
            .downloadProgressStream()
            .pipe(Stream.map((percent) => AppMessage.ReceivedDownloadProgress({ percent })))
        }),
      ),
    )
  }
  return false as const
}

export const appSubscriptions = ({ model }: { readonly model: AppModel }) => {
  const active = model.activeStream
  const isHoldGesture = model.voicePhase === 'recording' && !model.voiceHandsFree
  const anySheetOpen = model.settingsTab !== null || model.languagePickerSlot !== null || model.showCard !== null
  return [
    active !== null &&
      Subscription.make(
        active.streamId,
        Stream.unwrap(
          Effect.gen(function* () {
            const transport = yield* ChatTransport
            return transport.stream(active.request, model.selectedLocalLlm).pipe(
              Stream.map(mapStreamEvent(active.assistantId)),
              Stream.catch((error) =>
                Stream.succeed(AppMessage.FailedStream({ assistantId: active.assistantId, message: error.reason })),
              ),
            )
          }),
        ),
      ),
    model.voicePhase === 'recording' &&
      Subscription.make(
        'voice-live-transcript',
        Stream.unwrap(
          Effect.gen(function* () {
            const voice = yield* SpeechInput
            return voice.interimStream().pipe(Stream.map((text) => AppMessage.ReceivedLiveTranscript({ text })))
          }),
        ),
      ),
    isHoldGesture &&
      Subscription.make(
        'voice-pointer-gesture',
        windowPointerMoveStream().pipe(Stream.map(({ x, y }) => AppMessage.MovedHoldVoice({ x, y }))),
      ),
    isHoldGesture &&
      HtmlSubscription.onDocument('pointerup', ({ x, y }) => AppMessage.ReleasedHoldVoice({ x, y, at: Date.now() })),
    isHoldGesture && HtmlSubscription.onDocument('pointercancel', () => AppMessage.CancelledHoldVoice()),
    Subscription.make(
      'window-paste-files',
      windowPasteFilesStream().pipe(Stream.map((files) => AppMessage.PickedFiles({ files }))),
    ),
    downloadProgressSub(model.busyModelId),
    (model.settingsTab === 'nearby' || model.nearby.phase !== 'idle') &&
      Subscription.make(
        'nearby-share-updates',
        Stream.unwrap(
          Effect.gen(function* () {
            const nearby = yield* NearbyShare
            return nearby.stateStream().pipe(Stream.map((snapshot) => AppMessage.ReceivedNearbyUpdate({ snapshot })))
          }),
        ),
      ),
    anySheetOpen &&
      HtmlSubscription.onDocument('keydown', ({ key }) => {
        if (key !== 'Escape') return undefined
        if (model.settingsTab !== null) return AppMessage.ClosedSettingsSheet()
        if (model.languagePickerSlot !== null) return AppMessage.ClosedLanguagePicker()
        return AppMessage.ClosedShowCard()
      }),
    !anySheetOpen &&
      Subscription.make(
        `desktop-shortcuts-${model.voicePhase === 'recording' ? 'rec' : 'idle'}`,
        windowShortcutStream(model.voicePhase === 'recording').pipe(Stream.map(mapDesktopShortcut)),
      ),
  ]
}
