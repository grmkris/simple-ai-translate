import { Command, Component } from '@effect/ui'
import { LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Layer, Schema } from 'effect'
import { OfflinePackKind, PersistedSession } from './AppModel.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { HistoryStore } from './storage/HistoryStore.ts'
import { SpeechSynthesizer, TtsFailure } from './tts/TtsService.ts'
import { SpeechInput, SpeechInputFailure, VoiceTranscription } from './voice/SpeechInput.ts'
import { getPartialDownloadBytes } from './workers/resumableFetch.ts'

export const ModelInventory = Schema.Struct({
  translatorCached: Schema.Boolean,
  whisperCached: Schema.Boolean,
  resumableTranslatorBytes: Schema.Number,
})

export class ModelPackFailure extends Schema.TaggedError<ModelPackFailure>()('ModelPackFailure', {
  reason: Schema.String,
}) {}

export class CheckVoiceSupport extends Command.Service<CheckVoiceSupport>()('CheckVoiceSupport', {
  args: {},
  success: Schema.Boolean,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return () => voice.isSupported()
    }),
  )
}

export class LoadModelInventory extends Command.Service<LoadModelInventory>()('LoadModelInventory', {
  args: {},
  success: ModelInventory,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      const transport = yield* ChatTransport
      return () =>
        Effect.gen(function* () {
          const base = yield* Effect.all({
            translatorCached: transport.checkTranslatorCached(),
            whisperCached: voice.checkWhisperCached(),
          })
          const resumableTranslatorBytes = base.translatorCached
            ? 0
            : yield* Effect.promise(() => getPartialDownloadBytes('opus-mt-'))
          return { ...base, resumableTranslatorBytes }
        })
    }),
  )
}

const mapPackError = <A, E extends { readonly reason: string }>(
  effect: Effect.Effect<A, E>,
): Effect.Effect<A, ModelPackFailure> =>
  effect.pipe(Effect.mapError((err) => new ModelPackFailure({ reason: err.reason })))

const offlinePackHandler = (action: 'download' | 'remove') =>
  Effect.gen(function* () {
    const transport = yield* ChatTransport
    const voice = yield* SpeechInput
    return ({ pack }: { readonly pack: OfflinePackKind }) => {
      if (pack === 'whisper') {
        const task = action === 'download' ? voice.downloadWhisper() : voice.removeWhisper()
        return mapPackError(task).pipe(Effect.as(pack))
      }
      const task = action === 'download' ? transport.downloadTranslator() : transport.removeTranslator()
      return mapPackError(task).pipe(Effect.as(pack))
    }
  })

export class DownloadOfflinePack extends Command.Service<DownloadOfflinePack>()('DownloadOfflinePack', {
  args: { pack: OfflinePackKind },
  success: OfflinePackKind,
  error: ModelPackFailure,
}) {
  static readonly layer = this.toLayer(offlinePackHandler('download'))
}

export class RemoveOfflinePack extends Command.Service<RemoveOfflinePack>()('RemoveOfflinePack', {
  args: { pack: OfflinePackKind },
  success: OfflinePackKind,
  error: ModelPackFailure,
}) {
  static readonly layer = this.toLayer(offlinePackHandler('remove'))
}

export class StartHoldVoice extends Command.Service<StartHoldVoice>()('StartHoldVoice', {
  args: { bcp47: Schema.String, whisperLanguage: Schema.String },
  success: Component.Noop,
  error: SpeechInputFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return ({ bcp47, whisperLanguage }) => voice.startHold({ bcp47, whisperLanguage }).pipe(Effect.as(Component.noop))
    }),
  )
}

export class ReleaseHoldVoice extends Command.Service<ReleaseHoldVoice>()('ReleaseHoldVoice', {
  args: {},
  success: VoiceTranscription,
  error: SpeechInputFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return () => voice.releaseAndTranscribe()
    }),
  )
}

export class CancelHoldVoice extends Command.Service<CancelHoldVoice>()('CancelHoldVoice', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return () => voice.cancel().pipe(Effect.as(Component.noop))
    }),
  )
}

export class SpeakTranslation extends Command.Service<SpeakTranslation>()('SpeakTranslation', {
  args: { messageId: Schema.String, text: Schema.String, language: LanguageCode },
  success: Component.Noop,
  error: TtsFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return ({ text, language }) => tts.speak({ text, language }).pipe(Effect.as(Component.noop))
    }),
  )
}

export class StopSpeaking extends Command.Service<StopSpeaking>()('StopSpeaking', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return () => tts.stop().pipe(Effect.as(Component.noop))
    }),
  )
}

export class CopyClipboard extends Command.Service<CopyClipboard>()('CopyClipboard', {
  args: { key: Schema.String, text: Schema.String },
  success: Schema.String,
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ key, text }) =>
      Effect.tryPromise({
        try: async () => {
          if (typeof navigator !== 'undefined' && 'clipboard' in navigator) {
            await navigator.clipboard.writeText(text)
          }
        },
        catch: () => undefined,
      }).pipe(Effect.ignore, Effect.as(key)),
    ),
  )
}

export class ClearCopyDelay extends Command.Service<ClearCopyDelay>()('ClearCopyDelay', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(() => Effect.sleep('1500 millis').pipe(Effect.as(Component.noop))),
  )
}

export class LoadHistory extends Command.Service<LoadHistory>()('LoadHistory', {
  args: {},
  success: Schema.NullOr(PersistedSession),
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const store = yield* HistoryStore
      return () => store.load()
    }),
  )
}

export class SaveHistory extends Command.Service<SaveHistory>()('SaveHistory', {
  args: { session: PersistedSession },
  success: Component.Noop,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const store = yield* HistoryStore
      return ({ session }) => store.save(session).pipe(Effect.as(Component.noop))
    }),
  )
}

export const AppCommandsLayer = Layer.mergeAll(
  CheckVoiceSupport.layer,
  LoadModelInventory.layer,
  DownloadOfflinePack.layer,
  RemoveOfflinePack.layer,
  LoadHistory.layer,
  SaveHistory.layer,
  StartHoldVoice.layer,
  ReleaseHoldVoice.layer,
  CancelHoldVoice.layer,
  SpeakTranslation.layer,
  StopSpeaking.layer,
  CopyClipboard.layer,
  ClearCopyDelay.layer,
)
