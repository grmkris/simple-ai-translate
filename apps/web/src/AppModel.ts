import { UiSchema } from '@effect/ui'
import {
  ChatMode,
  ChatRequest,
  ImageAttachment,
  LANGUAGE_LABELS,
  LanguageCode,
  MAX_EXTRA_TARGET_LANGUAGES,
  MAX_IMAGES_PER_MESSAGE,
  MAX_MESSAGE_CHARS,
  TranslationSource,
  type ChatTurn,
} from '@simple-ai-translate/protocol'
import { Schema } from 'effect'
import { LocalAiStatus } from './chat/ChatClient.ts'
import { TtsEngineKind } from './tts/TtsService.ts'
import { VoiceEngineKind } from './voice/SpeechInput.ts'

export const VoicePhase = Schema.Literals(['idle', 'recording', 'transcribing'])
export type VoicePhase = typeof VoicePhase.Type

export const VoiceReleaseMode = Schema.Literals(['send', 'edit', 'cancel'])
export type VoiceReleaseMode = typeof VoiceReleaseMode.Type

export const SettingsTab = Schema.Literals(['general', 'models'])
export type SettingsTab = typeof SettingsTab.Type

export const LanguagePickerSlot = Schema.Literals(['native', 'target', 'extra'])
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
})
export type ThreadMessage = typeof ThreadMessage.Type

