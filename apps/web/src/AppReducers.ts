import {
  LANGUAGE_LABELS,
  MAX_EXTRA_TARGET_LANGUAGES,
  MAX_IMAGES_PER_MESSAGE,
  MAX_MESSAGE_CHARS,
  type ChatIntent,
  type ChatRequest,
  type ChatTurn,
  type LanguageCode,
} from '@simple-ai-translate/protocol'
import type { AppModel, OfflinePackKind, PersistedSession, ThreadMessage, VoiceReleaseMode } from './AppModel.ts'
import { DEFAULT_LOCAL_LLM_ID, LOCAL_LLM_SPECS, type LocalLlmId } from './chat/LocalLlmCatalog.ts'
import type { VoiceEngineKind } from './voice/SpeechInput.ts'

const MAX_PERSISTED_MESSAGES = 80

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

export const toggleMicLanguage = (
  model: AppModel,
  language: LanguageCode,
): { readonly next: AppModel; readonly changed: boolean } => {
  const active = activeLanguagesOf(model)
  if (active.includes(language)) {
    if (active.length <= 2) return { next: model, changed: false }
    const remaining = active.filter((code) => code !== language)
    const [first = model.nativeLanguage, second = model.targetLanguage, ...rest] = remaining
    return {
      next: {
        ...model,
        nativeLanguage: first,
        targetLanguage: second,
        extraTargetLanguages: rest,
        announcement: `Removed ${LANGUAGE_LABELS[language]} mic`,
      },
      changed: true,
    }
  }
  if (model.extraTargetLanguages.length >= MAX_EXTRA_TARGET_LANGUAGES) {
    return { next: model, changed: false }
  }
  return {
    next: {
      ...model,
      extraTargetLanguages: [...model.extraTargetLanguages, language],
      announcement: `Added ${LANGUAGE_LABELS[language]} mic`,
    },
    changed: true,
  }
}

export const applyPickedLanguage = (
  model: AppModel,
  language: LanguageCode,
): { readonly next: AppModel; readonly changed: boolean } => {
  if (model.languagePickerSlot === 'mics') {
    return toggleMicLanguage(model, language)
  }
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
    activeVoiceLanguage: null,
    voiceHandsFree: false,
    voicePressOrigin: null,
    voiceReleaseMode,
    liveTranscript: '',
  }
}

