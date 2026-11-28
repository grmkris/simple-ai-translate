import { UiSchema } from '@effect/ui'
import {
  ChatIntent,
  ChatMode,
  ChatRequest,
  ImageAttachment,
  LanguageCode,
  TranslationSource,
} from '@simple-ai-translate/protocol'
import { Schema } from 'effect'
import { LocalAiStatus } from './chat/ChatClient.ts'
import { DEFAULT_LOCAL_LLM_ID, LocalLlmId } from './chat/LocalLlmCatalog.ts'
import { SharePackId } from './share/ModelPacker.ts'
import { INITIAL_NEARBY_SNAPSHOT, NearbyRole, NearbySnapshot, QueuedShareFile } from './share/WebRtcShare.ts'
import { TtsEngineKind } from './tts/TtsService.ts'
import { VoiceEngineKind } from './voice/SpeechInput.ts'

export const VoicePhase = Schema.Literals(['idle', 'recording', 'transcribing'])
export type VoicePhase = typeof VoicePhase.Type

export const VoiceReleaseMode = Schema.Literals(['send', 'draft', 'edit', 'cancel'])
export type VoiceReleaseMode = typeof VoiceReleaseMode.Type

export const OfflinePackKind = Schema.Literals([
  'fast-translate',
  'whisper',
  'gemma-3-270m',
  'qwen3-0.6b',
  'gemma-3-1b',
  'gemma-4-e2b',
])
export type OfflinePackKind = typeof OfflinePackKind.Type

export const SettingsTab = Schema.Literals(['general', 'models', 'nearby'])
export type SettingsTab = typeof SettingsTab.Type

export const LanguagePickerSlot = Schema.Literals(['native', 'target', 'extra', 'mics'])
export type LanguagePickerSlot = typeof LanguagePickerSlot.Type

const PointerPoint = Schema.Struct({
  x: Schema.Number,
  y: Schema.Number,
})

export const ShowCardTarget = Schema.Struct({
  messageId: Schema.String,
  text: Schema.String,
  pronunciation: Schema.String,
  language: LanguageCode,
})
export type ShowCardTarget = typeof ShowCardTarget.Type

export const ThreadMessage = Schema.Struct({
  id: Schema.String,
  role: Schema.Literals(['user', 'assistant']),
  text: Schema.String,
  images: Schema.Array(ImageAttachment),
  status: Schema.Literals(['done', 'streaming', 'error']),
  model: Schema.String,
  source: TranslationSource,
  speakText: Schema.String,
  pronunciation: Schema.String,
  speakLanguage: LanguageCode,
  intent: Schema.optionalKey(ChatIntent),
  incoming: Schema.optionalKey(Schema.Boolean),
  sourcePrompt: Schema.optionalKey(Schema.String),
})
export type ThreadMessage = typeof ThreadMessage.Type

export const PersistedSession = Schema.Struct({
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: Schema.Array(LanguageCode),
  mode: ChatMode,
  autoSpeak: Schema.Boolean,
  voiceAutoSend: Schema.Boolean,
  selectedLocalLlm: Schema.optionalKey(LocalLlmId),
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
  mode: ChatMode,
  localAiStatus: LocalAiStatus,
  voiceSupported: Schema.Boolean,
  voicePhase: VoicePhase,
  activeVoiceLanguage: Schema.NullOr(LanguageCode),
  voiceAutoSend: Schema.Boolean,
  voiceHandsFree: Schema.Boolean,
  voicePointerType: Schema.String,
  voicePressAt: Schema.Number,
  voicePressOrigin: Schema.NullOr(PointerPoint),
  voiceReleaseMode: VoiceReleaseMode,
  swapFlipped: Schema.Boolean,
  keyboardOpen: Schema.Boolean,
  liveTranscript: Schema.String,
  lastVoiceEngine: Schema.NullOr(VoiceEngineKind),
  cachedVoices: Schema.Array(LanguageCode),
  whisperCached: Schema.Boolean,
  fastTranslateCached: Schema.Boolean,
  cachedLocalLlms: Schema.Array(LocalLlmId),
  selectedLocalLlm: LocalLlmId,
  busyModelId: Schema.NullOr(Schema.String),
  downloadPercent: Schema.NullOr(Schema.Number),
  settingsTab: Schema.NullOr(SettingsTab),
  languagePickerSlot: Schema.NullOr(LanguagePickerSlot),
  languageQuery: Schema.String,
  autoSpeak: Schema.Boolean,
  draft: Schema.String,
  pendingImages: Schema.Array(ImageAttachment),
  messages: Schema.Array(ThreadMessage),
  activeStream: Schema.NullOr(ActiveStream),
  speakingMessageId: Schema.NullOr(Schema.String),
  showCard: Schema.NullOr(ShowCardTarget),
  lastEngine: Schema.NullOr(TtsEngineKind),
  copiedKey: Schema.NullOr(Schema.String),
  nearby: NearbySnapshot,
  nearbyMode: NearbyRole,
  nearbySelectedPacks: Schema.Array(SharePackId),
  nearbyQueuedFiles: Schema.Array(QueuedShareFile),
  nearbyJoinCode: Schema.String,
  announcement: Schema.String,
  errorBanner: Schema.NullOr(Schema.String),
  sequence: Schema.Int,
})
export type AppModel = typeof AppModel.Type

