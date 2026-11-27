import type { Html } from '@effect/ui/html'
import * as styles from './App.styles.ts'
import { AppMessage, activeLanguagesOf } from './AppModel.ts'
import type { AppModel } from './AppModel.ts'
import { renderHeader, renderShowCardModal, renderThread } from './AppViews.ts'
import { renderComposer } from './ComposerView.ts'
import { renderModelsSheet } from './ModelsSheetView.ts'
import { renderOptionsSheet } from './OptionsSheetView.ts'
import { styled } from './Styled.ts'

const composerHandlers = {
  onNativeChange: (language: AppModel['nativeLanguage']) => AppMessage.ChangedNativeLanguage({ language }),
  onTargetChange: (language: AppModel['targetLanguage']) => AppMessage.ChangedTargetLanguage({ language }),
  onRemoveExtraLanguage: (language: AppModel['targetLanguage']) => AppMessage.RemovedExtraLanguage({ language }),
  onSwap: AppMessage.ClickedSwapLanguages(),
  onPickFiles: (files: ReadonlyArray<File>) => AppMessage.PickedFiles({ files }),
  onRemoveImage: (id: string) => AppMessage.RemovedPendingImage({ id }),
  onDraftChange: (value: string) => AppMessage.UpdatedDraft({ value }),
  onSubmit: AppMessage.SubmittedMessage(),
  onStop: AppMessage.ClickedStopStream(),
  onResetMode: AppMessage.ChangedMode({ mode: 'instant' }),
  onDisableAutoSpeak: AppMessage.ToggledAutoSpeak({ enabled: false }),
  onPressHoldVoice: AppMessage.PressedHoldVoice(),
  onReleaseHoldVoice: AppMessage.ReleasedHoldVoice(),
  onCancelHoldVoice: AppMessage.CancelledHoldVoice(),
} as const

const optionsSheetHandlers = {
  onClose: AppMessage.ClosedOptionsSheet(),
  onOpenModels: AppMessage.OpenedModelsSheet(),
  onAddExtraLanguage: (language: AppModel['targetLanguage']) => AppMessage.AddedExtraLanguage({ language }),
  onRemoveExtraLanguage: (language: AppModel['targetLanguage']) => AppMessage.RemovedExtraLanguage({ language }),
  onModeChange: (mode: AppModel['mode']) => AppMessage.ChangedMode({ mode }),
  onAutoSpeakChange: (enabled: boolean) => AppMessage.ToggledAutoSpeak({ enabled }),
} as const

const modelsSheetHandlers = {
  onClose: AppMessage.ClosedModelsSheet(),
  onDownloadVoice: (language: AppModel['targetLanguage']) => AppMessage.ClickedDownloadVoice({ language }),
  onRemoveVoice: (language: AppModel['targetLanguage']) => AppMessage.ClickedRemoveVoice({ language }),
  onDownloadWhisper: AppMessage.ClickedDownloadWhisper(),
  onRemoveWhisper: AppMessage.ClickedRemoveWhisper(),
  onDownloadTripPack: AppMessage.ClickedDownloadTripPack(),
  onEnableLocalAi: AppMessage.ClickedEnableLocalAi(),
} as const

const headerHandlers = {
  onOpenModels: AppMessage.OpenedModelsSheet(),
  onOpenOptions: AppMessage.OpenedOptionsSheet(),
  onEnableLocalAi: AppMessage.ClickedEnableLocalAi(),
  onClear: AppMessage.ClickedClearChat(),
} as const

export const renderAppShell = (h: Html.H<typeof AppMessage.Type>, model: AppModel) => {
  const activeLanguages = activeLanguagesOf(model)
  const loadedCount =
    activeLanguages.filter((code) => model.cachedVoices.includes(code)).length + (model.whisperCached ? 1 : 0)
  const hasActiveOptions = model.extraTargetLanguages.length > 0 || model.mode === 'deep' || model.autoSpeak

  return styled(h.div, styles.shell()).children(
    styled(h.div, styles.srOnly()).attr('role', 'status').attr('aria-live', 'polite').children(model.announcement),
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
    renderComposer(h, {
      nativeLanguage: model.nativeLanguage,
      targetLanguage: model.targetLanguage,
      extraTargetLanguages: model.extraTargetLanguages,
      cachedVoices: model.cachedVoices,
      mode: model.mode,
      autoSpeak: model.autoSpeak,
      draft: model.draft,
      pendingImages: model.pendingImages,
      isStreaming: model.activeStream !== null,
      voiceSupported: model.voiceSupported,
      voicePhase: model.voicePhase,
      liveTranscript: model.liveTranscript,
      handlers: composerHandlers,
    }),
    model.optionsSheetOpen &&
      renderOptionsSheet(h, {
        nativeLanguage: model.nativeLanguage,
        targetLanguage: model.targetLanguage,
        extraTargetLanguages: model.extraTargetLanguages,
        cachedVoices: model.cachedVoices,
        mode: model.mode,
        autoSpeak: model.autoSpeak,
        handlers: optionsSheetHandlers,
      }),
    model.modelsSheetOpen &&
      renderModelsSheet(h, {
        activeLanguages,
        cachedVoices: model.cachedVoices,
        whisperCached: model.whisperCached,
        localStatus: model.localAiStatus,
        busyModelId: model.busyModelId,
        handlers: modelsSheetHandlers,
      }),
    model.showCard !== null &&
      renderShowCardModal(h, model.showCard, {
        isSpeaking: model.speakingMessageId === model.showCard.messageId,
        onSpeak: (messageId, text, language) => AppMessage.ClickedSpeak({ messageId, text, language }),
        onStopSpeak: AppMessage.ClickedStopSpeak(),
        onClose: AppMessage.ClosedShowCard(),
      }),
  )
}
