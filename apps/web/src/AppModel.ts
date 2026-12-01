import { UiSchema } from '@effect/ui'
import { ChatRequest, LanguageCode } from '@simple-ai-translate/protocol'
import { Schema } from 'effect'
import { VoiceEngineKind } from './voice/SpeechInput.ts'
import { DownloadProgress } from './workers/webgpu.ts'

export const VoicePhase = Schema.Literals(['idle', 'recording', 'transcribing'])
export type VoicePhase = typeof VoicePhase.Type

export const VoiceReleaseMode = Schema.Literals(['send', 'edit', 'cancel'])
export type VoiceReleaseMode = typeof VoiceReleaseMode.Type

export const OfflinePackKind = Schema.Literals(['translator', 'whisper'])
export type OfflinePackKind = typeof OfflinePackKind.Type

export const SettingsTab = Schema.Literals(['general', 'models'])
export type SettingsTab = typeof SettingsTab.Type

export const LanguagePickerSlot = Schema.Literals(['native', 'target', 'extra', 'mics'])
export type LanguagePickerSlot = typeof LanguagePickerSlot.Type

export const OnboardingStep = Schema.Literals(['welcome', 'download'])
export type OnboardingStep = typeof OnboardingStep.Type

const PointerPoint = Schema.Struct({
  x: Schema.Number,
  y: Schema.Number,
})

export const ShowCardTarget = Schema.Struct({
  messageId: Schema.String,
  text: Schema.String,
  language: LanguageCode,
})
export type ShowCardTarget = typeof ShowCardTarget.Type

export const ThreadMessage = Schema.Struct({
  id: Schema.String,
  role: Schema.Literals(['user', 'assistant']),
  text: Schema.String,
  status: Schema.Literals(['done', 'streaming', 'error']),
  model: Schema.String,
  speakText: Schema.String,
  speakLanguage: LanguageCode,
  incoming: Schema.optionalKey(Schema.Boolean),
})
export type ThreadMessage = typeof ThreadMessage.Type

export const PersistedSession = Schema.Struct({
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: Schema.Array(LanguageCode),
  autoSpeak: Schema.Boolean,
  voiceAutoSend: Schema.Boolean,
  onboardingDismissed: Schema.optionalKey(Schema.Boolean),
  messages: Schema.Array(ThreadMessage),
  sequence: Schema.Int,
})
export type PersistedSession = typeof PersistedSession.Type

const ActiveStream = Schema.Struct({
  streamId: Schema.String,
  assistantId: Schema.String,
  request: ChatRequest,
})

export const AppModel = Schema.Struct({
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: Schema.Array(LanguageCode),
  voiceSupported: Schema.Boolean,
  voicePhase: VoicePhase,
  activeVoiceLanguage: Schema.NullOr(LanguageCode),
  voiceAutoSend: Schema.Boolean,
  voiceHandsFree: Schema.Boolean,
  voicePressAt: Schema.Number,
  voicePressOrigin: Schema.NullOr(PointerPoint),
  voiceReleaseMode: VoiceReleaseMode,
  keyboardOpen: Schema.Boolean,
  liveTranscript: Schema.String,
  lastVoiceEngine: Schema.NullOr(VoiceEngineKind),
  translatorCached: Schema.Boolean,
  whisperCached: Schema.Boolean,
  resumableTranslatorBytes: Schema.Number,
  inventoryLoaded: Schema.Boolean,
  historyLoaded: Schema.Boolean,
  onboardingDismissed: Schema.Boolean,
  onboardingStep: OnboardingStep,
  busyModelId: Schema.NullOr(Schema.String),
  downloadProgress: Schema.NullOr(DownloadProgress),
  settingsTab: Schema.NullOr(SettingsTab),
  languagePickerSlot: Schema.NullOr(LanguagePickerSlot),
  languageQuery: Schema.String,
  autoSpeak: Schema.Boolean,
  draft: Schema.String,
  messages: Schema.Array(ThreadMessage),
  activeStream: Schema.NullOr(ActiveStream),
  speakingMessageId: Schema.NullOr(Schema.String),
  showCard: Schema.NullOr(ShowCardTarget),
  copiedKey: Schema.NullOr(Schema.String),
  announcement: Schema.String,
  errorBanner: Schema.NullOr(Schema.String),
  sequence: Schema.Int,
})
export type AppModel = typeof AppModel.Type

