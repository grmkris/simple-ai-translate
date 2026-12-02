import { Command, Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS } from '@simple-ai-translate/protocol'
import {
  downloadPackCommand,
  releaseVoiceCommand,
  removePackCommand,
  saveHistoryCommand,
  speakCommand,
  startVoiceCommand,
} from './AppCommandHelpers.ts'
import {
  AppCommandsLayer,
  CancelHoldVoice,
  CheckVoiceSupport,
  ClearCopyDelay,
  CopyClipboard,
  LoadHistory,
  LoadModelInventory,
  StopSpeaking,
} from './AppCommands.ts'
import { AppMessage, AppModel, INITIAL_APP_MODEL } from './AppModel.ts'
import {
  applyDownloadedPack,
  applyPersistedSession,
  applyPickedLanguage,
  applyRemovedPack,
  completeVoiceModel,
  idleVoicePatch,
  recordingVoicePatch,
  startSubmit,
  swapLanguagePair,
  toggleMicLanguage,
  transcribingVoicePatch,
  updateMessage,
} from './AppReducers.ts'
import { renderAppShell } from './AppShellView.ts'
import { appSubscriptions } from './AppSubscriptions.ts'
import { defaultVoiceReleaseMode, isQuickVoiceTap, resolveVoiceReleaseMode } from './voice/voiceGesture.ts'
import { STARTING_DOWNLOAD_PROGRESS } from './workers/webgpu.ts'

