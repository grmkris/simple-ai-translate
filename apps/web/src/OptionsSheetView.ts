import { Button, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { MAX_EXTRA_TARGET_LANGUAGES } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import type { AppModel, SettingsTab } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { renderExtraLangChip } from './ComposerView.ts'
import { renderModelsContent, type ModelsPanelHandlers } from './ModelsSheetView.ts'
import { renderNearbyContent, type NearbyPanelHandlers } from './NearbySheetView.ts'
import { renderDrawerSheet, ui } from './ui.ts'

export interface SettingsSheetHandlers<Msg> extends ModelsPanelHandlers<Msg>, NearbyPanelHandlers<Msg> {
  readonly onClose: Msg
  readonly onSelectTab: (tab: SettingsTab) => Msg
  readonly onOpenExtraLanguagePicker: Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onAutoSpeakChange: (enabled: boolean) => Msg
  readonly onVoiceAutoSendChange: (enabled: boolean) => Msg
}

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
      h.span.class(ui.sheetSectionLabel).children('Multi-language mics'),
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
    .class('grid grid-cols-3 p-1 rounded-full bg-surface-muted')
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
          loadedCount > 0 ? `Models (${String(loadedCount)})` : 'Models',
        ),
      Button(h, { onPress: onSelectTab('nearby') })
        .class(tabClass(tab === 'nearby'))
        .attr('role', 'tab')
        .attr('aria-selected', tab === 'nearby' ? 'true' : 'false')
        .children('Nearby'),
    )

const renderShortcutsHint = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class('hidden sm:grid gap-2')
    .children(
      h.span.class(ui.sheetSectionLabel).children('Desktop shortcuts'),
      h.div
        .class('grid grid-cols-2 gap-2 text-[12px] text-ink-muted')
        .children(
          h.div
            .class('flex items-center justify-between py-2 px-3 rounded-inner bg-surface-muted')
            .children(h.span.children('Voice toggle'), h.kbd.class('font-semibold text-ink').children('M')),
          h.div
            .class('flex items-center justify-between py-2 px-3 rounded-inner bg-surface-muted')
            .children(h.span.children('Type message'), h.kbd.class('font-semibold text-ink').children('K')),
          h.div
            .class('flex items-center justify-between py-2 px-3 rounded-inner bg-surface-muted')
            .children(h.span.children('Languages'), h.kbd.class('font-semibold text-ink').children('⌘K')),
          h.div
            .class('flex items-center justify-between py-2 px-3 rounded-inner bg-surface-muted')
            .children(h.span.children('Settings'), h.kbd.class('font-semibold text-ink').children('⌘,')),
        ),
    )

type SettingsSheetModel = Pick<
  AppModel,
  | 'extraTargetLanguages'
  | 'cachedVoices'
  | 'whisperCached'
  | 'fastTranslateCached'
  | 'cachedLocalLlms'
  | 'selectedLocalLlm'
  | 'busyModelId'
  | 'downloadPercent'
  | 'autoSpeak'
  | 'voiceAutoSend'
  | 'nearby'
  | 'nearbyMode'
  | 'nearbySelectedPacks'
  | 'nearbyQueuedFiles'
  | 'nearbyJoinCode'
  | 'copiedKey'
>

export const renderSettingsSheet = <Msg>(
  h: Html.H<Msg>,
  props: SettingsSheetModel & {
    readonly tab: SettingsTab | null
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly loadedCount: number
    readonly localStatus: LocalAiStatus
    readonly handlers: SettingsSheetHandlers<Msg>
  },
) => {
  const activeTab: SettingsTab = props.tab ?? 'general'
  return renderDrawerSheet(h, {
    key: 'settings-drawer',
    open: props.tab !== null,
    title: 'Settings',
    onClose: props.handlers.onClose,
    pinned: () => renderTabBar(h, activeTab, props.loadedCount, props.handlers.onSelectTab),
    body: () =>
      activeTab === 'general'
        ? h.div.class('grid gap-4').children(
            renderMultiLangSection(h, {
              extraTargetLanguages: props.extraTargetLanguages,
              cachedVoices: props.cachedVoices,
              onOpenPicker: props.handlers.onOpenExtraLanguagePicker,
              onRemove: props.handlers.onRemoveExtraLanguage,
            }),
            h.div.class(ui.sheetSection).children(
              h.span.class(ui.sheetSectionLabel).children('Voice & speech'),
              renderSwitchRow(h, {
                title: 'Auto-send voice',
                subtitle: 'Translate on release — slide up to draft, slide left to cancel',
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
            renderShortcutsHint(h),
          )
        : activeTab === 'models'
          ? renderModelsContent(h, {
              activeLanguages: props.activeLanguages,
              cachedVoices: props.cachedVoices,
              whisperCached: props.whisperCached,
              fastTranslateCached: props.fastTranslateCached,
              cachedLocalLlms: props.cachedLocalLlms,
              selectedLocalLlm: props.selectedLocalLlm,
              localStatus: props.localStatus,
              busyModelId: props.busyModelId,
              downloadPercent: props.downloadPercent,
              handlers: props.handlers,
            })
          : renderNearbyContent(h, {
              mode: props.nearbyMode,
              nearby: props.nearby,
              fastTranslateCached: props.fastTranslateCached,
              cachedLocalLlms: props.cachedLocalLlms,
              whisperCached: props.whisperCached,
              hasVoices: props.cachedVoices.length > 0,
              selectedPacks: props.nearbySelectedPacks,
              queuedFiles: props.nearbyQueuedFiles,
              joinCode: props.nearbyJoinCode,
              copiedCode: props.copiedKey === 'nearby-code',
              handlers: props.handlers,
            }),
  })
}
