import { Command, Component } from '@effect/ui'
import { LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Layer, Schema } from 'effect'
import { ChatTransport, LocalAiStatus } from './chat/ChatClient.ts'
import { SpeechSynthesizer, TtsEngineKind, TtsFailure } from './tts/TtsService.ts'
import { SpeechInput, SpeechInputFailure } from './voice/SpeechInput.ts'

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
  args: { nativeLanguage: LanguageCode, targetLanguage: LanguageCode },
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const transport = yield* ChatTransport
      return ({ nativeLanguage, targetLanguage }) =>
        transport.primeLocalModel(nativeLanguage, targetLanguage).pipe(Effect.as(Component.noop))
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

export class ListenVoice extends Command.Service<ListenVoice>()('ListenVoice', {
  args: { bcp47: Schema.String },
  success: Schema.String,
  error: SpeechInputFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return ({ bcp47 }) => voice.listen(bcp47)
    }),
  )
}

export class StopVoice extends Command.Service<StopVoice>()('StopVoice', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const voice = yield* SpeechInput
      return () => voice.stop().pipe(Effect.as(Component.noop))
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
  ListenVoice.layer,
  StopVoice.layer,
  WarmupKokoro.layer,
  SpeakTranslation.layer,
  StopSpeaking.layer,
)
