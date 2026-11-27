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
import { renderExtraLangChip } from './ComposerView.ts'
import { downloadIcon } from './Icons.ts'
import { renderSheetHeader, ui } from './ui.ts'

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

const modeOptionClass =
  'inline-flex items-center justify-center min-h-[30px] px-3 border-0 rounded-full bg-transparent text-[13px] font-semibold text-ink-muted whitespace-nowrap cursor-pointer transition-[color,background-color] duration-160 ease-standard data-[checked]:bg-accent data-[checked]:text-on-accent'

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
  return h.div.class(ui.sheetSection).children(
    h.span.class(ui.sheetSectionLabel).children('Multi-language translate'),
    h.div.class(ui.modelRow).children(
      h.div.class('flex flex-wrap items-center gap-1.5 min-w-0').children(
        ...props.extraTargetLanguages.map((code) =>
          renderExtraLangChip(h, code, props.cachedVoices.includes(code), props.onRemove(code)),
        ),
        props.extraTargetLanguages.length < MAX_EXTRA_TARGET_LANGUAGES &&
          h.select
            .class(
              'min-h-[32px] ps-3 pe-2 rounded-full border border-dashed border-border bg-surface text-ink text-[13px] font-medium cursor-pointer',
            )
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
  h.div.class(ui.sheetSection).children(
    h.span.class(ui.sheetSectionLabel).children('Translation engine'),
    h.div.class(ui.modelRow).children(
      h.div
        .class(ui.modelInfo)
        .children(
          h.span.class(ui.modelName).children('Routing mode'),
          h.span.class(ui.modelMeta).children('Use on-device AI first or force Cloud deep'),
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
            .root(
              h.div
                .class('inline-grid grid-flow-col auto-cols-fr p-0.5 rounded-full bg-surface shadow-control shrink-0')
                .attr('aria-label', 'Translation engine'),
            )
            .children(
              parts.radio({ element: h.button.class(modeOptionClass), value: 'instant' }).children('Local first'),
              parts.radio({ element: h.button.class(modeOptionClass), value: 'deep' }).children('Cloud deep'),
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
  h.div
    .class(ui.sheetOverlay)
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Translation options')
    .children(
      h.div.class(ui.sheetCard).children(
        renderSheetHeader(h, {
          title: 'Options',
          subtitle: 'Multi-language translation, AI engine, and automatic voice playback.',
          closeLabel: 'Done',
          onClose: props.handlers.onClose,
        }),
        renderMultiLangSection(h, {
          nativeLanguage: props.nativeLanguage,
          targetLanguage: props.targetLanguage,
          extraTargetLanguages: props.extraTargetLanguages,
          cachedVoices: props.cachedVoices,
          onAdd: props.handlers.onAddExtraLanguage,
          onRemove: props.handlers.onRemoveExtraLanguage,
        }),
        renderEngineSection(h, props.mode, props.handlers.onModeChange),
        h.div.class(ui.sheetSection).children(
          h.span.class(ui.sheetSectionLabel).children('Speech'),
          h.div.class(ui.modelRow).children(
            h.div
              .class(ui.modelInfo)
              .children(
                h.span.class(ui.modelName).children('Auto-speak replies'),
                h.span.class(ui.modelMeta).children('Read translations aloud automatically'),
              ),
            Switch(h, {
              props: { checked: props.autoSpeak, name: 'auto-speak' },
              onToggle: ({ checked }) => props.handlers.onAutoSpeakChange(checked),
              view: (parts) =>
                parts
                  .root(
                    h.button
                      .class(
                        'inline-flex items-center w-10 h-6 p-0.5 border-0 rounded-full bg-border cursor-pointer shrink-0 transition-[background-color] duration-160 ease-standard data-[checked]:bg-cobalt',
                      )
                      .attr('aria-label', 'Auto-speak translations'),
                  )
                  .children(
                    parts.thumb(
                      h.span.class(
                        'block size-5 rounded-full bg-surface transition-transform duration-160 ease-standard data-[checked]:translate-x-4',
                      ),
                    ),
                  ),
            }),
          ),
        ),
        Button(h, { onPress: props.handlers.onOpenModels })
          .class(ui.touchControl, ui.modelsTrigger)
          .children(downloadIcon(h), 'Manage offline voices & Whisper'),
      ),
    )
