import type { Html } from '@effect/ui/html'
import { AppMessage } from './AppModel.ts'
import type { AppModel, OfflinePackKind, OnboardingPack, OnboardingStep, SettingsTab } from './AppModel.ts'
import type { LocalLlmId } from './chat/LocalLlmCatalog.ts'
import { activeLanguagesOf, shouldShowOnboarding } from './AppReducers.ts'
import { renderHeader, renderShowCardModal, renderThread } from './AppViews.ts'
import { renderComposer } from './ComposerView.ts'
import { renderLanguagePickerSheet } from './LanguagePickerSheetView.ts'
import { renderSettingsSheet } from './OptionsSheetView.ts'

const composerHandlers = {
  onOpenMicsSheet: AppMessage.OpenedLanguagePicker({ slot: 'mics' }),
  onToggleKeyboard: (open: boolean) => AppMessage.ToggledKeyboard({ open }),
  onPickFiles: (files: ReadonlyArray<File>) => AppMessage.PickedFiles({ files }),
  onRemoveImage: (id: string) => AppMessage.RemovedPendingImage({ id }),
  onDraftChange: (value: string) => AppMessage.UpdatedDraft({ value }),
  onSubmit: AppMessage.SubmittedMessage(),
  onStop: AppMessage.ClickedStopStream(),
  onDisableAutoSpeak: AppMessage.ToggledAutoSpeak({ enabled: false }),
  onEnableVoiceAutoSend: AppMessage.ToggledVoiceAutoSend({ enabled: true }),
  onPressHoldVoice: (language: AppModel['targetLanguage'], x: number, y: number, pointerType: string) =>
    AppMessage.PressedHoldVoice({ language, x, y, pointerType, at: Date.now() }),
  onReleaseHoldVoice: (x?: number, y?: number) =>
    AppMessage.ReleasedHoldVoice({
      ...(x !== undefined ? { x } : {}),
      ...(y !== undefined ? { y } : {}),
      at: Date.now(),
    }),
  onFinishVoiceAsEdit: AppMessage.FinishedVoiceAsEdit(),
  onFinishVoiceAsDraft: AppMessage.FinishedVoiceAsDraft(),
  onCancelHoldVoice: AppMessage.CancelledHoldVoice(),
} as const

const settingsSheetHandlers = {
  onClose: AppMessage.ClosedSettingsSheet(),
  onSelectTab: (tab: SettingsTab) => AppMessage.OpenedSettingsSheet({ tab }),
  onOpenExtraLanguagePicker: AppMessage.OpenedLanguagePicker({ slot: 'mics' }),
  onRemoveExtraLanguage: (language: AppModel['targetLanguage']) => AppMessage.RemovedExtraLanguage({ language }),
  onAutoSpeakChange: (enabled: boolean) => AppMessage.ToggledAutoSpeak({ enabled }),
  onVoiceAutoSendChange: (enabled: boolean) => AppMessage.ToggledVoiceAutoSend({ enabled }),
  onDownloadVoice: (language: AppModel['targetLanguage']) => AppMessage.ClickedDownloadVoice({ language }),
  onRemoveVoice: (language: AppModel['targetLanguage']) => AppMessage.ClickedRemoveVoice({ language }),
  onDownloadPack: (pack: OfflinePackKind) => AppMessage.ClickedDownloadPack({ pack }),
  onRemovePack: (pack: OfflinePackKind) => AppMessage.ClickedRemovePack({ pack }),
  onSelectLocalLlm: (modelId: LocalLlmId) => AppMessage.SelectedLocalLlm({ modelId }),
  onDownloadTripPack: AppMessage.ClickedDownloadTripPack(),
  onEnableLocalAi: AppMessage.ClickedEnableLocalAi(),
} as const

const languagePickerHandlers = {
  onClose: AppMessage.ClosedLanguagePicker(),
  onQueryChange: (query: string) => AppMessage.UpdatedLanguageQuery({ query }),
  onSelect: (language: AppModel['targetLanguage']) => AppMessage.PickedLanguage({ language }),
  onToggleMic: (language: AppModel['targetLanguage']) => AppMessage.ToggledMicLanguage({ language }),
} as const

const headerHandlers = {
  onOpenSettings: AppMessage.OpenedSettingsSheet({ tab: 'general' }),
  onClear: AppMessage.ClickedClearChat(),
} as const

const onboardingHandlers = {
  onPickNative: AppMessage.OpenedLanguagePicker({ slot: 'native' }),
  onPickTarget: AppMessage.OpenedLanguagePicker({ slot: 'target' }),
  onSwapLanguages: AppMessage.ClickedSwapLanguages(),
  onNextStep: (step: OnboardingStep) => AppMessage.SetOnboardingStep({ step }),
  onSelectPack: (pack: OnboardingPack) => AppMessage.SelectedOnboardingPack({ pack }),
  onDownloadPack: (pack: OnboardingPack) => AppMessage.ClickedDownloadPack({ pack }),
  onDownloadWhisper: AppMessage.ClickedDownloadPack({ pack: 'whisper' }),
  onEnableChromeAi: AppMessage.ClickedEnableLocalAi(),
  onDismiss: AppMessage.DismissedOnboarding(),
} as const

const buildOnboardingProps = (model: AppModel, activeLanguages: ReadonlyArray<AppModel['targetLanguage']>) =>
  shouldShowOnboarding(model)
    ? {
        step: model.onboardingStep,
        selectedPack: model.onboardingPack,
        nativeLanguage: model.nativeLanguage,
        targetLanguage: model.targetLanguage,
        activeLanguages,
        localStatus: model.localAiStatus,
        whisperCached: model.whisperCached,
        busyModelId: model.busyModelId,
        downloadPercent: model.downloadPercent,
        handlers: onboardingHandlers,
      }
    : null

export const renderAppShell = (h: Html.H<typeof AppMessage.Type>, model: AppModel) => {
  const activeLanguages = activeLanguagesOf(model)
  const loadedCount =
    activeLanguages.filter((code) => model.cachedVoices.includes(code)).length +
    (model.whisperCached ? 1 : 0) +
    (model.fastTranslateCached ? 1 : 0) +
    model.cachedLocalLlms.length
  const hasActiveOptions = model.autoSpeak || !model.voiceAutoSend

  return h.div
    .class(
      'fixed inset-0 grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] w-full h-full bg-canvas overflow-clip',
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
        canDownloadOfflineLlm:
          model.localAiStatus !== 'ready' && !model.fastTranslateCached && model.cachedLocalLlms.length === 0,
        downloadingOfflineLlm: model.busyModelId === 'pack:fast-translate',
        downloadPercent: model.downloadPercent,
        onboarding: buildOnboardingProps(model, activeLanguages),
        onPickStarter: (prompt) => AppMessage.SelectedStarterPrompt({ prompt }),
        onSpeak: (messageId, text, language) => AppMessage.ClickedSpeak({ messageId, text, language }),
        onStopSpeak: AppMessage.ClickedStopSpeak(),
        onCopy: (key, text) => AppMessage.ClickedCopy({ key, text }),
        onShowCard: (target) => AppMessage.OpenedShowCard({ target }),
        onRefine: (prompt) => AppMessage.SelectedStarterPrompt({ prompt, intent: 'draft' }),
        onLiteralTranslate: (text, fromLanguage) => AppMessage.ClickedLiteralTranslate({ text, fromLanguage }),
        onDownloadOfflineLlm: AppMessage.ClickedDownloadPack({ pack: 'fast-translate' }),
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
        localStatus: model.localAiStatus,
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
