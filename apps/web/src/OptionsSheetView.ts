import { Button, RadioGroup, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { MAX_EXTRA_TARGET_LANGUAGES } from '@simple-ai-translate/protocol'
import type { ChatMode, LanguageCode } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import type { AppModel, SettingsTab } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { renderExtraLangChip } from './ComposerView.ts'
import { renderModelsContent, type ModelsPanelHandlers } from './ModelsSheetView.ts'
import { renderSheetHeader, ui } from './ui.ts'

export interface SettingsSheetHandlers<Msg> extends ModelsPanelHandlers<Msg> {
  readonly onClose: Msg
  readonly onSelectTab: (tab: SettingsTab) => Msg
  readonly onOpenExtraLanguagePicker: Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onModeChange: (mode: ChatMode) => Msg
  readonly onAutoSpeakChange: (enabled: boolean) => Msg
  readonly onVoiceAutoSendChange: (enabled: boolean) => Msg
}

const MODE_ITEMS = [{ value: 'instant' }, { value: 'deep' }] as const
const decodeMode = Schema.decodeUnknownOption(Schema.Literals(['instant', 'deep']))

const modeOptionClass =
  'inline-flex items-center justify-center min-h-[30px] px-3 border-0 rounded-full bg-transparent text-[13px] font-semibold text-ink-muted whitespace-nowrap cursor-pointer transition-[color,background-color] duration-160 ease-standard data-[checked]:bg-accent data-[checked]:text-on-accent'

const renderMultiLangSection = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly onOpenPicker: Msg
    readonly onRemove: (language: LanguageCode) => Msg
  },
) =>
  h.div
    .class(ui.sheetSection)
    .children(
      h.span.class(ui.sheetSectionLabel).children('Multi-language translate'),
      h.div
        .class(ui.modelRow)
        .children(
          h.div
            .class('flex flex-wrap items-center gap-1.5 min-w-0')
            .children(
              ...props.extraTargetLanguages.map((code) =>
                renderExtraLangChip(h, code, props.cachedVoices.includes(code), props.onRemove(code)),
              ),
              props.extraTargetLanguages.length < MAX_EXTRA_TARGET_LANGUAGES &&
                Button(h, { onPress: props.onOpenPicker })
                  .class(
                    'inline-flex items-center min-h-[32px] px-3 rounded-full border border-dashed border-border bg-surface text-ink text-[13px] font-medium cursor-pointer transition-[background-color,transform] duration-120 ease-standard hover:bg-surface-hover active:scale-[0.97]',
                  )
                  .attr('aria-label', 'Add target language')
                  .children('+ Add language'),
            ),
        ),
    )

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

const renderSwitchRow = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly title: string
    readonly subtitle: string
    readonly name: string
    readonly ariaLabel: string
    readonly checked: boolean
    readonly onChange: (enabled: boolean) => Msg
  },
) =>
  h.div.class(ui.modelRow).children(
    h.div
      .class(ui.modelInfo)
      .children(h.span.class(ui.modelName).children(props.title), h.span.class(ui.modelMeta).children(props.subtitle)),
    Switch(h, {
      props: { checked: props.checked, name: props.name },
      onToggle: ({ checked }) => props.onChange(checked),
      view: (parts) =>
        parts
          .root(
            h.button
              .class(
                'inline-flex items-center w-10 h-6 p-0.5 border-0 rounded-full bg-border cursor-pointer shrink-0 transition-[background-color] duration-160 ease-standard data-[checked]:bg-cobalt',
              )
              .attr('aria-label', props.ariaLabel),
          )
          .children(
            parts.thumb(
              h.span.class(
                'block size-5 rounded-full bg-surface transition-transform duration-160 ease-standard data-[checked]:translate-x-4',
              ),
            ),
          ),
    }),
  )

const tabClass = (active: boolean) =>
  `inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 border-0 rounded-full text-[13px] font-semibold cursor-pointer transition-[background-color,color] duration-160 ease-standard ${
    active ? 'bg-surface text-ink shadow-control' : 'bg-transparent text-ink-muted hover:text-ink'
  }`

const renderTabBar = <Msg>(
  h: Html.H<Msg>,
  tab: SettingsTab,
  loadedCount: number,
  onSelectTab: (next: SettingsTab) => Msg,
) =>
  h.div
    .class('grid grid-cols-2 p-1 rounded-full bg-surface-muted')
    .attr('role', 'tablist')
    .attr('aria-label', 'Settings sections')
    .children(
      Button(h, { onPress: onSelectTab('general') })
        .class(tabClass(tab === 'general'))
        .attr('role', 'tab')
        .attr('aria-selected', tab === 'general' ? 'true' : 'false')
        .children('General'),
      Button(h, { onPress: onSelectTab('models') })
        .class(tabClass(tab === 'models'))
        .attr('role', 'tab')
        .attr('aria-selected', tab === 'models' ? 'true' : 'false')
        .children(
          h.span.class(loadedCount > 0 ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
          loadedCount > 0 ? `Offline models (${String(loadedCount)})` : 'Offline models',
        ),
    )

type SettingsSheetModel = Pick<
  AppModel,
  'extraTargetLanguages' | 'cachedVoices' | 'whisperCached' | 'busyModelId' | 'mode' | 'autoSpeak' | 'voiceAutoSend'
>

export const renderSettingsSheet = <Msg>(
  h: Html.H<Msg>,
  props: SettingsSheetModel & {
    readonly tab: SettingsTab
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly loadedCount: number
    readonly localStatus: LocalAiStatus
    readonly handlers: SettingsSheetHandlers<Msg>
  },
) =>
  h.div
    .class(ui.sheetOverlay)
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Settings')
    .children(
      h.div.class(ui.sheetCard).children(
        renderSheetHeader(h, {
          title: 'Settings',
          subtitle: 'Translation preferences, voice gestures, and offline models.',
          closeLabel: 'Done',
          onClose: props.handlers.onClose,
        }),
        renderTabBar(h, props.tab, props.loadedCount, props.handlers.onSelectTab),
        props.tab === 'general'
          ? h.div.class('grid gap-4').children(
              renderMultiLangSection(h, {
                extraTargetLanguages: props.extraTargetLanguages,
                cachedVoices: props.cachedVoices,
                onOpenPicker: props.handlers.onOpenExtraLanguagePicker,
                onRemove: props.handlers.onRemoveExtraLanguage,
              }),
              renderEngineSection(h, props.mode, props.handlers.onModeChange),
              h.div.class(ui.sheetSection).children(
                h.span.class(ui.sheetSectionLabel).children('Voice & speech'),
                renderSwitchRow(h, {
                  title: 'Auto-send voice',
                  subtitle: 'Translate right on release — slide left while holding to put in box',
                  name: 'voice-auto-send',
                  ariaLabel: 'Auto-send voice translations',
                  checked: props.voiceAutoSend,
                  onChange: props.handlers.onVoiceAutoSendChange,
                }),
                renderSwitchRow(h, {
                  title: 'Auto-speak replies',
                  subtitle: 'Read translations aloud automatically',
                  name: 'auto-speak',
                  ariaLabel: 'Auto-speak translations',
                  checked: props.autoSpeak,
                  onChange: props.handlers.onAutoSpeakChange,
                }),
              ),
            )
          : renderModelsContent(h, {
              activeLanguages: props.activeLanguages,
              cachedVoices: props.cachedVoices,
              whisperCached: props.whisperCached,
              localStatus: props.localStatus,
              busyModelId: props.busyModelId,
              handlers: props.handlers,
            }),
      ),
    )
