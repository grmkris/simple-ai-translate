import { Command, Component } from '@effect/ui'
import { LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Layer, Schema } from 'effect'
import { ChatTransport, LocalAiStatus } from './chat/ChatClient.ts'
import { SpeechSynthesizer, TtsEngineKind, TtsFailure } from './tts/TtsService.ts'
import { SpeechInput, SpeechInputFailure, VoiceTranscription } from './voice/SpeechInput.ts'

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

export class StartHoldVoice extends Command.Service<StartHoldVoice>()('StartHoldVoice', {
  args: { bcp47: Schema.String, languageLabel: Schema.String },
  success: Component.Noop,
  error: SpeechInputFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return ({ bcp47, languageLabel }) => voice.startHold({ bcp47, languageLabel }).pipe(Effect.as(Component.noop))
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

export const AppCommandsLayer = Layer.mergeAll(
  CheckLocalAi.layer,
  EnableLocalAi.layer,
  PrimeLocalAi.layer,
  CheckVoiceSupport.layer,
  StartHoldVoice.layer,
  ReleaseHoldVoice.layer,
  CancelHoldVoice.layer,
  WarmupKokoro.layer,
  SpeakTranslation.layer,
  StopSpeaking.layer,
)
