import { DrawerProvider } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { AppMessage, activeLanguagesOf } from './AppModel.ts'
import type { AppModel, SettingsTab } from './AppModel.ts'
import { renderHeader, renderShowCardModal, renderThread } from './AppViews.ts'
import { renderComposer } from './ComposerView.ts'
import { renderLanguagePickerSheet } from './LanguagePickerSheetView.ts'
import { renderSettingsSheet } from './OptionsSheetView.ts'

const composerHandlers = {
  onOpenNativePicker: AppMessage.OpenedLanguagePicker({ slot: 'native' }),
  onOpenTargetPicker: AppMessage.OpenedLanguagePicker({ slot: 'target' }),
  onRemoveExtraLanguage: (language: AppModel['targetLanguage']) => AppMessage.RemovedExtraLanguage({ language }),
  onSwap: AppMessage.ClickedSwapLanguages(),
  onPickFiles: (files: ReadonlyArray<File>) => AppMessage.PickedFiles({ files }),
  onRemoveImage: (id: string) => AppMessage.RemovedPendingImage({ id }),
  onDraftChange: (value: string) => AppMessage.UpdatedDraft({ value }),
  onSubmit: AppMessage.SubmittedMessage(),
  onStop: AppMessage.ClickedStopStream(),
  onResetMode: AppMessage.ChangedMode({ mode: 'instant' }),
  onDisableAutoSpeak: AppMessage.ToggledAutoSpeak({ enabled: false }),
  onEnableVoiceAutoSend: AppMessage.ToggledVoiceAutoSend({ enabled: true }),
  onPressHoldVoice: (x: number, y: number, pointerType: string) =>
    AppMessage.PressedHoldVoice({ x, y, pointerType, at: Date.now() }),
  onReleaseHoldVoice: (x?: number, y?: number) =>
    AppMessage.ReleasedHoldVoice({
      ...(x !== undefined ? { x } : {}),
      ...(y !== undefined ? { y } : {}),
      at: Date.now(),
    }),
  onFinishVoiceAsEdit: AppMessage.FinishedVoiceAsEdit(),
  onCancelHoldVoice: AppMessage.CancelledHoldVoice(),
} as const

const settingsSheetHandlers = {
  onClose: AppMessage.ClosedSettingsSheet(),
  onSelectTab: (tab: SettingsTab) => AppMessage.OpenedSettingsSheet({ tab }),
  onOpenExtraLanguagePicker: AppMessage.OpenedLanguagePicker({ slot: 'extra' }),
  onRemoveExtraLanguage: (language: AppModel['targetLanguage']) => AppMessage.RemovedExtraLanguage({ language }),
  onModeChange: (mode: AppModel['mode']) => AppMessage.ChangedMode({ mode }),
  onAutoSpeakChange: (enabled: boolean) => AppMessage.ToggledAutoSpeak({ enabled }),
  onVoiceAutoSendChange: (enabled: boolean) => AppMessage.ToggledVoiceAutoSend({ enabled }),
  onDownloadVoice: (language: AppModel['targetLanguage']) => AppMessage.ClickedDownloadVoice({ language }),
  onRemoveVoice: (language: AppModel['targetLanguage']) => AppMessage.ClickedRemoveVoice({ language }),
  onDownloadWhisper: AppMessage.ClickedDownloadWhisper(),
  onRemoveWhisper: AppMessage.ClickedRemoveWhisper(),
  onDownloadTripPack: AppMessage.ClickedDownloadTripPack(),
  onEnableLocalAi: AppMessage.ClickedEnableLocalAi(),
} as const

const languagePickerHandlers = {
  onClose: AppMessage.ClosedLanguagePicker(),
  onQueryChange: (query: string) => AppMessage.UpdatedLanguageQuery({ query }),
  onSelect: (language: AppModel['targetLanguage']) => AppMessage.PickedLanguage({ language }),
} as const

const headerHandlers = {
  onOpenSettings: AppMessage.OpenedSettingsSheet({ tab: 'general' }),
  onEnableLocalAi: AppMessage.ClickedEnableLocalAi(),
  onClear: AppMessage.ClickedClearChat(),
} as const

export const renderAppShell = (h: Html.H<typeof AppMessage.Type>, model: AppModel) => {
  const activeLanguages = activeLanguagesOf(model)
  const loadedCount =
    activeLanguages.filter((code) => model.cachedVoices.includes(code)).length + (model.whisperCached ? 1 : 0)
  const hasActiveOptions =
    model.extraTargetLanguages.length > 0 || model.mode === 'deep' || model.autoSpeak || !model.voiceAutoSend

  return DrawerProvider(h, {
    view: (provider) =>
      h.div.class('relative w-full h-dvh overflow-clip').children(
        provider.indentBackground(h.div.class('drawer-indent-bg')),
        provider
          .indent(
            h.div.class('drawer-indent grid grid-rows-[auto_minmax(0,1fr)_auto] w-full h-dvh bg-canvas overflow-clip'),
          )
          .children(
            h.div.class('sr-only').attr('role', 'status').attr('aria-live', 'polite').children(model.announcement),
            renderHeader(h, {
              loadedCount,
              hasActiveOptions,
              localStatus: model.localAiStatus,
              lastEngine: model.lastEngine,
              hasMessages: model.messages.length > 0,
              handlers: headerHandlers,
            }),
            renderThread(h, {
              errorBanner: model.errorBanner,
              nativeLanguage: model.nativeLanguage,
              targetLanguage: model.targetLanguage,
              extraTargetLanguages: model.extraTargetLanguages,
              messages: model.messages,
              speakingMessageId: model.speakingMessageId,
              copiedKey: model.copiedKey,
              onPickStarter: (prompt) => AppMessage.SelectedStarterPrompt({ prompt }),
              onSpeak: (messageId, text, language) => AppMessage.ClickedSpeak({ messageId, text, language }),
              onStopSpeak: AppMessage.ClickedStopSpeak(),
              onCopy: (key, text) => AppMessage.ClickedCopy({ key, text }),
              onShowCard: (target) => AppMessage.OpenedShowCard({ target }),
              onRefine: (prompt) => AppMessage.SelectedStarterPrompt({ prompt }),
            }),
            renderComposer(h, { ...model, isStreaming: model.activeStream !== null, handlers: composerHandlers }),
          ),
        renderSettingsSheet(h, {
          ...model,
          tab: model.settingsTab,
          activeLanguages,
          loadedCount,
          localStatus: model.localAiStatus,
          handlers: settingsSheetHandlers,
        }),
        renderLanguagePickerSheet(h, {
          ...model,
          slot: model.languagePickerSlot,
          query: model.languageQuery,
          handlers: languagePickerHandlers,
        }),
        renderShowCardModal(h, model.showCard, {
          isSpeaking: model.showCard !== null && model.speakingMessageId === model.showCard.messageId,
          onSpeak: (messageId, text, language) => AppMessage.ClickedSpeak({ messageId, text, language }),
          onStopSpeak: AppMessage.ClickedStopSpeak(),
          onClose: AppMessage.ClosedShowCard(),
        }),
      ),
  })
}
