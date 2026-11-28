import { Command, Component } from '@effect/ui'
import { LanguageCode, localVoicePackOf } from '@simple-ai-translate/protocol'
import { Effect, Layer, Schema } from 'effect'
import { OfflinePackKind, PersistedSession, ResumablePackInfo, type OnboardingPack } from './AppModel.ts'
import { ChatTransport, LocalAiStatus } from './chat/ChatClient.ts'
import { LOCAL_LLM_SPECS, LocalLlmId } from './chat/LocalLlmCatalog.ts'
import { HistoryStore } from './storage/HistoryStore.ts'
import { SpeechSynthesizer, TtsEngineKind, TtsFailure } from './tts/TtsService.ts'
import { SpeechInput, SpeechInputFailure, VoiceTranscription } from './voice/SpeechInput.ts'
import { getPartialDownloadBytes } from './workers/resumableFetch.ts'

export const ModelInventory = Schema.Struct({
  cachedVoices: Schema.Array(LanguageCode),
  whisperCached: Schema.Boolean,
  fastTranslateCached: Schema.Boolean,
  cachedLocalLlms: Schema.Array(LocalLlmId),
  resumablePack: Schema.NullOr(ResumablePackInfo),
})

const ONBOARDING_PARTIAL_MATCHES: ReadonlyArray<{ readonly pack: OnboardingPack; readonly fragment: string }> = [
  { pack: 'gemma-3-270m', fragment: LOCAL_LLM_SPECS['gemma-3-270m'].cacheMatch },
  { pack: 'qwen3-0.6b', fragment: LOCAL_LLM_SPECS['qwen3-0.6b'].cacheMatch },
  { pack: 'fast-translate', fragment: 'opus-mt-' },
]

const detectResumableOnboardingPack = async (
  fastTranslateCached: boolean,
  cachedLocalLlms: ReadonlyArray<LocalLlmId>,
): Promise<ResumablePackInfo | null> => {
  let best: ResumablePackInfo | null = null
  for (const entry of ONBOARDING_PARTIAL_MATCHES) {
    const alreadyCached = entry.pack === 'fast-translate' ? fastTranslateCached : cachedLocalLlms.includes(entry.pack)
    if (alreadyCached) continue
    const savedBytes = await getPartialDownloadBytes(entry.fragment)
    if (savedBytes >= 1_000_000 && (best === null || savedBytes > best.savedBytes)) {
      best = { pack: entry.pack, savedBytes }
    }
  }
  return best
}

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

const loadModelInventoryEffect = (
  tts: typeof SpeechSynthesizer.Service,
  voice: typeof SpeechInput.Service,
  transport: typeof ChatTransport.Service,
) =>
  Effect.gen(function* () {
    const base = yield* Effect.all({
      cachedVoices: tts.listCachedVoices(),
      whisperCached: voice.checkWhisperCached(),
      fastTranslateCached: transport.checkFastTranslateCached(),
      cachedLocalLlms: transport.listCachedLocalLlms(),
    })
    const resumablePack = yield* Effect.promise(() =>
      detectResumableOnboardingPack(base.fastTranslateCached, base.cachedLocalLlms),
    )
    return { ...base, resumablePack }
  })

export class LoadModelInventory extends Command.Service<LoadModelInventory>()('LoadModelInventory', {
  args: {},
  success: ModelInventory,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      const voice = yield* SpeechInput
      const transport = yield* ChatTransport
      return () => loadModelInventoryEffect(tts, voice, transport)
    }),
  )
}

const mapPackError = <A, E extends { readonly reason: string }>(
  effect: Effect.Effect<A, E>,
): Effect.Effect<A, ModelPackFailure> =>
  effect.pipe(Effect.mapError((err) => new ModelPackFailure({ reason: err.reason })))

const runOfflinePackAction = (
  action: 'download' | 'remove',
  pack: OfflinePackKind,
  services: {
    readonly transport: typeof ChatTransport.Service
    readonly voice: typeof SpeechInput.Service
  },
): Effect.Effect<OfflinePackKind, ModelPackFailure> => {
  if (pack === 'whisper') {
    const task = action === 'download' ? services.voice.downloadWhisper() : services.voice.removeWhisper()
    return mapPackError(task).pipe(Effect.as(pack))
  }
  if (pack === 'fast-translate') {
    const task =
      action === 'download' ? services.transport.downloadFastTranslate() : services.transport.removeFastTranslate()
    return mapPackError(task).pipe(Effect.as(pack))
  }
  const task =
    action === 'download' ? services.transport.downloadLocalLlm(pack) : services.transport.removeLocalLlm(pack)
  return mapPackError(task).pipe(Effect.as(pack))
}

const offlinePackHandler = (action: 'download' | 'remove') =>
  Effect.gen(function* () {
    const transport = yield* ChatTransport
    const voice = yield* SpeechInput
    return ({ pack }: { readonly pack: OfflinePackKind }) => runOfflinePackAction(action, pack, { transport, voice })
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

const downloadTripVoices = (
  tts: typeof SpeechSynthesizer.Service,
  languages: ReadonlyArray<LanguageCode>,
): Effect.Effect<void, ModelPackFailure> =>
  Effect.forEach(
    languages.filter((code) => localVoicePackOf(code) !== undefined),
    (code) => mapPackError(tts.downloadVoice(code)),
    { discard: true },
  )

export class DownloadTripPack extends Command.Service<DownloadTripPack>()('DownloadTripPack', {
  args: {
    languages: Schema.Array(LanguageCode),
    includeWhisper: Schema.Boolean,
    includeFastTranslate: Schema.Boolean,
  },
  success: ModelInventory,
  error: ModelPackFailure,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      const voice = yield* SpeechInput
      const transport = yield* ChatTransport
      return ({ languages, includeWhisper, includeFastTranslate }) =>
        Effect.gen(function* () {
          if (includeFastTranslate) yield* mapPackError(transport.downloadFastTranslate())
          yield* downloadTripVoices(tts, languages)
          if (includeWhisper) yield* mapPackError(voice.downloadWhisper())
          return yield* loadModelInventoryEffect(tts, voice, transport)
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
  DownloadOfflinePack.layer,
  RemoveOfflinePack.layer,
  LoadHistory.layer,
  SaveHistory.layer,
  DownloadVoicePack.layer,
  RemoveVoicePack.layer,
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
