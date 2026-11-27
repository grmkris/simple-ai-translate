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
  mode: ChatMode,
  localAiStatus: LocalAiStatus,
  voiceSupported: Schema.Boolean,
  isListening: Schema.Boolean,
  autoSpeak: Schema.Boolean,
  draft: Schema.String,
  pendingImages: Schema.Array(ImageAttachment),
  messages: Schema.Array(ThreadMessage),
  activeStream: Schema.NullOr(ActiveStream),
  speakingMessageId: Schema.NullOr(Schema.String),
  showCardMessageId: Schema.NullOr(Schema.String),
  lastEngine: Schema.NullOr(TtsEngineKind),
  copiedMessageId: Schema.NullOr(Schema.String),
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
  ChangedNativeLanguage: { language: LanguageCode },
  ChangedTargetLanguage: { language: LanguageCode },
  ClickedSwapLanguages: {},
  ChangedMode: { mode: ChatMode },
  ToggledAutoSpeak: { enabled: Schema.Boolean },
  UpdatedDraft: { value: Schema.String },
  SelectedStarterPrompt: { prompt: Schema.String },
  ClickedStartVoice: {},
  ClickedStopVoice: {},
  CompletedVoiceInput: { transcript: Schema.String },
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
  CompletedSpeak: { messageId: Schema.String, engine: TtsEngineKind },
  FailedSpeak: { reason: Schema.String },
  ClickedCopy: { messageId: Schema.String, text: Schema.String },
  CompletedCopy: { messageId: Schema.String },
  ClearedCopyIndicator: {},
  OpenedShowCard: { messageId: Schema.String },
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