export const AppMessage = UiSchema.TaggedEnum({
  CompletedCheckLocalAi: { status: LocalAiStatus },
  ClickedEnableLocalAi: {},
  CompletedEnableLocalAi: { status: LocalAiStatus },
  CompletedCheckVoice: { supported: Schema.Boolean },
  CompletedLoadModelInventory: {
    cachedVoices: Schema.Array(LanguageCode),
    whisperCached: Schema.Boolean,
    fastTranslateCached: Schema.Boolean,
    cachedLocalLlms: Schema.Array(LocalLlmId),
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
  ClickedDownloadVoice: { language: LanguageCode },
  CompletedDownloadVoice: { language: LanguageCode },
  ClickedRemoveVoice: { language: LanguageCode },
  CompletedRemoveVoice: { language: LanguageCode },
  ClickedDownloadPack: { pack: OfflinePackKind },
  CompletedDownloadPack: { pack: OfflinePackKind },
  ClickedRemovePack: { pack: OfflinePackKind },
  CompletedRemovePack: { pack: OfflinePackKind },
  SelectedLocalLlm: { modelId: LocalLlmId },
  ReceivedDownloadProgress: { percent: Schema.Number },
  ClickedDownloadTripPack: {},
  CompletedDownloadTripPack: {
    cachedVoices: Schema.Array(LanguageCode),
    whisperCached: Schema.Boolean,
    fastTranslateCached: Schema.Boolean,
    cachedLocalLlms: Schema.Array(LocalLlmId),
  },
  FailedModelAction: { reason: Schema.String },
  RemovedExtraLanguage: { language: LanguageCode },
  ClickedSwapLanguages: {},
  ToggledAutoSpeak: { enabled: Schema.Boolean },
  ToggledVoiceAutoSend: { enabled: Schema.Boolean },
  UpdatedDraft: { value: Schema.String },
  SelectedStarterPrompt: { prompt: Schema.String, intent: Schema.optionalKey(ChatIntent) },
  ClickedLiteralTranslate: { text: Schema.String, fromLanguage: LanguageCode },
  PressedHoldVoice: {
    x: Schema.Number,
    y: Schema.Number,
    language: Schema.optionalKey(LanguageCode),
    pointerType: Schema.optionalKey(Schema.String),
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
  FinishedVoiceAsDraft: {},
  CancelledHoldVoice: {},
  ReceivedLiveTranscript: { text: Schema.String },
  CompletedVoiceTranscription: { transcript: Schema.String, engine: VoiceEngineKind },
  FailedVoiceInput: { reason: Schema.String },
  PickedFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  AttachedImage: { image: ImageAttachment },
  AttachedTextFile: { name: Schema.String, text: Schema.String },
  FailedAttachImage: { reason: Schema.String },
  RemovedPendingImage: { id: Schema.String },
  SubmittedMessage: {},
  ClickedStopStream: {},
  ClickedClearChat: {},
  ReceivedStreamDelta: { assistantId: Schema.String, text: Schema.String },
  CompletedStream: {
    assistantId: Schema.String,
    model: Schema.String,
    source: TranslationSource,
    speakText: Schema.String,
    pronunciation: Schema.String,
    speakLanguage: LanguageCode,
  },
  FailedStream: { assistantId: Schema.String, message: Schema.String },
  ClickedSpeak: { messageId: Schema.String, text: Schema.String, language: LanguageCode },
  ClickedStopSpeak: {},
  CompletedSpeak: { messageId: Schema.String, language: LanguageCode, engine: TtsEngineKind },
  FailedSpeak: { reason: Schema.String },
  ClickedCopy: { key: Schema.String, text: Schema.String },
  CompletedCopy: { key: Schema.String },
  ClearedCopyIndicator: {},
  OpenedShowCard: { target: ShowCardTarget },
  ClosedShowCard: {},
  CompletedCheckShareLink: { code: Schema.NullOr(Schema.String) },
  SelectedNearbyMode: { mode: NearbyRole },
  ToggledNearbyPack: { pack: SharePackId },
  PickedNearbyFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  RemovedNearbyFile: { id: Schema.String },
  UpdatedNearbyQueuedFiles: { files: Schema.Array(QueuedShareFile) },
  ClickedStartNearbySend: {},
  UpdatedNearbyJoinCode: { code: Schema.String },
  ClickedStartNearbyReceive: {},
  ClickedCancelNearby: {},
  ReceivedNearbyUpdate: { snapshot: NearbySnapshot },
  ClickedTranslateNearbyFile: { id: Schema.String },
})

export const INITIAL_APP_MODEL: AppModel = {
  nativeLanguage: 'en',
  targetLanguage: 'es',
  extraTargetLanguages: [],
  mode: 'instant',
  localAiStatus: 'checking',
  voiceSupported: false,
  voicePhase: 'idle',
  activeVoiceLanguage: null,
  voiceAutoSend: true,
  voiceHandsFree: false,
  voicePointerType: '',
  voicePressAt: 0,
  voicePressOrigin: null,
  voiceReleaseMode: 'send',
  swapFlipped: false,
  keyboardOpen: false,
  liveTranscript: '',
  lastVoiceEngine: null,
  cachedVoices: [],
  whisperCached: false,
  fastTranslateCached: false,
  cachedLocalLlms: [],
  selectedLocalLlm: DEFAULT_LOCAL_LLM_ID,
  busyModelId: null,
  downloadPercent: null,
  settingsTab: null,
  languagePickerSlot: null,
  languageQuery: '',
  autoSpeak: false,
  draft: '',
  pendingImages: [],
  messages: [],
  activeStream: null,
  speakingMessageId: null,
  showCard: null,
  lastEngine: null,
  copiedKey: null,
  nearby: INITIAL_NEARBY_SNAPSHOT,
  nearbyMode: 'send',
  nearbySelectedPacks: ['fast-translate', 'whisper', 'voices'],
  nearbyQueuedFiles: [],
  nearbyJoinCode: '',
  announcement: '',
  errorBanner: null,
  sequence: 0,
}
