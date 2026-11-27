import { UiSchema } from '@effect/ui'
import {
  ChatMode,
  ChatRequest,
  ImageAttachment,
  LanguageCode,
  TranslationSource,
  type ChatTurn,
} from '@simple-ai-translate/protocol'
import { Schema } from 'effect'
import { LocalAiStatus } from './chat/ChatClient.ts'
import { TtsEngineKind } from './tts/TtsService.ts'
import { VoiceEngineKind } from './voice/SpeechInput.ts'

export const VoicePhase = Schema.Literals(['idle', 'recording', 'transcribing'])
export type VoicePhase = typeof VoicePhase.Type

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
})
export type ThreadMessage = typeof ThreadMessage.Type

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
  liveTranscript: Schema.String,
  lastVoiceEngine: Schema.NullOr(VoiceEngineKind),
  cachedVoices: Schema.Array(LanguageCode),
  whisperCached: Schema.Boolean,
  busyModelId: Schema.NullOr(Schema.String),
  modelsSheetOpen: Schema.Boolean,
  optionsSheetOpen: Schema.Boolean,
  autoSpeak: Schema.Boolean,
  draft: Schema.String,
  pendingImages: Schema.Array(ImageAttachment),
  messages: Schema.Array(ThreadMessage),
  activeStream: Schema.NullOr(ActiveStream),
  speakingMessageId: Schema.NullOr(Schema.String),
  showCard: Schema.NullOr(ShowCardTarget),
  lastEngine: Schema.NullOr(TtsEngineKind),
  copiedKey: Schema.NullOr(Schema.String),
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
  CompletedLoadModelInventory: { cachedVoices: Schema.Array(LanguageCode), whisperCached: Schema.Boolean },
  OpenedModelsSheet: {},
  ClosedModelsSheet: {},
  OpenedOptionsSheet: {},
  ClosedOptionsSheet: {},
  ClickedDownloadVoice: { language: LanguageCode },
  CompletedDownloadVoice: { language: LanguageCode },
  ClickedRemoveVoice: { language: LanguageCode },
  CompletedRemoveVoice: { language: LanguageCode },
  ClickedDownloadWhisper: {},
  CompletedDownloadWhisper: {},
  ClickedRemoveWhisper: {},
  CompletedRemoveWhisper: {},
  ClickedDownloadTripPack: {},
  CompletedDownloadTripPack: { cachedVoices: Schema.Array(LanguageCode), whisperCached: Schema.Boolean },
  FailedModelAction: { reason: Schema.String },
  ChangedNativeLanguage: { language: LanguageCode },
  ChangedTargetLanguage: { language: LanguageCode },
  AddedExtraLanguage: { language: LanguageCode },
  RemovedExtraLanguage: { language: LanguageCode },
  ClickedSwapLanguages: {},
  ChangedMode: { mode: ChatMode },
  ToggledAutoSpeak: { enabled: Schema.Boolean },
  UpdatedDraft: { value: Schema.String },
  SelectedStarterPrompt: { prompt: Schema.String },
  PressedHoldVoice: {},
  ReleasedHoldVoice: {},
  CancelledHoldVoice: {},
  ReceivedLiveTranscript: { text: Schema.String },
  CompletedVoiceTranscription: { transcript: Schema.String, engine: VoiceEngineKind },
  FailedVoiceInput: { reason: Schema.String },
  PickedFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  AttachedImage: { image: ImageAttachment },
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
})

const toHistoryTurns = (messages: ReadonlyArray<ThreadMessage>): ReadonlyArray<ChatTurn> =>
  messages
    .filter((entry) => entry.status === 'done')
    .map((entry) => ({ role: entry.role, text: entry.text, images: [...entry.images] }))

export const updateMessage = (
  messages: ReadonlyArray<ThreadMessage>,
  id: string,
  updater: (message: ThreadMessage) => ThreadMessage,
) => messages.map((message) => (message.id === id ? updater(message) : message))

export const activeLanguagesOf = (
  model: Pick<AppModel, 'nativeLanguage' | 'targetLanguage' | 'extraTargetLanguages'>,
): ReadonlyArray<LanguageCode> => {
  const seen = new Set<LanguageCode>()
  const result: LanguageCode[] = []
  for (const code of [model.nativeLanguage, model.targetLanguage, ...model.extraTargetLanguages]) {
    if (!seen.has(code)) {
      seen.add(code)
      result.push(code)
    }
  }
  return result
}

export const startSubmit = (model: AppModel, overridePrompt?: string) => {
  const text = (overridePrompt ?? model.draft).trim()
  const images = overridePrompt === undefined ? model.pendingImages : []
  if (text.length === 0 && images.length === 0) return null
  const nextSeq = model.sequence + 1
  const userId = `u-${String(nextSeq)}`
  const assistantId = `a-${String(nextSeq)}`
  const userEntry: ThreadMessage = {
    id: userId,
    role: 'user',
    text,
    images: [...images],
    status: 'done',
    model: '',
    source: 'local',
    speakText: '',
    pronunciation: '',
    speakLanguage: model.nativeLanguage,
  }
  const assistantEntry: ThreadMessage = {
    id: assistantId,
    role: 'assistant',
    text: '',
    images: [],
    status: 'streaming',
    model: '',
    source: model.mode === 'instant' && model.localAiStatus === 'ready' ? 'local' : 'cloud',
    speakText: '',
    pronunciation: '',
    speakLanguage: model.targetLanguage,
  }
  const request: ChatRequest = {
    messages: [...toHistoryTurns(model.messages), { role: 'user', text, images: [...images] }],
    nativeLanguage: model.nativeLanguage,
    targetLanguage: model.targetLanguage,
    ...(model.extraTargetLanguages.length > 0 ? { extraTargetLanguages: [...model.extraTargetLanguages] } : {}),
    mode: model.mode,
  }
  return {
    draft: overridePrompt === undefined ? '' : model.draft,
    pendingImages: overridePrompt === undefined ? [] : model.pendingImages,
    messages: [...model.messages, userEntry, assistantEntry],
    activeStream: { streamId: `stream-${String(nextSeq)}`, assistantId, request },
    errorBanner: null,
    sequence: nextSeq,
  }
}
