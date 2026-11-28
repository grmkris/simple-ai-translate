import { Command, Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { LANGUAGES, LANGUAGE_LABELS, MAX_IMAGES_PER_MESSAGE } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Match, Schema } from 'effect'
import {
  AppCommandsLayer,
  CancelHoldVoice,
  CheckLocalAi,
  CheckVoiceSupport,
  ClearCopyDelay,
  CopyClipboard,
  DownloadOfflineLlm,
  DownloadTripPack,
  DownloadVoicePack,
  DownloadWhisperPack,
  EnableLocalAi,
  LoadHistory,
  LoadModelInventory,
  PrimeLocalAi,
  ReleaseHoldVoice,
  RemoveOfflineLlm,
  RemoveVoicePack,
  RemoveWhisperPack,
  SaveHistory,
  SpeakTranslation,
  StartHoldVoice,
  StopSpeaking,
  WarmupKokoro,
} from './AppCommands.ts'
import { AppMessage, AppModel, INITIAL_APP_MODEL } from './AppModel.ts'
import {
  activeLanguagesOf,
  appendDraftText,
  applyPersistedSession,
  applyPickedLanguage,
  completeVoiceModel,
  idleVoicePatch,
  recordingVoicePatch,
  selectAttachableFiles,
  startSubmit,
  swapLanguagePair,
  toPersistedSession,
  toggleMicLanguage,
  transcribingVoicePatch,
  updateMessage,
} from './AppReducers.ts'
import { renderAppShell } from './AppShellView.ts'
import { appSubscriptions } from './AppSubscriptions.ts'
import { prepareFileAttachment } from './chat/ImageAttachment.ts'
import { defaultVoiceReleaseMode, isQuickMouseTap, resolveVoiceReleaseMode } from './voice/voiceGesture.ts'

const PrepareAttachment = Command.make(
  'PrepareAttachment',
  { args: { file: Schema.instanceOf(File) }, mode: 'concurrent' },
  ({ file }) =>
    prepareFileAttachment(file).pipe(
      Effect.match({
        onSuccess: (prepared) =>
          Match.value(prepared).pipe(
            Match.tag('Image', ({ image }) => AppMessage.AttachedImage({ image })),
            Match.tag('Text', ({ name, text }) => AppMessage.AttachedTextFile({ name, text })),
            Match.exhaustive,
          ),
        onFailure: (error) => AppMessage.FailedAttachImage({ reason: error.reason }),
      }),
    ),
)

const speakCommand = (messageId: string, text: string, language: LanguageCode) =>
  SpeakTranslation.make({ messageId, text, language }).pipe(
    Command.match({
      onSuccess: (engine) => AppMessage.CompletedSpeak({ messageId, language, engine }),
      onFailure: (error) => AppMessage.FailedSpeak({ reason: error.reason }),
    }),
  )

const failModel = (error: { readonly reason: string }) => AppMessage.FailedModelAction({ reason: error.reason })

const primeIfReady = (
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: ReadonlyArray<LanguageCode>,
) => PrimeLocalAi.make({ nativeLanguage, targetLanguage, extraTargetLanguages: [...extraTargetLanguages] })

const saveHistoryCommand = (model: AppModel) => SaveHistory.make({ session: toPersistedSession(model) })

const saveAndPrimeCommands = (model: AppModel) =>
  model.localAiStatus === 'ready'
    ? [saveHistoryCommand(model), primeIfReady(model.nativeLanguage, model.targetLanguage, model.extraTargetLanguages)]
    : [saveHistoryCommand(model)]

const startVoiceCommand = (language: LanguageCode) => {
  const { bcp47, label: languageLabel, whisperLanguage } = LANGUAGES[language]
  return StartHoldVoice.make({ bcp47, languageLabel, whisperLanguage }).pipe(
    Command.match({
      onSuccess: () => Component.noop,
      onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
    }),
  )
}

const releaseVoiceCommand = () =>
  ReleaseHoldVoice.make({}).pipe(
    Command.match({
      onSuccess: ({ transcript, engine }) => AppMessage.CompletedVoiceTranscription({ transcript, engine }),
      onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
    }),
  )

