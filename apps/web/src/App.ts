import { Command, UiSchema } from '@effect/ui'
import { Button } from '@effect/ui-kit'
import { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, LanguageCode, SUPPORTED_LANGUAGES } from '@simple-ai-translate/protocol'
import { Effect, Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import { styled } from './Styled.ts'

export const AppModel = Schema.Struct({
  sourceText: Schema.String,
  translatedText: Schema.String,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode,
})
export type AppModel = typeof AppModel.Type

export const AppMessage = UiSchema.TaggedEnum({
  UpdatedSourceText: { value: Schema.String },
  SelectedSourceLanguage: { language: LanguageCode },
  SelectedTargetLanguage: { language: LanguageCode },
  ClickedSwapLanguages: {},
  ClickedTranslate: {},
  CompletedTranslate: { translatedText: Schema.String },
})

export const TranslateText = Command.make(
  'TranslateText',
  {
    args: {
      sourceText: Schema.String,
      sourceLanguage: LanguageCode,
      targetLanguage: LanguageCode,
    },
  },
  ({ sourceText, targetLanguage }) =>
    Effect.sleep('150 millis').pipe(
      Effect.as(
        AppMessage.CompletedTranslate({
          translatedText: `[${LANGUAGE_LABELS[targetLanguage]}] ${sourceText.trim()}`,
        }),
      ),
    ),
)

const decodeLanguage = Schema.decodeUnknownOption(LanguageCode)

const languageOptions = (h: Html.H<typeof AppMessage.Type>) =>
  SUPPORTED_LANGUAGES.map((code) => h.option.key(code).attr('value', code).children(LANGUAGE_LABELS[code]))

export const App = Html.component({
  name: 'App',
  model: AppModel,
  message: AppMessage,
}).make({
  init: () => ({
    sourceText: '',
    translatedText: '',
    sourceLanguage: 'en',
    targetLanguage: 'sl',
  }),
  update: {
    UpdatedSourceText: ($, { value }) => $.evolve({ sourceText: value }),
    SelectedSourceLanguage: ($, { language }) => $.evolve({ sourceLanguage: language }),
    SelectedTargetLanguage: ($, { language }) => $.evolve({ targetLanguage: language }),
    ClickedSwapLanguages: ($) =>
      $.evolve({
        sourceLanguage: $.model.targetLanguage,
        targetLanguage: $.model.sourceLanguage,
        sourceText: $.model.translatedText.length > 0 ? $.model.translatedText : $.model.sourceText,
        translatedText: $.model.translatedText.length > 0 ? $.model.sourceText : '',
      }),
    ClickedTranslate: ($) => {
      if ($.model.sourceText.trim().length === 0) return $.evolve({ translatedText: '' })
      return $.run(
        TranslateText.make({
          sourceText: $.model.sourceText,
          sourceLanguage: $.model.sourceLanguage,
          targetLanguage: $.model.targetLanguage,
        }),
      )
    },
    CompletedTranslate: ($, { translatedText }) => $.evolve({ translatedText }),
  },
  view: (h, model) => {
    const isTranslating = h.isRunning(TranslateText)
    const canTranslate = !isTranslating && model.sourceText.trim().length > 0
    return styled(h.main, styles.page()).children(
      styled(h.header, styles.header()).children(
        styled(h.h1, styles.title()).children('Simple AI Translate'),
        styled(h.p, styles.subtitle()).children('Effect 4 + Effect UI workbench foundation.'),
      ),
      styled(h.section, styles.card()).children(
        styled(h.div, styles.controls()).children(
          styled(h.div, styles.fieldGroup()).children(
            styled(h.label, styles.label()).attr('for', 'source-language').children('From'),
            styled(h.select, styles.select())
              .id('source-language')
              .value(model.sourceLanguage)
              .on('change', ({ value }) => {
                const decoded = decodeLanguage(value)
                return Option.isSome(decoded)
                  ? AppMessage.SelectedSourceLanguage({ language: decoded.value })
                  : undefined
              })
              .children(...languageOptions(h)),
          ),
          styled(Button(h, { onPress: AppMessage.ClickedSwapLanguages() }), styles.secondaryButton()).children('Swap'),
          styled(h.div, styles.fieldGroup()).children(
            styled(h.label, styles.label()).attr('for', 'target-language').children('To'),
            styled(h.select, styles.select())
              .id('target-language')
              .value(model.targetLanguage)
              .on('change', ({ value }) => {
                const decoded = decodeLanguage(value)
                return Option.isSome(decoded)
                  ? AppMessage.SelectedTargetLanguage({ language: decoded.value })
                  : undefined
              })
              .children(...languageOptions(h)),
          ),
        ),
        styled(h.div, styles.panes()).children(
          styled(h.div, styles.fieldGroup()).children(
            styled(h.label, styles.label()).attr('for', 'source-text').children('Source text'),
            styled(h.textarea, styles.textarea())
              .id('source-text')
              .attr('placeholder', 'Enter text to translate')
              .value(model.sourceText)
              .on('input', ({ value }) => AppMessage.UpdatedSourceText({ value })),
          ),
          styled(h.div, styles.fieldGroup()).children(
            styled(h.label, styles.label()).attr('for', 'translated-output').children('Translation'),
            styled(h.output, styles.output())
              .id('translated-output')
              .attr('aria-live', 'polite')
              .children(model.translatedText.length > 0 ? model.translatedText : 'Translation appears here.'),
          ),
        ),
        styled(h.div, styles.actions()).children(
          styled(h.span, styles.meta()).children(`${model.sourceText.length} characters`),
          styled(
            Button(h, {
              props: { disabled: !canTranslate, focusableWhenDisabled: true },
              onPress: AppMessage.ClickedTranslate(),
            }),
            styles.primaryButton(),
          ).children(isTranslating ? 'Translating...' : 'Translate'),
        ),
      ),
    )
  },
})
