import { Command, Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, MAX_IMAGES_PER_MESSAGE } from '@simple-ai-translate/protocol'
import {
  PrepareAttachment,
  failModel,
  primeIfReady,
  releaseVoiceCommand,
  saveAndPrimeCommands,
  saveHistoryCommand,
  speakCommand,
  startVoiceCommand,
} from './AppCommandHelpers.ts'
import {
  AddNearbyFiles,
  AppCommandsLayer,
  CancelHoldVoice,
  CancelNearbyShare,
  CheckLocalAi,
  CheckShareLink,
  CheckVoiceSupport,
  ClearCopyDelay,
  CopyClipboard,
  DownloadOfflinePack,
  DownloadTripPack,
  DownloadVoicePack,
  EnableLocalAi,
  LoadHistory,
  LoadModelInventory,
  LoadReceivedNearbyFile,
  RemoveNearbyFile,
  RemoveOfflinePack,
  RemoveVoicePack,
  StartNearbyReceive,
  StartNearbySend,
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
  toggleMicLanguage,
  transcribingVoicePatch,
  updateMessage,
} from './AppReducers.ts'
import { renderAppShell } from './AppShellView.ts'
import { appSubscriptions } from './AppSubscriptions.ts'
import { defaultVoiceReleaseMode, isQuickMouseTap, resolveVoiceReleaseMode } from './voice/voiceGesture.ts'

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
        CheckShareLink.make({}).pipe(Command.map((code) => AppMessage.CompletedCheckShareLink({ code }))),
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
      CompletedLoadModelInventory: ($, { cachedVoices, whisperCached, fastTranslateCached, offlineLlmCached }) =>
        $.evolve({ cachedVoices: [...cachedVoices], whisperCached, fastTranslateCached, offlineLlmCached }),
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
      ClickedDownloadPack: ($, { pack }) =>
        $.evolve({ busyModelId: `pack:${pack}`, downloadPercent: 0, errorBanner: null }).run(
          DownloadOfflinePack.make({ pack }).pipe(
            Command.match({
              onSuccess: (done) => AppMessage.CompletedDownloadPack({ pack: done }),
              onFailure: failModel,
            }),
          ),
        ),
      CompletedDownloadPack: ($, { pack }) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          ...(pack === 'whisper'
            ? { whisperCached: true, voiceSupported: true, announcement: 'Whisper Base downloaded' }
            : pack === 'fast-translate'
              ? { fastTranslateCached: true, announcement: 'Fast translator ready' }
              : { offlineLlmCached: true, announcement: 'Qwen3 Smart AI ready' }),
        }),
      ClickedRemovePack: ($, { pack }) =>
        $.evolve({ busyModelId: `pack:${pack}`, downloadPercent: null, errorBanner: null }).run(
          RemoveOfflinePack.make({ pack }).pipe(
            Command.match({
              onSuccess: (done) => AppMessage.CompletedRemovePack({ pack: done }),
              onFailure: failModel,
            }),
          ),
        ),
      CompletedRemovePack: ($, { pack }) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          ...(pack === 'whisper'
            ? { whisperCached: false, announcement: 'Whisper removed' }
            : pack === 'fast-translate'
              ? { fastTranslateCached: false, announcement: 'Fast translator removed' }
              : { offlineLlmCached: false, announcement: 'Qwen3 Smart AI removed' }),
        }),
      ReceivedDownloadProgress: ($, { percent }) => $.evolve({ downloadPercent: percent }),
      ClickedDownloadTripPack: ($) => {
        const missingLanguages = activeLanguagesOf($.model).filter((code) => !$.model.cachedVoices.includes(code))
        return $.evolve({ busyModelId: 'pack:trip', downloadPercent: null, errorBanner: null }).run(
          DownloadTripPack.make({
            languages: missingLanguages,
            includeWhisper: !$.model.whisperCached,
            includeFastTranslate: !$.model.fastTranslateCached,
          }).pipe(
            Command.match({ onSuccess: (inv) => AppMessage.CompletedDownloadTripPack(inv), onFailure: failModel }),
          ),
        )
      },
      CompletedDownloadTripPack: ($, { cachedVoices, whisperCached, fastTranslateCached, offlineLlmCached }) =>
        $.evolve({
          busyModelId: null,
          downloadPercent: null,
          cachedVoices: [...cachedVoices],
          whisperCached,
          fastTranslateCached,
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
      CompletedCheckShareLink: ($, { code }) =>
        code === null
          ? $.model
          : $.evolve({ settingsTab: 'nearby', nearbyMode: 'receive', nearbyJoinCode: code }).run(
              StartNearbyReceive.make({ code }).pipe(
                Command.match({ onSuccess: () => Component.noop, onFailure: failModel }),
              ),
            ),
      SelectedNearbyMode: ($, { mode }) => $.evolve({ nearbyMode: mode }),
      ToggledNearbyPack: ($, { pack }) =>
        $.evolve({
          nearbySelectedPacks: $.model.nearbySelectedPacks.includes(pack)
            ? $.model.nearbySelectedPacks.filter((item) => item !== pack)
            : [...$.model.nearbySelectedPacks, pack],
        }),
      PickedNearbyFiles: ($, { files }) =>
        $.run(
          AddNearbyFiles.make({ files: [...files] }).pipe(
            Command.map((queued) => AppMessage.UpdatedNearbyQueuedFiles({ files: [...queued] })),
          ),
        ),
      RemovedNearbyFile: ($, { id }) =>
        $.run(
          RemoveNearbyFile.make({ id }).pipe(
            Command.map((queued) => AppMessage.UpdatedNearbyQueuedFiles({ files: [...queued] })),
          ),
        ),
      UpdatedNearbyQueuedFiles: ($, { files }) => $.evolve({ nearbyQueuedFiles: [...files] }),
      ClickedStartNearbySend: ($) =>
        $.run(
          StartNearbySend.make({ packs: [...$.model.nearbySelectedPacks] }).pipe(
            Command.match({ onSuccess: () => Component.noop, onFailure: failModel }),
          ),
        ),
      UpdatedNearbyJoinCode: ($, { code }) => $.evolve({ nearbyJoinCode: code.slice(0, 6) }),
      ClickedStartNearbyReceive: ($) =>
        $.run(
          StartNearbyReceive.make({ code: $.model.nearbyJoinCode }).pipe(
            Command.match({ onSuccess: () => Component.noop, onFailure: failModel }),
          ),
        ),
      ClickedCancelNearby: ($) => $.run(CancelNearbyShare.make({})),
      ReceivedNearbyUpdate: ($, { snapshot }) => {
        const next = $.evolve({ nearby: snapshot })
        return snapshot.phase === 'done' && snapshot.installedModels
          ? next.run(
              LoadModelInventory.make({}).pipe(Command.map((inv) => AppMessage.CompletedLoadModelInventory(inv))),
            )
          : next
      },
      ClickedTranslateNearbyFile: ($, { id }) =>
        $.evolve({ settingsTab: null, keyboardOpen: true }).run(
          LoadReceivedNearbyFile.make({ id }).pipe(
            Command.map((file) => (file !== null ? AppMessage.PickedFiles({ files: [file] }) : Component.noop)),
          ),
        ),
    },
    subscriptions: appSubscriptions,
    view: renderAppShell,
  })
  .pipe(Component.provide(AppCommandsLayer))