export const App = Html.component({
  name: 'App',
  model: AppModel,
  message: AppMessage,
})
  .make({
    init: ($) =>
      $.set(INITIAL_APP_MODEL).run(
        CheckLocalAi.make({}).pipe(Command.map((status) => AppMessage.CompletedCheckLocalAi({ status }))),
        CheckVoiceSupport.make({}).pipe(Command.map((supported) => AppMessage.CompletedCheckVoice({ supported }))),
        LoadModelInventory.make({}).pipe(Command.map((inv) => AppMessage.CompletedLoadModelInventory(inv))),
        LoadHistory.make({}).pipe(Command.map((session) => AppMessage.CompletedLoadHistory({ session }))),
      ),
    update: {
      CompletedCheckLocalAi: ($, { status }) => {
        const next = $.evolve({ localAiStatus: status })
        return status === 'ready'
          ? next.run(primeIfReady($.model.nativeLanguage, $.model.targetLanguage, $.model.extraTargetLanguages))
          : next
      },
      ClickedEnableLocalAi: ($) =>
        $.evolve({ localAiStatus: 'downloading', errorBanner: null }).run(
          EnableLocalAi.make({}).pipe(Command.map((status) => AppMessage.CompletedEnableLocalAi({ status }))),
        ),
      CompletedEnableLocalAi: ($, { status }) => {
        const next = $.evolve({
          localAiStatus: status,
          announcement: status === 'ready' ? 'On-device AI ready' : 'Download offline translator in Settings',
        })
        return status === 'ready'
          ? next.run(primeIfReady($.model.nativeLanguage, $.model.targetLanguage, $.model.extraTargetLanguages))
          : next
      },
      CompletedCheckVoice: ($, { supported }) => $.evolve({ voiceSupported: supported }),
      CompletedLoadModelInventory: ($, { cachedVoices, whisperCached, offlineLlmCached }) =>
        $.evolve({ cachedVoices: [...cachedVoices], whisperCached, offlineLlmCached }),
      CompletedLoadHistory: ($, { session }) => {
        const next = applyPersistedSession($.model, session)
        const updated = $.set(next)
        return session !== null && next.localAiStatus === 'ready'
          ? updated.run(primeIfReady(next.nativeLanguage, next.targetLanguage, next.extraTargetLanguages))
          : updated
      },
      OpenedSettingsSheet: ($, { tab }) =>
        $.evolve({ settingsTab: tab, languagePickerSlot: null, showCard: null, errorBanner: null }),
      ClosedSettingsSheet: ($) => $.evolve({ settingsTab: null }),
      OpenedLanguagePicker: ($, { slot }) =>
        $.evolve({ languagePickerSlot: slot, languageQuery: '', settingsTab: null, showCard: null }),
      UpdatedLanguageQuery: ($, { query }) => $.evolve({ languageQuery: query }),
      ClosedLanguagePicker: ($) => $.evolve({ languagePickerSlot: null, languageQuery: '' }),
      PickedLanguage: ($, { language }) => {
        const { next, changed } = applyPickedLanguage($.model, language)
        return changed ? $.set(next).run(...saveAndPrimeCommands(next)) : $.set(next)
      },
      ToggledMicLanguage: ($, { language }) => {
        const { next, changed } = toggleMicLanguage($.model, language)
        return changed ? $.set(next).run(...saveAndPrimeCommands(next)) : $.model
      },
      ToggledKeyboard: ($, { open }) => $.evolve({ keyboardOpen: open }),
      ClickedDownloadVoice: ($, { language }) =>
        $.evolve({ busyModelId: `voice:${language}`, errorBanner: null }).run(
          DownloadVoicePack.make({ language }).pipe(
            Command.match({
              onSuccess: (code) => AppMessage.CompletedDownloadVoice({ language: code }),
              onFailure: failModel,
            }),
          ),
        ),
      CompletedDownloadVoice: ($, { language }) =>
        $.evolve({
          busyModelId: null,
          cachedVoices: $.model.cachedVoices.includes(language)
            ? $.model.cachedVoices
            : [...$.model.cachedVoices, language],
          announcement: `${LANGUAGE_LABELS[language]} voice downloaded`,
        }),
      ClickedRemoveVoice: ($, { language }) =>
        $.evolve({ busyModelId: `voice:${language}`, errorBanner: null }).run(
          RemoveVoicePack.make({ language }).pipe(
            Command.match({
              onSuccess: (code) => AppMessage.CompletedRemoveVoice({ language: code }),
              onFailure: failModel,
            }),
          ),
        ),
      CompletedRemoveVoice: ($, { language }) =>
        $.evolve({
          busyModelId: null,
          cachedVoices: $.model.cachedVoices.filter((code) => code !== language),
          announcement: `${LANGUAGE_LABELS[language]} voice removed`,
        }),
      ClickedDownloadWhisper: ($) =>
        $.evolve({ busyModelId: 'stt:whisper', downloadPercent: 0, errorBanner: null }).run(
          DownloadWhisperPack.make({}).pipe(
            Command.match({ onSuccess: () => AppMessage.CompletedDownloadWhisper(), onFailure: failModel }),
          ),
        ),
      CompletedDownloadWhisper: ($) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          whisperCached: true,
          voiceSupported: true,
          announcement: 'Whisper Base downloaded',
        }),
      ClickedRemoveWhisper: ($) =>
        $.evolve({ busyModelId: 'stt:whisper', downloadPercent: null, errorBanner: null }).run(
          RemoveWhisperPack.make({}).pipe(
            Command.match({ onSuccess: () => AppMessage.CompletedRemoveWhisper(), onFailure: failModel }),
          ),
        ),
      CompletedRemoveWhisper: ($) =>
        $.evolve({ busyModelId: null, downloadPercent: null, whisperCached: false, announcement: 'Whisper removed' }),
      ClickedDownloadOfflineLlm: ($) =>
        $.evolve({ busyModelId: 'llm:qwen', downloadPercent: 0, errorBanner: null }).run(
          DownloadOfflineLlm.make({}).pipe(
            Command.match({ onSuccess: () => AppMessage.CompletedDownloadOfflineLlm(), onFailure: failModel }),
          ),
        ),
      CompletedDownloadOfflineLlm: ($) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          offlineLlmCached: true,
          announcement: 'Offline AI ready',
        }),
      ClickedRemoveOfflineLlm: ($) =>
        $.evolve({ busyModelId: 'llm:qwen', downloadPercent: null, errorBanner: null }).run(
          RemoveOfflineLlm.make({}).pipe(
            Command.match({ onSuccess: () => AppMessage.CompletedRemoveOfflineLlm(), onFailure: failModel }),
          ),
        ),
      CompletedRemoveOfflineLlm: ($) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          offlineLlmCached: false,
          announcement: 'Offline AI removed',
        }),
      ReceivedDownloadProgress: ($, { percent }) => $.evolve({ downloadPercent: percent }),
      ClickedDownloadTripPack: ($) => {
        const missingLanguages = activeLanguagesOf($.model).filter((code) => !$.model.cachedVoices.includes(code))
        return $.evolve({ busyModelId: 'pack:trip', downloadPercent: null, errorBanner: null }).run(
          DownloadTripPack.make({ languages: missingLanguages, includeWhisper: !$.model.whisperCached }).pipe(
            Command.match({ onSuccess: (inv) => AppMessage.CompletedDownloadTripPack(inv), onFailure: failModel }),
          ),
        )
      },
      CompletedDownloadTripPack: ($, { cachedVoices, whisperCached, offlineLlmCached }) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          cachedVoices: [...cachedVoices],
          whisperCached,
          offlineLlmCached,
          voiceSupported: whisperCached ? true : $.model.voiceSupported,
          announcement: 'Offline pack ready',
        }),
      FailedModelAction: ($, { reason }) => $.evolve({ busyModelId: null, downloadPercent: null, errorBanner: reason }),
      RemovedExtraLanguage: ($, { language }) => {
        const next = {
          ...$.model,
          extraTargetLanguages: $.model.extraTargetLanguages.filter((code) => code !== language),
        }
        return $.set(next).run(...saveAndPrimeCommands(next))
      },
      ClickedSwapLanguages: ($) => {
        const next = swapLanguagePair($.model)
        return $.set(next).run(...saveAndPrimeCommands(next))
      },
      ToggledAutoSpeak: ($, { enabled }) => {
        const next = {
          ...$.model,
          autoSpeak: enabled,
          announcement: enabled ? 'Auto-speak enabled' : 'Auto-speak disabled',
          errorBanner: null,
        }
        return $.set(next).run(saveHistoryCommand(next), enabled ? WarmupKokoro.make({}) : StopSpeaking.make({}))
      },
      ToggledVoiceAutoSend: ($, { enabled }) => {
        const next = {
          ...$.model,
          voiceAutoSend: enabled,
          voiceReleaseMode: defaultVoiceReleaseMode(enabled),
          announcement: enabled ? 'Voice auto-send enabled' : 'Voice puts transcript in box',
        }
        return $.set(next).run(saveHistoryCommand(next))
      },
      UpdatedDraft: ($, { value }) => $.evolve({ draft: value }),
      SelectedStarterPrompt: ($, { prompt, intent }) => {
        const submitted = startSubmit($.model, { overridePrompt: prompt, ...(intent !== undefined ? { intent } : {}) })
        return submitted === null ? $.model : $.evolve(submitted)
      },
      ClickedLiteralTranslate: ($, { text, fromLanguage }) => {
        const submitted = startSubmit($.model, { overridePrompt: text, fromLanguage, intent: 'translate' })
        return submitted === null ? $.model : $.evolve(submitted)
      },
      PressedHoldVoice: ($, { x, y, language, pointerType, at }) => {
        const voiceLang = language ?? $.model.nativeLanguage
        if ($.model.voicePhase === 'recording' && $.model.voiceHandsFree) {
          return $.evolve(transcribingVoicePatch(defaultVoiceReleaseMode($.model.voiceAutoSend))).run(
            releaseVoiceCommand(),
          )
        }
        return $.model.voicePhase !== 'idle'
          ? $.model
          : $.evolve(
              recordingVoicePatch($.model, {
                activeVoiceLanguage: voiceLang,
                voiceHandsFree: false,
                voicePointerType: pointerType ?? '',
                voicePressAt: at ?? 0,
                voicePressOrigin: { x, y },
              }),
            ).run(startVoiceCommand(voiceLang))
      },
      MovedHoldVoice: ($, { x, y }) => {
        if ($.model.voicePhase !== 'recording' || $.model.voiceHandsFree) return $.model
        const mode = resolveVoiceReleaseMode($.model.voicePressOrigin, { x, y }, $.model.voiceAutoSend)
        return mode === $.model.voiceReleaseMode ? $.model : $.evolve({ voiceReleaseMode: mode })
      },
      ReleasedHoldVoice: ($, { x, y, at }) => {
        if ($.model.voicePhase !== 'recording' || $.model.voiceHandsFree) return $.model
        const point = x !== undefined && y !== undefined ? { x, y } : undefined
        if (isQuickMouseTap($.model.voicePointerType, $.model.voicePressOrigin, point, $.model.voicePressAt, at)) {
          return $.evolve({
            voiceHandsFree: true,
            voicePressOrigin: null,
            voiceReleaseMode: defaultVoiceReleaseMode($.model.voiceAutoSend),
            announcement: 'Hands-free listening active',
          })
        }
        const finalMode =
          point !== undefined
            ? resolveVoiceReleaseMode($.model.voicePressOrigin, point, $.model.voiceAutoSend)
            : $.model.voiceReleaseMode
        if (finalMode === 'cancel') {
          return $.evolve({ ...idleVoicePatch($.model), announcement: 'Voice recording cancelled' }).run(
            CancelHoldVoice.make({}),
          )
        }
        return $.evolve(transcribingVoicePatch(finalMode)).run(releaseVoiceCommand())
      },
      ToggledHandsFreeVoice: ($) => {
        if (!$.model.voiceSupported || $.model.voicePhase === 'transcribing') return $.model
        if ($.model.voicePhase === 'idle') {
          const patch = recordingVoicePatch($.model, {
            activeVoiceLanguage: $.model.nativeLanguage,
            voiceHandsFree: true,
            voicePointerType: 'keyboard',
            voicePressOrigin: null,
            announcement: 'Hands-free listening active',
          })
          return $.evolve(patch).run(startVoiceCommand($.model.nativeLanguage))
        }
        return $.evolve(transcribingVoicePatch(defaultVoiceReleaseMode($.model.voiceAutoSend))).run(
          releaseVoiceCommand(),
        )
      },
      FinishedVoiceAsEdit: ($) =>
        $.model.voicePhase !== 'recording'
          ? $.model
          : $.evolve(transcribingVoicePatch('edit')).run(releaseVoiceCommand()),
      FinishedVoiceAsDraft: ($) =>
        $.model.voicePhase !== 'recording'
          ? $.model
          : $.evolve(transcribingVoicePatch('draft')).run(releaseVoiceCommand()),
      CancelledHoldVoice: ($) =>
        $.model.voicePhase === 'idle' ? $.model : $.evolve(idleVoicePatch($.model)).run(CancelHoldVoice.make({})),
      ReceivedLiveTranscript: ($, { text }) =>
        $.model.voicePhase === 'recording' ? $.evolve({ liveTranscript: text }) : $.model,
      CompletedVoiceTranscription: ($, { transcript, engine }) =>
        $.set(completeVoiceModel($.model, transcript, engine)),
      FailedVoiceInput: ($, { reason }) => $.evolve({ ...idleVoicePatch($.model), errorBanner: reason }),
      PickedFiles: ($, { files }) => {
        const selected = selectAttachableFiles(files, $.model.pendingImages.length)
        if (selected.length === 0) return $.model
        let result = $.evolve({ errorBanner: null, keyboardOpen: true })
        for (const file of selected) result = result.run(PrepareAttachment.make({ file }))
        return result
      },
      AttachedImage: ($, { image }) =>
        $.evolve({
          pendingImages: [...$.model.pendingImages, image].slice(0, MAX_IMAGES_PER_MESSAGE),
          keyboardOpen: true,
          errorBanner: null,
        }),
      AttachedTextFile: ($, { name, text }) =>
        $.evolve({
          draft: appendDraftText($.model.draft, text, '\n\n'),
          keyboardOpen: true,
          announcement: `Attached ${name}`,
          errorBanner: null,
        }),
      FailedAttachImage: ($, { reason }) => $.evolve({ errorBanner: reason }),
      RemovedPendingImage: ($, { id }) =>
        $.evolve({ pendingImages: $.model.pendingImages.filter((item) => item.id !== id) }),
      SubmittedMessage: ($) => {
        const submitted = startSubmit($.model)
        return submitted === null ? $.model : $.evolve(submitted)
      },
      ClickedStopStream: ($) => {
        const stream = $.model.activeStream
        if (stream === null) return $.model
        const next = {
          ...$.model,
          activeStream: null,
          messages: updateMessage($.model.messages, stream.assistantId, (msg) => ({ ...msg, status: 'done' })),
        }
        return $.set(next).run(saveHistoryCommand(next))
      },
      ClickedClearChat: ($) => {
        const next = {
          ...$.model,
          messages: [],
          activeStream: null,
          pendingImages: [],
          speakingMessageId: null,
          showCard: null,
          errorBanner: null,
        }
        return $.set(next).run(StopSpeaking.make({}), saveHistoryCommand(next))
      },
      ReceivedStreamDelta: ($, { assistantId, text }) =>
        $.evolve({
          messages: updateMessage($.model.messages, assistantId, (msg) => ({ ...msg, text: `${msg.text}${text}` })),
        }),
      CompletedStream: ($, { assistantId, model, source, speakText, pronunciation, speakLanguage }) => {
        const next: AppModel = {
          ...$.model,
          activeStream: null,
          announcement: `Translation ready in ${LANGUAGE_LABELS[speakLanguage]}`,
          messages: updateMessage($.model.messages, assistantId, (msg) => ({
            ...msg,
            status: 'done',
            model,
            source,
            speakText,
            pronunciation,
            speakLanguage,
          })),
        }
        const saved = $.set(next).run(saveHistoryCommand(next))
        if ($.model.autoSpeak && speakText.length > 0) {
          return saved
            .evolve({ speakingMessageId: assistantId })
            .run(speakCommand(assistantId, speakText, speakLanguage))
        }
        return saved
      },
      FailedStream: ($, { assistantId, message }) =>
        $.evolve({
          activeStream: null,
          errorBanner: message,
          messages: updateMessage($.model.messages, assistantId, (msg) => ({
            ...msg,
            status: 'error',
            text: message,
          })),
        }),
      ClickedSpeak: ($, { messageId, text, language }) =>
        $.evolve({ speakingMessageId: messageId, errorBanner: null }).run(speakCommand(messageId, text, language)),
      ClickedStopSpeak: ($) => $.evolve({ speakingMessageId: null }).run(StopSpeaking.make({})),
      CompletedSpeak: ($, { messageId, language, engine }) => {
        const cachedVoices =
          engine !== 'browser-speech' && !$.model.cachedVoices.includes(language)
            ? [...$.model.cachedVoices, language]
            : $.model.cachedVoices
        return $.evolve({
          speakingMessageId: $.model.speakingMessageId === messageId ? null : $.model.speakingMessageId,
          lastEngine: engine,
          cachedVoices,
        })
      },
      FailedSpeak: ($, { reason }) => $.evolve({ speakingMessageId: null, errorBanner: reason }),
      ClickedCopy: ($, { key, text }) =>
        $.run(
          CopyClipboard.make({ key, text }).pipe(Command.map((copied) => AppMessage.CompletedCopy({ key: copied }))),
        ),
      CompletedCopy: ($, { key }) =>
        $.evolve({ copiedKey: key }).run(
          ClearCopyDelay.make({}).pipe(Command.map(() => AppMessage.ClearedCopyIndicator())),
        ),
      ClearedCopyIndicator: ($) => $.evolve({ copiedKey: null }),
      OpenedShowCard: ($, { target }) => $.evolve({ showCard: target, settingsTab: null, languagePickerSlot: null }),
      ClosedShowCard: ($) => $.evolve({ showCard: null }),
    },
    subscriptions: appSubscriptions,
    view: renderAppShell,
  })
  .pipe(Component.provide(AppCommandsLayer))