export const recordingVoicePatch = (
  model: Pick<AppModel, 'voiceAutoSend'>,
  extra: Pick<AppModel, 'activeVoiceLanguage' | 'voiceHandsFree' | 'voicePointerType' | 'voicePressOrigin'> & {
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

export const toPersistedSession = (model: AppModel): PersistedSession => ({
  nativeLanguage: model.nativeLanguage,
  targetLanguage: model.targetLanguage,
  extraTargetLanguages: [...model.extraTargetLanguages],
  mode: model.mode,
  autoSpeak: model.autoSpeak,
  voiceAutoSend: model.voiceAutoSend,
  selectedLocalLlm: model.selectedLocalLlm,
  onboardingDismissed: model.onboardingDismissed,
  messages: model.messages.filter((entry) => entry.status === 'done').slice(-MAX_PERSISTED_MESSAGES),
  sequence: model.sequence,
})

export const applyPersistedSession = (model: AppModel, session: PersistedSession | null): AppModel => {
  if (session === null) return { ...model, historyLoaded: true }
  const restoreMessages = model.messages.length === 0 && model.activeStream === null
  const messages = restoreMessages ? [...session.messages] : model.messages
  const sequence = Math.max(model.sequence, session.sequence, messages.length)
  return {
    ...model,
    historyLoaded: true,
    nativeLanguage: session.nativeLanguage,
    targetLanguage: session.targetLanguage,
    extraTargetLanguages: [...session.extraTargetLanguages],
    mode: session.mode,
    autoSpeak: session.autoSpeak,
    voiceAutoSend: session.voiceAutoSend,
    selectedLocalLlm: session.selectedLocalLlm ?? model.selectedLocalLlm,
    onboardingDismissed: session.onboardingDismissed ?? (model.onboardingDismissed || messages.length > 0),
    voiceReleaseMode: session.voiceAutoSend ? 'send' : 'edit',
    messages,
    sequence,
  }
}

export const shouldShowOnboarding = (model: AppModel): boolean => {
  if (!model.inventoryLoaded || !model.historyLoaded || model.localAiStatus === 'checking') return false
  if (model.onboardingDismissed || model.messages.length > 0) return false
  return model.localAiStatus !== 'ready' && !model.fastTranslateCached && model.cachedLocalLlms.length === 0
}

export const applyDownloadedPack = (model: AppModel, pack: OfflinePackKind): AppModel => {
  const resumablePack = model.resumablePack?.pack === pack ? null : model.resumablePack
  const base = { ...model, busyModelId: null, downloadProgress: null, resumablePack }
  if (pack === 'whisper') {
    return { ...base, whisperCached: true, voiceSupported: true, announcement: 'Whisper Base downloaded' }
  }
  const onboardingDismissed = true
  if (pack === 'fast-translate') {
    return { ...base, fastTranslateCached: true, onboardingDismissed, announcement: 'Fast translator ready' }
  }
  const cachedLocalLlms = model.cachedLocalLlms.includes(pack)
    ? model.cachedLocalLlms
    : [...model.cachedLocalLlms, pack]
  return {
    ...base,
    cachedLocalLlms,
    selectedLocalLlm: pack,
    onboardingDismissed,
    announcement: `${LOCAL_LLM_SPECS[pack].label} ready`,
  }
}

export const applyRemovedPack = (model: AppModel, pack: OfflinePackKind): AppModel => {
  const resumablePack = model.resumablePack?.pack === pack ? null : model.resumablePack
  const base = { ...model, busyModelId: null, downloadProgress: null, resumablePack }
  if (pack === 'whisper') return { ...base, whisperCached: false, announcement: 'Whisper removed' }
  if (pack === 'fast-translate') {
    return { ...base, fastTranslateCached: false, announcement: 'Fast translator removed' }
  }
  const cachedLocalLlms = model.cachedLocalLlms.filter((id) => id !== pack)
  const selectedLocalLlm: LocalLlmId =
    model.selectedLocalLlm === pack ? (cachedLocalLlms[0] ?? DEFAULT_LOCAL_LLM_ID) : model.selectedLocalLlm
  return {
    ...base,
    cachedLocalLlms,
    selectedLocalLlm,
    announcement: `${LOCAL_LLM_SPECS[pack].label} removed`,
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

export interface SubmitOptions {
  readonly overridePrompt?: string
  readonly fromLanguage?: LanguageCode
  readonly intent?: ChatIntent
}

export const startSubmit = (model: AppModel, options?: SubmitOptions) => {
  const overridePrompt = options?.overridePrompt
  const text = (overridePrompt ?? model.draft).trim()
  const images = overridePrompt === undefined ? model.pendingImages : []
  if (text.length === 0 && images.length === 0) return null
  const fromLanguage = options?.fromLanguage ?? model.nativeLanguage
  const active = activeLanguagesOf(model)
  const targets = active.filter((code) => code !== fromLanguage)
  const primaryTarget = targets[0] ?? model.targetLanguage
  const extraTargets = targets.slice(1)
  const incoming = fromLanguage !== model.nativeLanguage
  const intent: ChatIntent = options?.intent ?? 'auto'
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
    speakLanguage: fromLanguage,
    ...(incoming ? { incoming: true } : {}),
  }
  const assistantEntry: ThreadMessage = {
    id: assistantId,
    role: 'assistant',
    text: '',
    images: [],
    status: 'streaming',
    model: '',
    source: 'local',
    speakText: '',
    pronunciation: '',
    speakLanguage: primaryTarget,
    intent,
    ...(incoming ? { incoming: true } : {}),
    ...(intent === 'draft' ? { sourcePrompt: text } : {}),
  }
  const request: ChatRequest = {
    messages: [...toHistoryTurns(model.messages), { role: 'user', text, images: [...images] }],
    nativeLanguage: fromLanguage,
    targetLanguage: primaryTarget,
    ...(extraTargets.length > 0 ? { extraTargetLanguages: extraTargets } : {}),
    mode: model.mode,
    intent,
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

export const completeVoiceModel = (model: AppModel, transcript: string, engine: VoiceEngineKind): AppModel => {
  const clean = transcript.trim()
  const resetMode: VoiceReleaseMode = model.voiceAutoSend ? 'send' : 'edit'
  const voiceLang = model.activeVoiceLanguage ?? model.nativeLanguage
  if (clean.length === 0) {
    return {
      ...model,
      voicePhase: 'idle',
      activeVoiceLanguage: null,
      voiceHandsFree: false,
      voicePressOrigin: null,
      voiceReleaseMode: resetMode,
      liveTranscript: '',
      lastVoiceEngine: engine,
    }
  }
  const shouldSend = model.voiceReleaseMode === 'send' || model.voiceReleaseMode === 'draft'
  const baseModel: AppModel = {
    ...model,
    voicePhase: 'idle',
    activeVoiceLanguage: null,
    voiceHandsFree: false,
    voicePressOrigin: null,
    voiceReleaseMode: resetMode,
    liveTranscript: '',
    lastVoiceEngine: engine,
    keyboardOpen: shouldSend ? model.keyboardOpen : true,
    draft: shouldSend ? model.draft : appendDraftText(model.draft, clean),
  }
  if (shouldSend && model.activeStream === null) {
    const intent: ChatIntent = model.voiceReleaseMode === 'draft' ? 'draft' : 'translate'
    const submitted = startSubmit(baseModel, { overridePrompt: clean, fromLanguage: voiceLang, intent })
    if (submitted !== null) {
      return {
        ...baseModel,
        ...submitted,
        announcement: intent === 'draft' ? 'Drafting phrasing from voice' : 'Voice sent for translation',
      }
    }
  }
  return { ...baseModel, announcement: 'Voice transcribed into message box' }
}
