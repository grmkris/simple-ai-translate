import { Command, Component } from '@effect/ui'
import { LanguageCode, localVoicePackOf } from '@simple-ai-translate/protocol'
import { Effect, Layer, Schema } from 'effect'
import { PersistedSession } from './AppModel.ts'
import { ChatTransport, LocalAiStatus } from './chat/ChatClient.ts'
import { HistoryStore } from './storage/HistoryStore.ts'
import { SpeechSynthesizer, TtsEngineKind, TtsFailure } from './tts/TtsService.ts'
import { SpeechInput, SpeechInputFailure, VoiceTranscription } from './voice/SpeechInput.ts'

export const ModelInventory = Schema.Struct({
  cachedVoices: Schema.Array(LanguageCode),
  whisperCached: Schema.Boolean,
  offlineLlmCached: Schema.Boolean,
})

export class ModelPackFailure extends Schema.TaggedError<ModelPackFailure>()('ModelPackFailure', {
  reason: Schema.String,
}) {}

export class CheckLocalAi extends Command.Service<CheckLocalAi>()('CheckLocalAi', {
  args: {},
  success: LocalAiStatus,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const transport = yield* ChatTransport
      return () => transport.checkLocalAvailability()
    }),
  )
}

export class EnableLocalAi extends Command.Service<EnableLocalAi>()('EnableLocalAi', {
  args: {},
  success: LocalAiStatus,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const transport = yield* ChatTransport
      return () => transport.enableLocalModel()
    }),
  )
}

export class PrimeLocalAi extends Command.Service<PrimeLocalAi>()('PrimeLocalAi', {
  args: {
    nativeLanguage: LanguageCode,
    targetLanguage: LanguageCode,
    extraTargetLanguages: Schema.Array(LanguageCode),
  },
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const transport = yield* ChatTransport
      return ({ nativeLanguage, targetLanguage, extraTargetLanguages }) =>
        transport.primeLocalModel(nativeLanguage, targetLanguage, extraTargetLanguages).pipe(Effect.as(Component.noop))
    }),
  )
}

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
      const tts = yield* SpeechSynthesizer
      const voice = yield* SpeechInput
      const transport = yield* ChatTransport
      return () =>
        Effect.all({
          cachedVoices: tts.listCachedVoices(),
          whisperCached: voice.checkWhisperCached(),
          offlineLlmCached: transport.checkOfflineLlmCached(),
        })
    }),
  )
}

export class DownloadOfflineLlm extends Command.Service<DownloadOfflineLlm>()('DownloadOfflineLlm', {
  args: {},
  success: Component.Noop,
  error: ModelPackFailure,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const transport = yield* ChatTransport
      return () =>
        transport.downloadOfflineLlm().pipe(
          Effect.mapError((err) => new ModelPackFailure({ reason: err.reason })),
          Effect.as(Component.noop),
        )
    }),
  )
}

export class RemoveOfflineLlm extends Command.Service<RemoveOfflineLlm>()('RemoveOfflineLlm', {
  args: {},
  success: Component.Noop,
  error: ModelPackFailure,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const transport = yield* ChatTransport
      return () =>
        transport.removeOfflineLlm().pipe(
          Effect.mapError((err) => new ModelPackFailure({ reason: err.reason })),
          Effect.as(Component.noop),
        )
    }),
  )
}

const voicePackHandler = (action: 'download' | 'remove') =>
  Effect.gen(function* () {
    const tts = yield* SpeechSynthesizer
    return ({ language }: { readonly language: LanguageCode }) =>
      (action === 'download' ? tts.downloadVoice(language) : tts.removeVoice(language)).pipe(Effect.as(language))
  })

export class DownloadVoicePack extends Command.Service<DownloadVoicePack>()('DownloadVoicePack', {
  args: { language: LanguageCode },
  success: LanguageCode,
  error: TtsFailure,
}) {
  static readonly layer = this.toLayer(voicePackHandler('download'))
}

export class RemoveVoicePack extends Command.Service<RemoveVoicePack>()('RemoveVoicePack', {
  args: { language: LanguageCode },
  success: LanguageCode,
  error: TtsFailure,
}) {
  static readonly layer = this.toLayer(voicePackHandler('remove'))
}

export class DownloadWhisperPack extends Command.Service<DownloadWhisperPack>()('DownloadWhisperPack', {
  args: {},
  success: Component.Noop,
  error: SpeechInputFailure,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return () => voice.downloadWhisper().pipe(Effect.as(Component.noop))
    }),
  )
}

export class RemoveWhisperPack extends Command.Service<RemoveWhisperPack>()('RemoveWhisperPack', {
  args: {},
  success: Component.Noop,
  error: SpeechInputFailure,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return () => voice.removeWhisper().pipe(Effect.as(Component.noop))
    }),
  )
}

export class DownloadTripPack extends Command.Service<DownloadTripPack>()('DownloadTripPack', {
  args: { languages: Schema.Array(LanguageCode), includeWhisper: Schema.Boolean },
  success: ModelInventory,
  error: ModelPackFailure,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      const voice = yield* SpeechInput
      const transport = yield* ChatTransport
      return ({ languages, includeWhisper }) =>
        Effect.gen(function* () {
          for (const language of languages) {
            if (localVoicePackOf(language) !== undefined) {
              yield* tts
                .downloadVoice(language)
                .pipe(Effect.mapError((err) => new ModelPackFailure({ reason: err.reason })))
            }
          }
          if (includeWhisper) {
            yield* voice.downloadWhisper().pipe(Effect.mapError((err) => new ModelPackFailure({ reason: err.reason })))
          }
          const cachedVoices = yield* tts.listCachedVoices()
          const whisperCached = yield* voice.checkWhisperCached()
          const offlineLlmCached = yield* transport.checkOfflineLlmCached()
          return { cachedVoices, whisperCached, offlineLlmCached }
        })
    }),
  )
}

export class StartHoldVoice extends Command.Service<StartHoldVoice>()('StartHoldVoice', {
  args: { bcp47: Schema.String, languageLabel: Schema.String, whisperLanguage: Schema.String },
  success: Component.Noop,
  error: SpeechInputFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return ({ bcp47, languageLabel, whisperLanguage }) =>
        voice.startHold({ bcp47, languageLabel, whisperLanguage }).pipe(Effect.as(Component.noop))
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

export class WarmupKokoro extends Command.Service<WarmupKokoro>()('WarmupKokoro', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return () => tts.warmupKokoro().pipe(Effect.as(Component.noop))
    }),
  )
}

export class SpeakTranslation extends Command.Service<SpeakTranslation>()('SpeakTranslation', {
  args: { messageId: Schema.String, text: Schema.String, language: LanguageCode },
  success: TtsEngineKind,
  error: TtsFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return ({ text, language }) => tts.speak({ text, language }).pipe(Effect.map(({ engine }) => engine))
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
  CheckLocalAi.layer,
  EnableLocalAi.layer,
  PrimeLocalAi.layer,
  CheckVoiceSupport.layer,
  LoadModelInventory.layer,
  DownloadOfflineLlm.layer,
  RemoveOfflineLlm.layer,
  LoadHistory.layer,
  SaveHistory.layer,
  DownloadVoicePack.layer,
  RemoveVoicePack.layer,
  DownloadWhisperPack.layer,
  RemoveWhisperPack.layer,
  DownloadTripPack.layer,
  StartHoldVoice.layer,
  ReleaseHoldVoice.layer,
  CancelHoldVoice.layer,
  WarmupKokoro.layer,
  SpeakTranslation.layer,
  StopSpeaking.layer,
  CopyClipboard.layer,
  ClearCopyDelay.layer,
)
