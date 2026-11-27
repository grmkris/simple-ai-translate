import { Command, Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import {
  LANGUAGES,
  LANGUAGE_LABELS,
  MAX_EXTRA_TARGET_LANGUAGES,
  MAX_IMAGES_PER_MESSAGE,
} from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Match, Schema } from 'effect'
import {
  AppCommandsLayer,
  CancelHoldVoice,
  CheckLocalAi,
  CheckVoiceSupport,
  ClearCopyDelay,
  CopyClipboard,
  DownloadTripPack,
  DownloadVoicePack,
  DownloadWhisperPack,
  EnableLocalAi,
  LoadModelInventory,
  PrimeLocalAi,
  ReleaseHoldVoice,
  RemoveVoicePack,
  RemoveWhisperPack,
  SpeakTranslation,
  StartHoldVoice,
  StopSpeaking,
  WarmupKokoro,
} from './AppCommands.ts'
import {
  AppMessage,
  AppModel,
  INITIAL_APP_MODEL,
  activeLanguagesOf,
  appendDraftText,
  applyPickedLanguage,
  completeVoiceModel,
  idleVoicePatch,
  selectAttachableFiles,
  startSubmit,
  updateMessage,
} from './AppModel.ts'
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

const primeIfReady = (
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: ReadonlyArray<LanguageCode>,
) => PrimeLocalAi.make({ nativeLanguage, targetLanguage, extraTargetLanguages: [...extraTargetLanguages] })

const startVoiceCommand = (language: LanguageCode) => {
  const nativeInfo = LANGUAGES[language]
  return StartHoldVoice.make({
    bcp47: nativeInfo.bcp47,
    languageLabel: nativeInfo.label,
    whisperLanguage: nativeInfo.whisperLanguage,
  }).pipe(
    Command.match({
      onSuccess: () => Component.noop,
      onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
    }),
  )
}

const recordingVoicePatch = (
  model: Pick<AppModel, 'voiceAutoSend'>,
  extra: Pick<AppModel, 'voiceHandsFree' | 'voicePointerType' | 'voicePressOrigin'> & {
    readonly voicePressAt?: number
    readonly announcement?: string
  },
) => ({
  voicePhase: 'recording' as const,
  voiceReleaseMode: defaultVoiceReleaseMode(model.voiceAutoSend),
  liveTranscript: '',
  errorBanner: null,
  ...extra,
})

