import { Subscription } from '@effect/ui'
import { HtmlSubscription } from '@effect/ui/html'
import type { ChatStreamEvent } from '@simple-ai-translate/protocol'
import { Effect, Match, Stream } from 'effect'
import { AppMessage } from './AppModel.ts'
import type { AppModel } from './AppModel.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { SpeechInput } from './voice/SpeechInput.ts'
import { windowPasteFilesStream, windowPointerMoveStream } from './voice/voiceGesture.ts'

const mapStreamEvent = (assistantId: string) =>
  Match.type<ChatStreamEvent>().pipe(
    Match.tag('Delta', ({ text }) => AppMessage.ReceivedStreamDelta({ assistantId, text })),
    Match.tag('Done', ({ model, source, speakText, pronunciation, speakLanguage }) =>
      AppMessage.CompletedStream({ assistantId, model, source, speakText, pronunciation, speakLanguage }),
    ),
    Match.tag('Error', ({ message }) => AppMessage.FailedStream({ assistantId, message })),
    Match.exhaustive,
  )

export const appSubscriptions = ({ model }: { readonly model: AppModel }) => {
  const active = model.activeStream
  return [
    active !== null &&
      Subscription.make(
        active.streamId,
        Stream.unwrap(
          Effect.gen(function* () {
            const transport = yield* ChatTransport
            return transport.stream(active.request).pipe(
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
    model.voicePhase === 'recording' &&
      Subscription.make(
        'voice-pointer-gesture',
        windowPointerMoveStream().pipe(Stream.map(({ x, y }) => AppMessage.MovedHoldVoice({ x, y }))),
      ),
    model.voicePhase === 'recording' &&
      HtmlSubscription.onDocument('pointerup', ({ x, y }) => AppMessage.ReleasedHoldVoice({ x, y })),
    model.voicePhase === 'recording' &&
      HtmlSubscription.onDocument('pointercancel', () => AppMessage.CancelledHoldVoice()),
    Subscription.make(
      'window-paste-files',
      windowPasteFilesStream().pipe(Stream.map((files) => AppMessage.PickedFiles({ files }))),
    ),
    model.showCard !== null &&
      HtmlSubscription.onDocument('keydown', ({ key }) => (key === 'Escape' ? AppMessage.ClosedShowCard() : undefined)),
    model.languagePickerSlot !== null &&
      HtmlSubscription.onDocument('keydown', ({ key }) =>
        key === 'Escape' ? AppMessage.ClosedLanguagePicker() : undefined,
      ),
    model.settingsTab !== null &&
      model.languagePickerSlot === null &&
      HtmlSubscription.onDocument('keydown', ({ key }) =>
        key === 'Escape' ? AppMessage.ClosedSettingsSheet() : undefined,
      ),
  ]
}