export const App = Html.component({
  name: 'App',
  model: AppModel,
  message: AppMessage,
})
  .make({
    init: ($) =>
      $.set(INITIAL_APP_MODEL).run(
        CheckVoiceSupport.make({}).pipe(Command.map((supported) => AppMessage.CompletedCheckVoice({ supported }))),
        LoadModelInventory.make({}).pipe(Command.map((inv) => AppMessage.CompletedLoadModelInventory(inv))),
        LoadHistory.make({}).pipe(Command.map((session) => AppMessage.CompletedLoadHistory({ session }))),
      ),
    update: {
      CompletedCheckVoice: ($, { supported }) => $.evolve({ voiceSupported: supported }),
      CompletedLoadModelInventory: ($, { translatorCached, whisperCached, resumableTranslatorBytes }) => {
        const jumpToResume =
          !translatorCached &&
          resumableTranslatorBytes >= 1_000_000 &&
          !$.model.onboardingDismissed &&
          $.model.messages.length === 0
        return $.evolve({
          inventoryLoaded: true,
          translatorCached,
          whisperCached,
          resumableTranslatorBytes,
          ...(jumpToResume ? { onboardingStep: 'download' as const } : {}),
        })
      },
      CompletedLoadHistory: ($, { session }) => $.set(applyPersistedSession($.model, session)),
      OpenedSettingsSheet: ($, { tab }) =>
        $.evolve({ settingsTab: tab, languagePickerSlot: null, showCard: null, errorBanner: null }),
      ClosedSettingsSheet: ($) => $.evolve({ settingsTab: null }),
      OpenedLanguagePicker: ($, { slot }) =>
        $.evolve({ languagePickerSlot: slot, languageQuery: '', settingsTab: null, showCard: null }),
      UpdatedLanguageQuery: ($, { query }) => $.evolve({ languageQuery: query }),
      ClosedLanguagePicker: ($) => $.evolve({ languagePickerSlot: null, languageQuery: '' }),
      PickedLanguage: ($, { language }) => {
        const { next, changed } = applyPickedLanguage($.model, language)
        return changed ? $.set(next).run(saveHistoryCommand(next)) : $.set(next)
      },
      ToggledMicLanguage: ($, { language }) => {
        const { next, changed } = toggleMicLanguage($.model, language)
        return changed ? $.set(next).run(saveHistoryCommand(next)) : $.model
      },
      ToggledKeyboard: ($, { open }) => $.evolve({ keyboardOpen: open }),
      ClickedDownloadPack: ($, { pack }) =>
        $.evolve({ busyModelId: `pack:${pack}`, downloadProgress: STARTING_DOWNLOAD_PROGRESS, errorBanner: null }).run(
          downloadPackCommand(pack),
        ),
      CompletedDownloadPack: ($, { pack }) => {
        const next = applyDownloadedPack($.model, pack)
        return next.onboardingDismissed !== $.model.onboardingDismissed
          ? $.set(next).run(saveHistoryCommand(next))
          : $.set(next)
      },
      ClickedRemovePack: ($, { pack }) =>
        $.evolve({ busyModelId: `pack:${pack}`, downloadProgress: null, errorBanner: null }).run(
          removePackCommand(pack),
        ),
      CompletedRemovePack: ($, { pack }) => $.set(applyRemovedPack($.model, pack)),
      ReceivedDownloadProgress: ($, { progress }) => $.evolve({ downloadProgress: progress }),
      FailedModelAction: ($, { reason }) =>
        $.evolve({ busyModelId: null, downloadProgress: null, errorBanner: reason }),
      RemovedExtraLanguage: ($, { language }) => {
        const next = {
          ...$.model,
          extraTargetLanguages: $.model.extraTargetLanguages.filter((code) => code !== language),
        }
        return $.set(next).run(saveHistoryCommand(next))
      },
      ClickedSwapLanguages: ($) => {
        const next = swapLanguagePair($.model)
        return $.set(next).run(saveHistoryCommand(next))
      },
      ToggledAutoSpeak: ($, { enabled }) => {
        const next = {
          ...$.model,
          autoSpeak: enabled,
          announcement: enabled ? 'Auto-speak enabled' : 'Auto-speak disabled',
          errorBanner: null,
        }
        return enabled
          ? $.set(next).run(saveHistoryCommand(next))
          : $.set(next).run(saveHistoryCommand(next), StopSpeaking.make({}))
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
      SelectedStarterPrompt: ($, { prompt }) => {
        const submitted = startSubmit($.model, { overridePrompt: prompt })
        return submitted === null ? $.model : $.evolve(submitted)
      },
      PressedHoldVoice: ($, { x, y, language, at }) => {
        const voiceLang = language ?? $.model.nativeLanguage
        if ($.model.voicePhase === 'recording' && $.model.voiceHandsFree) {
          return $.evolve(transcribingVoicePatch(defaultVoiceReleaseMode($.model.voiceAutoSend))).run(
            releaseVoiceCommand(),
          )
        }
        return $.model.voicePhase !== 'idle'
          ? $.model
          : $.evolve({
              ...recordingVoicePatch($.model, {
                activeVoiceLanguage: voiceLang,
                voiceHandsFree: false,
                voicePressAt: at ?? 0,
                voicePressOrigin: { x, y },
              }),
              speakingMessageId: null,
            }).run(...($.model.speakingMessageId !== null ? [StopSpeaking.make({})] : []), startVoiceCommand(voiceLang))
      },
      MovedHoldVoice: ($, { x, y }) => {
        if ($.model.voicePhase !== 'recording' || $.model.voiceHandsFree) return $.model
        const mode = resolveVoiceReleaseMode($.model.voicePressOrigin, { x, y }, $.model.voiceAutoSend)
        return mode === $.model.voiceReleaseMode ? $.model : $.evolve({ voiceReleaseMode: mode })
      },
      ReleasedHoldVoice: ($, { x, y, at }) => {
        if ($.model.voicePhase !== 'recording' || $.model.voiceHandsFree) return $.model
        const point = x !== undefined && y !== undefined ? { x, y } : undefined
        if (isQuickVoiceTap($.model.voicePressOrigin, point, $.model.voicePressAt, at)) {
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
            voicePressOrigin: null,
            announcement: 'Hands-free listening active',
          })
          return $.evolve(patch).run(
            ...($.model.speakingMessageId !== null ? [StopSpeaking.make({})] : []),
            startVoiceCommand($.model.nativeLanguage),
          )
        }
        return $.evolve(transcribingVoicePatch(defaultVoiceReleaseMode($.model.voiceAutoSend))).run(
          releaseVoiceCommand(),
        )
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
      CompletedStream: ($, { assistantId, model, speakText, speakLanguage }) => {
        const next: AppModel = {
          ...$.model,
          activeStream: null,
          announcement: `Translation ready in ${LANGUAGE_LABELS[speakLanguage]}`,
          messages: updateMessage($.model.messages, assistantId, (msg) => ({
            ...msg,
            status: 'done',
            model,
            speakText,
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
      CompletedSpeak: ($, { messageId }) =>
        $.evolve({
          speakingMessageId: $.model.speakingMessageId === messageId ? null : $.model.speakingMessageId,
        }),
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
      SetOnboardingStep: ($, { step }) => $.evolve({ onboardingStep: step, errorBanner: null }),
    },
    subscriptions: appSubscriptions,
    view: renderAppShell,
  })
  .pipe(Component.provide(AppCommandsLayer))