const transcribingVoicePatch = (voiceReleaseMode: AppModel['voiceReleaseMode']) => ({
  voicePhase: 'transcribing' as const,
  voiceHandsFree: false,
  voicePressOrigin: null,
  voiceReleaseMode,
})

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
          announcement: status === 'ready' ? 'On-device AI ready' : 'Using cloud backup',
        })
        return status === 'ready'
          ? next.run(primeIfReady($.model.nativeLanguage, $.model.targetLanguage, $.model.extraTargetLanguages))
          : next
      },
      CompletedCheckVoice: ($, { supported }) => $.evolve({ voiceSupported: supported }),
      CompletedLoadModelInventory: ($, { cachedVoices, whisperCached }) =>
        $.evolve({ cachedVoices: [...cachedVoices], whisperCached }),
      OpenedSettingsSheet: ($, { tab }) => $.evolve({ settingsTab: tab, languagePickerSlot: null, errorBanner: null }),
      ClosedSettingsSheet: ($) => $.evolve({ settingsTab: null }),
      OpenedLanguagePicker: ($, { slot }) => $.evolve({ languagePickerSlot: slot, languageQuery: '' }),
      UpdatedLanguageQuery: ($, { query }) => $.evolve({ languageQuery: query }),
      ClosedLanguagePicker: ($) => $.evolve({ languagePickerSlot: null, languageQuery: '' }),
      PickedLanguage: ($, { language }) => {
        const { next, changed } = applyPickedLanguage($.model, language)
        const updated = $.set(next)
        return changed && next.localAiStatus === 'ready'
          ? updated.run(primeIfReady(next.nativeLanguage, next.targetLanguage, next.extraTargetLanguages))
          : updated
      },
      ClickedDownloadVoice: ($, { language }) =>
        $.evolve({ busyModelId: `voice:${language}`, errorBanner: null }).run(
          DownloadVoicePack.make({ language }).pipe(
            Command.match({
              onSuccess: (code) => AppMessage.CompletedDownloadVoice({ language: code }),
              onFailure: (error) => AppMessage.FailedModelAction({ reason: error.reason }),
            }),
          ),
        ),
      CompletedDownloadVoice: ($, { language }) => {
        const nextCached = $.model.cachedVoices.includes(language)
          ? $.model.cachedVoices
          : [...$.model.cachedVoices, language]
        return $.evolve({
          busyModelId: null,
          cachedVoices: nextCached,
          announcement: `${LANGUAGE_LABELS[language]} voice downloaded`,
        })
      },
      ClickedRemoveVoice: ($, { language }) =>
        $.evolve({ busyModelId: `voice:${language}`, errorBanner: null }).run(
          RemoveVoicePack.make({ language }).pipe(
            Command.match({
              onSuccess: (code) => AppMessage.CompletedRemoveVoice({ language: code }),
              onFailure: (error) => AppMessage.FailedModelAction({ reason: error.reason }),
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
        $.evolve({ busyModelId: 'stt:whisper', errorBanner: null }).run(
          DownloadWhisperPack.make({}).pipe(
            Command.match({
              onSuccess: () => AppMessage.CompletedDownloadWhisper(),
              onFailure: (error) => AppMessage.FailedModelAction({ reason: error.reason }),
            }),
          ),
        ),
      CompletedDownloadWhisper: ($) =>
        $.evolve({
          busyModelId: null,
          whisperCached: true,
          voiceSupported: true,
          announcement: 'Whisper offline speech recognition downloaded',
        }),
      ClickedRemoveWhisper: ($) =>
        $.evolve({ busyModelId: 'stt:whisper', errorBanner: null }).run(
          RemoveWhisperPack.make({}).pipe(
            Command.match({
              onSuccess: () => AppMessage.CompletedRemoveWhisper(),
              onFailure: (error) => AppMessage.FailedModelAction({ reason: error.reason }),
            }),
          ),
        ),
      CompletedRemoveWhisper: ($) =>
        $.evolve({ busyModelId: null, whisperCached: false, announcement: 'Whisper removed' }),
      ClickedDownloadTripPack: ($) => {
        const missingLanguages = activeLanguagesOf($.model).filter((code) => !$.model.cachedVoices.includes(code))
        return $.evolve({ busyModelId: 'pack:trip', errorBanner: null }).run(
          DownloadTripPack.make({ languages: missingLanguages, includeWhisper: !$.model.whisperCached }).pipe(
            Command.match({
              onSuccess: (inv) => AppMessage.CompletedDownloadTripPack(inv),
              onFailure: (error) => AppMessage.FailedModelAction({ reason: error.reason }),
            }),
          ),
        )
      },
      CompletedDownloadTripPack: ($, { cachedVoices, whisperCached }) =>
        $.evolve({
          busyModelId: null,
          cachedVoices: [...cachedVoices],
          whisperCached,
          voiceSupported: whisperCached ? true : $.model.voiceSupported,
          announcement: 'Offline pack ready',
        }),
      FailedModelAction: ($, { reason }) => $.evolve({ busyModelId: null, errorBanner: reason }),
      ChangedNativeLanguage: ($, { language }) => {
        const extras = $.model.extraTargetLanguages.filter((code) => code !== language)
        const next = $.evolve({ nativeLanguage: language, extraTargetLanguages: extras })
        return $.model.localAiStatus === 'ready'
          ? next.run(primeIfReady(language, $.model.targetLanguage, extras))
          : next
      },
      ChangedTargetLanguage: ($, { language }) => {
        const extras = $.model.extraTargetLanguages.filter((code) => code !== language)
        const next = $.evolve({ targetLanguage: language, extraTargetLanguages: extras })
        return $.model.localAiStatus === 'ready'
          ? next.run(primeIfReady($.model.nativeLanguage, language, extras))
          : next
      },
      AddedExtraLanguage: ($, { language }) => {
        if (
          language === $.model.targetLanguage ||
          language === $.model.nativeLanguage ||
          $.model.extraTargetLanguages.includes(language) ||
          $.model.extraTargetLanguages.length >= MAX_EXTRA_TARGET_LANGUAGES
        ) {
          return $.model
        }
        const extras = [...$.model.extraTargetLanguages, language]
        const next = $.evolve({
          extraTargetLanguages: extras,
          announcement: `Added ${LANGUAGE_LABELS[language]} to multi-language translation`,
        })
        return $.model.localAiStatus === 'ready'
          ? next.run(primeIfReady($.model.nativeLanguage, $.model.targetLanguage, extras))
          : next
      },
      RemovedExtraLanguage: ($, { language }) => {
        const extras = $.model.extraTargetLanguages.filter((code) => code !== language)
        const next = $.evolve({ extraTargetLanguages: extras })
        return $.model.localAiStatus === 'ready'
          ? next.run(primeIfReady($.model.nativeLanguage, $.model.targetLanguage, extras))
          : next
      },
      ClickedSwapLanguages: ($) => {
        const nextNative = $.model.targetLanguage
        const nextTarget = $.model.nativeLanguage
        const extras = $.model.extraTargetLanguages.filter((code) => code !== nextNative && code !== nextTarget)
        const next = $.evolve({
          nativeLanguage: nextNative,
          targetLanguage: nextTarget,
          extraTargetLanguages: extras,
          swapFlipped: !$.model.swapFlipped,
        })
        return $.model.localAiStatus === 'ready' ? next.run(primeIfReady(nextNative, nextTarget, extras)) : next
      },
      ChangedMode: ($, { mode }) => $.evolve({ mode }),
      ToggledAutoSpeak: ($, { enabled }) => {
        const next = $.evolve({
          autoSpeak: enabled,
          announcement: enabled ? 'Auto-speak enabled' : 'Auto-speak disabled',
          errorBanner: null,
        })
        return enabled ? next.run(WarmupKokoro.make({})) : next.run(StopSpeaking.make({}))
      },
      ToggledVoiceAutoSend: ($, { enabled }) =>
        $.evolve({
          voiceAutoSend: enabled,
          voiceReleaseMode: defaultVoiceReleaseMode(enabled),
          announcement: enabled ? 'Voice auto-send enabled' : 'Voice puts transcript in box',
        }),
      UpdatedDraft: ($, { value }) => $.evolve({ draft: value }),
      SelectedStarterPrompt: ($, { prompt }) => {
        const submitted = startSubmit($.model, prompt)
        return submitted === null ? $.model : $.evolve(submitted)
      },
      PressedHoldVoice: ($, { x, y, pointerType, at }) => {
        if ($.model.voicePhase === 'recording' && $.model.voiceHandsFree) {
          return $.evolve(transcribingVoicePatch(defaultVoiceReleaseMode($.model.voiceAutoSend))).run(
            releaseVoiceCommand(),
          )
        }
        return $.model.voicePhase !== 'idle'
          ? $.model
          : $.evolve(
              recordingVoicePatch($.model, {
                voiceHandsFree: false,
                voicePointerType: pointerType ?? '',
                voicePressAt: at ?? 0,
                voicePressOrigin: { x, y },
              }),
            ).run(startVoiceCommand($.model.nativeLanguage))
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
            voiceHandsFree: true,
            voicePointerType: 'keyboard',
            voicePressOrigin: null,
            announcement: 'Hands-free listening active',
          })
          return $.evolve(patch).run(startVoiceCommand($.model.nativeLanguage))
        }
        const releaseMode = defaultVoiceReleaseMode($.model.voiceAutoSend)
        return $.evolve(transcribingVoicePatch(releaseMode)).run(releaseVoiceCommand())
      },
      FinishedVoiceAsEdit: ($) =>
        $.model.voicePhase !== 'recording'
          ? $.model
          : $.evolve(transcribingVoicePatch('edit')).run(releaseVoiceCommand()),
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
        let result = $.evolve({ errorBanner: null })
        for (const file of selected) result = result.run(PrepareAttachment.make({ file }))
        return result
      },
      AttachedImage: ($, { image }) =>
        $.evolve({
          pendingImages: [...$.model.pendingImages, image].slice(0, MAX_IMAGES_PER_MESSAGE),
          errorBanner: null,
        }),
      AttachedTextFile: ($, { name, text }) =>
        $.evolve({
          draft: appendDraftText($.model.draft, text, '\n\n'),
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
        return $.evolve({
          activeStream: null,
          messages: updateMessage($.model.messages, stream.assistantId, (msg) => ({ ...msg, status: 'done' })),
        })
      },
      ClickedClearChat: ($) =>
        $.evolve({
          messages: [],
          activeStream: null,
          pendingImages: [],
          speakingMessageId: null,
          showCard: null,
          errorBanner: null,
        }).run(StopSpeaking.make({})),
      ReceivedStreamDelta: ($, { assistantId, text }) =>
        $.evolve({
          messages: updateMessage($.model.messages, assistantId, (msg) => ({ ...msg, text: `${msg.text}${text}` })),
        }),
      CompletedStream: ($, { assistantId, model, source, speakText, pronunciation, speakLanguage }) => {
        const updated = $.evolve({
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
        })
        if ($.model.autoSpeak && speakText.length > 0) {
          return updated
            .evolve({ speakingMessageId: assistantId })
            .run(speakCommand(assistantId, speakText, speakLanguage))
        }
        return updated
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
      OpenedShowCard: ($, { target }) => $.evolve({ showCard: target }),
      ClosedShowCard: ($) => $.evolve({ showCard: null }),
    },
    subscriptions: appSubscriptions,
    view: renderAppShell,
  })
  .pipe(Component.provide(AppCommandsLayer))
