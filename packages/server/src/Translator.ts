import {
  EmptySourceText,
  IdenticalLanguages,
  LANGUAGE_LABELS,
  type TranslationError,
  type TranslationRequest,
  type TranslationResult,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer } from 'effect'

export interface TranslatorService {
  readonly translate: (request: TranslationRequest) => Effect.Effect<TranslationResult, TranslationError>
}

export class Translator extends Context.Service<Translator, TranslatorService>()(
  '@simple-ai-translate/server/Translator',
) {
  static readonly layerEcho = Layer.succeed(
    Translator,
    Translator.of({
      translate: Effect.fn('SimpleAiTranslate.Translator.translate')(function* (request: TranslationRequest) {
        const trimmed = request.sourceText.trim()
        if (trimmed.length === 0) return yield* new EmptySourceText()
        if (request.sourceLanguage === request.targetLanguage) {
          return yield* new IdenticalLanguages({ language: request.sourceLanguage })
        }
        const targetLabel = LANGUAGE_LABELS[request.targetLanguage]
        return {
          translatedText: `[${targetLabel}] ${trimmed}`,
          sourceLanguage: request.sourceLanguage,
          targetLanguage: request.targetLanguage,
          characterCount: trimmed.length,
        }
      }),
    }),
  )
}
