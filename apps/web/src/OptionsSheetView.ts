import { Button, RadioGroup, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import {
  LANGUAGE_LABELS,
  LanguageCode,
  MAX_EXTRA_TARGET_LANGUAGES,
  SUPPORTED_LANGUAGES,
} from '@simple-ai-translate/protocol'
import type { ChatMode } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import { cx } from 'zyzz'
import * as styles from './App.styles.ts'
import * as composerStyles from './Composer.styles.ts'
import { renderExtraLangChip } from './ComposerView.ts'
import { downloadIcon } from './Icons.ts'
import * as sheetStyles from './ModelsSheet.styles.ts'
import { styled } from './Styled.ts'

export interface OptionsSheetHandlers<Msg> {
  readonly onClose: Msg
  readonly onOpenModels: Msg
  readonly onAddExtraLanguage: (language: LanguageCode) => Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onModeChange: (mode: ChatMode) => Msg
  readonly onAutoSpeakChange: (enabled: boolean) => Msg
}

const MODE_ITEMS = [{ value: 'instant' }, { value: 'deep' }] as const
const decodeMode = Schema.decodeUnknownOption(Schema.Literals(['instant', 'deep']))
const decodeLanguage = Schema.decodeUnknownOption(LanguageCode)

const renderMultiLangSection = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly onAdd: (language: LanguageCode) => Msg
    readonly onRemove: (language: LanguageCode) => Msg
  },
) => {
  const available = SUPPORTED_LANGUAGES.filter(
    (code) =>
      code !== props.nativeLanguage && code !== props.targetLanguage && !props.extraTargetLanguages.includes(code),
  )
  return styled(h.div, sheetStyles.section()).children(
    styled(h.span, sheetStyles.sectionLabel()).children('Multi-language translate'),
    styled(h.div, sheetStyles.modelRow()).children(
      styled(h.div, composerStyles.extraLangRow()).children(
        ...props.extraTargetLanguages.map((code) =>
          renderExtraLangChip(h, code, props.cachedVoices.includes(code), props.onRemove(code)),
        ),
        props.extraTargetLanguages.length < MAX_EXTRA_TARGET_LANGUAGES &&
          styled(h.select, composerStyles.addLangSelect())
            .attr('aria-label', 'Add target language')
            .value('')
            .on('change', ({ value }) => {
              const decoded = decodeLanguage(value)
              return Option.isSome(decoded) ? props.onAdd(decoded.value) : undefined
            })
            .children(
              h.option.attr('value', '').children('+ Add language'),
              ...available.map((code) => h.option.key(code).attr('value', code).children(LANGUAGE_LABELS[code])),
            ),
      ),
    ),
  )
}

const renderEngineSection = <Msg>(h: Html.H<Msg>, mode: ChatMode, onModeChange: (mode: ChatMode) => Msg) =>
  styled(h.div, sheetStyles.section()).children(
    styled(h.span, sheetStyles.sectionLabel()).children('Translation engine'),
    styled(h.div, sheetStyles.modelRow()).children(
      styled(h.div, sheetStyles.modelInfo()).children(
        styled(h.span, sheetStyles.modelName()).children('Routing mode'),
        styled(h.span, sheetStyles.modelMeta()).children('Use on-device AI first or force Cloud deep'),
      ),
      RadioGroup(h, {
        props: { value: mode, items: MODE_ITEMS },
        onEmit: {
          Picked: ({ value }) => {
            const decoded = decodeMode(value)
            return Option.isSome(decoded) ? onModeChange(decoded.value) : undefined
          },
        },
        view: (parts) =>
          parts
            .root(styled(h.div, composerStyles.modeGroup()).attr('aria-label', 'Translation engine'))
            .children(
              parts
                .radio({ element: styled(h.button, composerStyles.modeOption()), value: 'instant' })
                .children('Local first'),
              parts
                .radio({ element: styled(h.button, composerStyles.modeOption()), value: 'deep' })
                .children('Cloud deep'),
            ),
      }),
    ),
  )

export const renderOptionsSheet = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly mode: ChatMode
    readonly autoSpeak: boolean
    readonly handlers: OptionsSheetHandlers<Msg>
  },
) =>
  styled(h.div, composerStyles.showOverlay())
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Translation options')
    .children(
      styled(h.div, sheetStyles.sheetCard()).children(
        styled(h.div, sheetStyles.sheetHeader()).children(
          styled(h.div, sheetStyles.sheetTitleGroup()).children(
            styled(h.h2, sheetStyles.sheetTitle()).children('Options'),
            styled(h.p, sheetStyles.sheetSubtitle()).children(
              'Multi-language translation, AI engine, and automatic voice playback.',
            ),
          ),
          styled(
            Button(h, { onPress: props.handlers.onClose }),
            cx(styles.touchControl(), styles.ghostButton()),
          ).children('Done'),
        ),
        renderMultiLangSection(h, {
          nativeLanguage: props.nativeLanguage,
          targetLanguage: props.targetLanguage,
          extraTargetLanguages: props.extraTargetLanguages,
          cachedVoices: props.cachedVoices,
          onAdd: props.handlers.onAddExtraLanguage,
          onRemove: props.handlers.onRemoveExtraLanguage,
        }),
        renderEngineSection(h, props.mode, props.handlers.onModeChange),
        styled(h.div, sheetStyles.section()).children(
          styled(h.span, sheetStyles.sectionLabel()).children('Speech'),
          styled(h.div, sheetStyles.modelRow()).children(
            styled(h.div, sheetStyles.modelInfo()).children(
              styled(h.span, sheetStyles.modelName()).children('Auto-speak replies'),
              styled(h.span, sheetStyles.modelMeta()).children('Read translations aloud automatically'),
            ),
            Switch(h, {
              props: { checked: props.autoSpeak, name: 'auto-speak' },
              onToggle: ({ checked }) => props.handlers.onAutoSpeakChange(checked),
              view: (parts) =>
                parts
                  .root(styled(h.button, composerStyles.switchTrack()).attr('aria-label', 'Auto-speak translations'))
                  .children(parts.thumb(styled(h.span, composerStyles.switchThumb()))),
            }),
          ),
        ),
        styled(
          Button(h, { onPress: props.handlers.onOpenModels }),
          cx(styles.touchControl(), styles.modelsTrigger()),
        ).children(downloadIcon(h), 'Manage offline voices & Whisper'),
      ),
    )