export const PersistedSession = Schema.Struct({
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: Schema.Array(LanguageCode),
  mode: ChatMode,
  autoSpeak: Schema.Boolean,
  voiceAutoSend: Schema.Boolean,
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
  voiceAutoSend: Schema.Boolean,
  voiceHandsFree: Schema.Boolean,
  voicePointerType: Schema.String,
  voicePressAt: Schema.Number,
  voicePressOrigin: Schema.NullOr(PointerPoint),
  voiceReleaseMode: VoiceReleaseMode,
  swapFlipped: Schema.Boolean,
  liveTranscript: Schema.String,
  lastVoiceEngine: Schema.NullOr(VoiceEngineKind),
  cachedVoices: Schema.Array(LanguageCode),
  whisperCached: Schema.Boolean,
  busyModelId: Schema.NullOr(Schema.String),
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
  CompletedLoadHistory: { session: Schema.NullOr(PersistedSession) },
  OpenedSettingsSheet: { tab: SettingsTab },
  ClosedSettingsSheet: {},
  OpenedLanguagePicker: { slot: LanguagePickerSlot },
  UpdatedLanguageQuery: { query: Schema.String },
  PickedLanguage: { language: LanguageCode },
  ClosedLanguagePicker: {},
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
  ToggledVoiceAutoSend: { enabled: Schema.Boolean },
  UpdatedDraft: { value: Schema.String },
  SelectedStarterPrompt: { prompt: Schema.String },
  PressedHoldVoice: {
    x: Schema.Number,
    y: Schema.Number,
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
})

export const INITIAL_APP_MODEL: AppModel = {
  nativeLanguage: 'en',
  targetLanguage: 'es',
  extraTargetLanguages: [],
  mode: 'instant',
  localAiStatus: 'checking',
  voiceSupported: false,
  voicePhase: 'idle',
  voiceAutoSend: true,
  voiceHandsFree: false,
  voicePointerType: '',
  voicePressAt: 0,
  voicePressOrigin: null,
  voiceReleaseMode: 'send',
  swapFlipped: false,
  liveTranscript: '',
  lastVoiceEngine: null,
  cachedVoices: [],
  whisperCached: false,
  busyModelId: null,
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
  announcement: '',
  errorBanner: null,
  sequence: 0,
}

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

export const appendDraftText = (currentDraft: string, addition: string, separator = ' '): string => {
  const existing = currentDraft.trim()
  const clean = addition.trim()
  if (clean.length === 0) return currentDraft
  const combined = existing.length > 0 ? `${existing}${separator}${clean}` : clean
  return combined.slice(0, MAX_MESSAGE_CHARS)
}

export const selectAttachableFiles = (files: ReadonlyArray<File>, currentImageCount: number): ReadonlyArray<File> => {
  let imageBudget = Math.max(0, MAX_IMAGES_PER_MESSAGE - currentImageCount)
  const selected: File[] = []
  for (const file of files) {
    if (file.type.startsWith('image/')) {
      if (imageBudget <= 0) continue
      imageBudget -= 1
    }
    selected.push(file)
  }
  return selected
}

export const applyPickedLanguage = (
  model: AppModel,
  language: LanguageCode,
): { readonly next: AppModel; readonly changed: boolean } => {
  const closed = { ...model, languagePickerSlot: null, languageQuery: '' }
  if (model.languagePickerSlot === 'native') {
    const extraTargetLanguages = model.extraTargetLanguages.filter((code) => code !== language)
    return { next: { ...closed, nativeLanguage: language, extraTargetLanguages }, changed: true }
  }
  if (model.languagePickerSlot === 'target') {
    const extraTargetLanguages = model.extraTargetLanguages.filter((code) => code !== language)
    return { next: { ...closed, targetLanguage: language, extraTargetLanguages }, changed: true }
  }
  const canAddExtra =
    model.languagePickerSlot === 'extra' &&
    language !== model.targetLanguage &&
    language !== model.nativeLanguage &&
    !model.extraTargetLanguages.includes(language) &&
    model.extraTargetLanguages.length < MAX_EXTRA_TARGET_LANGUAGES
  if (!canAddExtra) return { next: closed, changed: false }
  return {
    next: {
      ...closed,
      extraTargetLanguages: [...model.extraTargetLanguages, language],
      announcement: `Added ${LANGUAGE_LABELS[language]} to multi-language translation`,
    },
    changed: true,
  }
}

export const idleVoicePatch = (model: Pick<AppModel, 'voiceAutoSend'>) => {
  const voiceReleaseMode: VoiceReleaseMode = model.voiceAutoSend ? 'send' : 'edit'
  return {
    voicePhase: 'idle' as const,
    voiceHandsFree: false,
    voicePressOrigin: null,
    voiceReleaseMode,
    liveTranscript: '',
  }
}

export const recordingVoicePatch = (
  model: Pick<AppModel, 'voiceAutoSend'>,
  extra: Pick<AppModel, 'voiceHandsFree' | 'voicePointerType' | 'voicePressOrigin'> & {
    readonly voicePressAt?: number
    readonly announcement?: string
  },
) => {
  const voiceReleaseMode: VoiceReleaseMode = model.voiceAutoSend ? 'send' : 'edit'
  return {
    voicePhase: 'recording' as const,
    voiceReleaseMode,
    liveTranscript: '',
    errorBanner: null,
    ...extra,
  }
}

export const transcribingVoicePatch = (voiceReleaseMode: VoiceReleaseMode) => ({
  voicePhase: 'transcribing' as const,
  voiceHandsFree: false,
  voicePressOrigin: null,
  voiceReleaseMode,
})

export const completeVoiceModel = (model: AppModel, transcript: string, engine: VoiceEngineKind): AppModel => {
  const clean = transcript.trim()
  const resetMode: VoiceReleaseMode = model.voiceAutoSend ? 'send' : 'edit'
  if (clean.length === 0) {
    return {
      ...model,
      voicePhase: 'idle',
      voiceHandsFree: false,
      voicePressOrigin: null,
      voiceReleaseMode: resetMode,
      liveTranscript: '',
      lastVoiceEngine: engine,
    }
  }
  const baseModel: AppModel = {
    ...model,
    voicePhase: 'idle',
    voiceHandsFree: false,
    voicePressOrigin: null,
    voiceReleaseMode: resetMode,
    liveTranscript: '',
    lastVoiceEngine: engine,
    draft: appendDraftText(model.draft, clean),
  }
  if (model.voiceReleaseMode === 'send' && model.activeStream === null) {
    const submitted = startSubmit(baseModel)
    if (submitted !== null) {
      return { ...baseModel, ...submitted, announcement: 'Voice sent for translation' }
    }
  }
  return { ...baseModel, announcement: 'Voice transcribed into message box' }
}

const MAX_PERSISTED_MESSAGES = 80

export const toPersistedSession = (model: AppModel): PersistedSession => ({
  nativeLanguage: model.nativeLanguage,
  targetLanguage: model.targetLanguage,
  extraTargetLanguages: [...model.extraTargetLanguages],
  mode: model.mode,
  autoSpeak: model.autoSpeak,
  voiceAutoSend: model.voiceAutoSend,
  messages: model.messages.filter((entry) => entry.status === 'done').slice(-MAX_PERSISTED_MESSAGES),
  sequence: model.sequence,
})

export const applyPersistedSession = (model: AppModel, session: PersistedSession | null): AppModel => {
  if (session === null) return model
  const restoreMessages = model.messages.length === 0 && model.activeStream === null
  const messages = restoreMessages ? [...session.messages] : model.messages
  const sequence = Math.max(model.sequence, session.sequence, messages.length)
  return {
    ...model,
    nativeLanguage: session.nativeLanguage,
    targetLanguage: session.targetLanguage,
    extraTargetLanguages: [...session.extraTargetLanguages],
    mode: session.mode,
    autoSpeak: session.autoSpeak,
    voiceAutoSend: session.voiceAutoSend,
    voiceReleaseMode: session.voiceAutoSend ? 'send' : 'edit',
    messages,
    sequence,
  }
}

export const swapLanguagePair = (model: AppModel): AppModel => ({
  ...model,
  nativeLanguage: model.targetLanguage,
  targetLanguage: model.nativeLanguage,
  extraTargetLanguages: model.extraTargetLanguages.filter(
    (code) => code !== model.targetLanguage && code !== model.nativeLanguage,
  ),
  swapFlipped: !model.swapFlipped,
})

export const addExtraTargetLanguage = (model: AppModel, language: LanguageCode): AppModel | null => {
  if (
    language === model.targetLanguage ||
    language === model.nativeLanguage ||
    model.extraTargetLanguages.includes(language) ||
    model.extraTargetLanguages.length >= MAX_EXTRA_TARGET_LANGUAGES
  ) {
    return null
  }
  return {
    ...model,
    extraTargetLanguages: [...model.extraTargetLanguages, language],
    announcement: `Added ${LANGUAGE_LABELS[language]} to multi-language translation`,
  }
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
