import type { Html } from '@effect/ui/html'
import { AppMessage } from './AppModel.ts'
import type { AppModel, OfflinePackKind, OnboardingStep, SettingsTab } from './AppModel.ts'
import { activeLanguagesOf, shouldShowOnboarding } from './AppReducers.ts'
import { renderHeader, renderShowCardModal, renderThread } from './AppViews.ts'
import { renderComposer } from './ComposerView.ts'
import { renderLanguagePickerSheet } from './LanguagePickerSheetView.ts'
import { renderOnboardingScreen } from './OnboardingView.ts'
import { renderSettingsSheet } from './OptionsSheetView.ts'

const composerHandlers = {
  onOpenMicsSheet: AppMessage.OpenedLanguagePicker({ slot: 'mics' }),
  onToggleKeyboard: (open: boolean) => AppMessage.ToggledKeyboard({ open }),
  onDraftChange: (value: string) => AppMessage.UpdatedDraft({ value }),
  onSubmit: AppMessage.SubmittedMessage(),
  onStop: AppMessage.ClickedStopStream(),
  onDisableAutoSpeak: AppMessage.ToggledAutoSpeak({ enabled: false }),
  onEnableVoiceAutoSend: AppMessage.ToggledVoiceAutoSend({ enabled: true }),
  onPressHoldVoice: (language: AppModel['targetLanguage'], x: number, y: number) =>
    AppMessage.PressedHoldVoice({ language, x, y, at: Date.now() }),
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
  onOpenExtraLanguagePicker: AppMessage.OpenedLanguagePicker({ slot: 'mics' }),
  onToggleLanguage: (language: AppModel['targetLanguage']) => AppMessage.ToggledMicLanguage({ language }),
  onAutoSpeakChange: (enabled: boolean) => AppMessage.ToggledAutoSpeak({ enabled }),
  onVoiceAutoSendChange: (enabled: boolean) => AppMessage.ToggledVoiceAutoSend({ enabled }),
  onDownloadPack: (pack: OfflinePackKind) => AppMessage.ClickedDownloadPack({ pack }),
  onRemovePack: (pack: OfflinePackKind) => AppMessage.ClickedRemovePack({ pack }),
} as const

const languagePickerHandlers = {
  onClose: AppMessage.ClosedLanguagePicker(),
  onQueryChange: (query: string) => AppMessage.UpdatedLanguageQuery({ query }),
  onSelect: (language: AppModel['targetLanguage']) => AppMessage.PickedLanguage({ language }),
  onToggleMic: (language: AppModel['targetLanguage']) => AppMessage.ToggledMicLanguage({ language }),
  onStartReplace: (slot: 'native' | 'target') => AppMessage.OpenedLanguagePicker({ slot }),
} as const

const headerHandlers = {
  onOpenSettings: AppMessage.OpenedSettingsSheet({ tab: 'general' }),
  onClear: AppMessage.ClickedClearChat(),
} as const

const onboardingHandlers = {
  onAddLanguage: AppMessage.OpenedLanguagePicker({ slot: 'mics' }),
  onReplaceLanguage: (slot: 'native' | 'target') => AppMessage.OpenedLanguagePicker({ slot }),
  onRemoveLanguage: (language: AppModel['targetLanguage']) => AppMessage.ToggledMicLanguage({ language }),
  onSetStep: (step: OnboardingStep) => AppMessage.SetOnboardingStep({ step }),
  onDownloadTranslator: AppMessage.ClickedDownloadPack({ pack: 'translator' }),
} as const

const renderOnboardingShell = (
  h: Html.H<typeof AppMessage.Type>,
  model: AppModel,
  activeLanguages: ReadonlyArray<AppModel['targetLanguage']>,
) =>
  h.div.class('fixed inset-0 flex flex-col w-full h-full bg-canvas overflow-clip').children(
    h.div.class('sr-only').attr('role', 'status').attr('aria-live', 'polite').children(model.announcement),
    renderOnboardingScreen(h, {
      step: model.onboardingStep,
      resumableTranslatorBytes: model.resumableTranslatorBytes,
      activeLanguages,
      busyModelId: model.busyModelId,
      downloadProgress: model.downloadProgress,
      errorBanner: model.errorBanner,
      handlers: onboardingHandlers,
    }),
    renderLanguagePickerSheet(h, {
      ...model,
      activeLanguages,
      slot: model.languagePickerSlot,
      query: model.languageQuery,
      handlers: languagePickerHandlers,
    }),
  )

export const renderAppShell = (h: Html.H<typeof AppMessage.Type>, model: AppModel) => {
  const activeLanguages = activeLanguagesOf(model)
  if (shouldShowOnboarding(model)) return renderOnboardingShell(h, model, activeLanguages)

  const loadedCount = (model.translatorCached ? 1 : 0) + (model.whisperCached ? 1 : 0)
  const hasActiveOptions = model.autoSpeak || !model.voiceAutoSend

  return h.div
    .class(
      'fixed inset-0 grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] w-full h-full bg-canvas overflow-clip app-enter',
    )
    .children(
      h.div.class('sr-only').attr('role', 'status').attr('aria-live', 'polite').children(model.announcement),
      renderHeader(h, {
        loadedCount,
        hasActiveOptions,
        hasMessages: model.messages.length > 0,
        handlers: headerHandlers,
      }),
      renderThread(h, {
        errorBanner: model.errorBanner,
        activeLanguages,
        targetLanguage: model.targetLanguage,
        messages: model.messages,
        speakingMessageId: model.speakingMessageId,
        copiedKey: model.copiedKey,
        canDownloadTranslator: !model.translatorCached,
        downloadingTranslator: model.busyModelId === 'pack:translator',
        canDownloadWhisper: !model.whisperCached,
        downloadingWhisper: model.busyModelId === 'pack:whisper',
        downloadProgress: model.downloadProgress,
        onPickStarter: (prompt) => AppMessage.SelectedStarterPrompt({ prompt }),
        onSpeak: (messageId, text, language) => AppMessage.ClickedSpeak({ messageId, text, language }),
        onStopSpeak: AppMessage.ClickedStopSpeak(),
        onCopy: (key, text) => AppMessage.ClickedCopy({ key, text }),
        onShowCard: (target) => AppMessage.OpenedShowCard({ target }),
        onDownloadTranslator: AppMessage.ClickedDownloadPack({ pack: 'translator' }),
        onDownloadWhisper: AppMessage.ClickedDownloadPack({ pack: 'whisper' }),
      }),
      renderComposer(h, {
        ...model,
        activeLanguages,
        isStreaming: model.activeStream !== null,
        handlers: composerHandlers,
      }),
      renderSettingsSheet(h, {
        ...model,
        tab: model.settingsTab,
        activeLanguages,
        loadedCount,
        handlers: settingsSheetHandlers,
      }),
      renderLanguagePickerSheet(h, {
        ...model,
        activeLanguages,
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
    )
}