export const AppMessage = UiSchema.TaggedEnum({
  CompletedCheckVoice: { supported: Schema.Boolean },
  CompletedLoadModelInventory: {
    translatorCached: Schema.Boolean,
    whisperCached: Schema.Boolean,
    resumableTranslatorBytes: Schema.Number,
  },
  CompletedLoadHistory: { session: Schema.NullOr(PersistedSession) },
  OpenedSettingsSheet: { tab: SettingsTab },
  ClosedSettingsSheet: {},
  OpenedLanguagePicker: { slot: LanguagePickerSlot },
  UpdatedLanguageQuery: { query: Schema.String },
  PickedLanguage: { language: LanguageCode },
  ToggledMicLanguage: { language: LanguageCode },
  ClosedLanguagePicker: {},
  ToggledKeyboard: { open: Schema.Boolean },
  ClickedDownloadPack: { pack: OfflinePackKind },
  CompletedDownloadPack: { pack: OfflinePackKind },
  ClickedRemovePack: { pack: OfflinePackKind },
  CompletedRemovePack: { pack: OfflinePackKind },
  ReceivedDownloadProgress: { progress: DownloadProgress },
  FailedModelAction: { reason: Schema.String },
  RemovedExtraLanguage: { language: LanguageCode },
  ClickedSwapLanguages: {},
  ToggledAutoSpeak: { enabled: Schema.Boolean },
  ToggledVoiceAutoSend: { enabled: Schema.Boolean },
  UpdatedDraft: { value: Schema.String },
  SelectedStarterPrompt: { prompt: Schema.String },
  PressedHoldVoice: {
    x: Schema.Number,
    y: Schema.Number,
    language: Schema.optionalKey(LanguageCode),
    at: Schema.optionalKey(Schema.Number),
  },
  MovedHoldVoice: { x: Schema.Number, y: Schema.Number },
  ReleasedHoldVoice: {
    x: Schema.optionalKey(Schema.Number),
    y: Schema.optionalKey(Schema.Number),
    at: Schema.optionalKey(Schema.Number),
  },
  ToggledHandsFreeVoice: {},
  FinishedVoiceAsEdit: {},
  CancelledHoldVoice: {},
  ReceivedLiveTranscript: { text: Schema.String },
  CompletedVoiceTranscription: { transcript: Schema.String, engine: VoiceEngineKind },
  FailedVoiceInput: { reason: Schema.String },
  SubmittedMessage: {},
  ClickedStopStream: {},
  ClickedClearChat: {},
  ReceivedStreamDelta: { assistantId: Schema.String, text: Schema.String },
  CompletedStream: {
    assistantId: Schema.String,
    model: Schema.String,
    speakText: Schema.String,
    speakLanguage: LanguageCode,
  },
  FailedStream: { assistantId: Schema.String, message: Schema.String },
  ClickedSpeak: { messageId: Schema.String, text: Schema.String, language: LanguageCode },
  ClickedStopSpeak: {},
  CompletedSpeak: { messageId: Schema.String },
  FailedSpeak: { reason: Schema.String },
  ClickedCopy: { key: Schema.String, text: Schema.String },
  CompletedCopy: { key: Schema.String },
  ClearedCopyIndicator: {},
  OpenedShowCard: { target: ShowCardTarget },
  ClosedShowCard: {},
  SetOnboardingStep: { step: OnboardingStep },
})

export const INITIAL_APP_MODEL: AppModel = {
  nativeLanguage: 'en',
  targetLanguage: 'es',
  extraTargetLanguages: [],
  voiceSupported: false,
  voicePhase: 'idle',
  activeVoiceLanguage: null,
  voiceAutoSend: true,
  voiceHandsFree: false,
  voicePressAt: 0,
  voicePressOrigin: null,
  voiceReleaseMode: 'send',
  keyboardOpen: false,
  liveTranscript: '',
  lastVoiceEngine: null,
  translatorCached: false,
  whisperCached: false,
  resumableTranslatorBytes: 0,
  inventoryLoaded: false,
  historyLoaded: false,
  onboardingDismissed: false,
  onboardingStep: 'welcome',
  busyModelId: null,
  downloadProgress: null,
  settingsTab: null,
  languagePickerSlot: null,
  languageQuery: '',
  autoSpeak: false,
  draft: '',
  messages: [],
  activeStream: null,
  speakingMessageId: null,
  showCard: null,
  copiedKey: null,
  announcement: '',
  errorBanner: null,
  sequence: 0,
}
