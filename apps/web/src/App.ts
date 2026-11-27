import { Command, Component, Subscription } from '@effect/ui'
import { Html, HtmlSubscription } from '@effect/ui/html'
import {
  LANGUAGES,
  LANGUAGE_LABELS,
  MAX_EXTRA_TARGET_LANGUAGES,
  MAX_IMAGES_PER_MESSAGE,
} from '@simple-ai-translate/protocol'
import type { ChatStreamEvent, LanguageCode } from '@simple-ai-translate/protocol'
import { Effect, Match, Schema, Stream } from 'effect'
import {
  AppCommandsLayer,
  CancelHoldVoice,
  CheckLocalAi,
  CheckVoiceSupport,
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
import { AppMessage, AppModel, activeLanguagesOf, startSubmit, updateMessage } from './AppModel.ts'
import { renderAppShell } from './AppShellView.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { prepareImageAttachment } from './chat/ImageAttachment.ts'
import { SpeechInput } from './voice/SpeechInput.ts'

const PrepareImage = Command.make(
  'PrepareImage',
  { args: { file: Schema.instanceOf(File) }, mode: 'concurrent' },
  ({ file }) =>
    prepareImageAttachment(file).pipe(
      Effect.match({
        onSuccess: (image) => AppMessage.AttachedImage({ image }),
        onFailure: (error) => AppMessage.FailedAttachImage({ reason: error.reason }),
      }),
    ),
)

const CopyText = Command.make('CopyText', { args: { key: Schema.String, text: Schema.String } }, ({ key, text }) =>
  Effect.tryPromise({
    try: async () => {
      if (typeof navigator !== 'undefined' && 'clipboard' in navigator) {
        await navigator.clipboard.writeText(text)
      }
    },
    catch: () => undefined,
  }).pipe(Effect.ignore, Effect.as(AppMessage.CompletedCopy({ key }))),
)

const ClearCopyBadge = Command.make('ClearCopyBadge', { args: {} }, () =>
  Effect.sleep('1500 millis').pipe(Effect.as(AppMessage.ClearedCopyIndicator())),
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

const mapStreamEvent = (assistantId: string) =>
  Match.type<ChatStreamEvent>().pipe(
    Match.tag('Delta', ({ text }) => AppMessage.ReceivedStreamDelta({ assistantId, text })),
    Match.tag('Done', ({ model, source, speakText, pronunciation, speakLanguage }) =>
      AppMessage.CompletedStream({ assistantId, model, source, speakText, pronunciation, speakLanguage }),
    ),
    Match.tag('Error', ({ message }) => AppMessage.FailedStream({ assistantId, message })),
    Match.exhaustive,
  )

export const App = Html.component({
  name: 'App',
  model: AppModel,
  message: AppMessage,
})
  .make({
    init: ($) =>
      $.set({
        nativeLanguage: 'en',
        targetLanguage: 'es',
        extraTargetLanguages: [],
        mode: 'instant',
        localAiStatus: 'checking',
        voiceSupported: false,
        voicePhase: 'idle',
        liveTranscript: '',
        lastVoiceEngine: null,
        cachedVoices: [],
        whisperCached: false,
        busyModelId: null,
        modelsSheetOpen: false,
        optionsSheetOpen: false,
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
      }).run(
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
      OpenedModelsSheet: ($) => $.evolve({ modelsSheetOpen: true, optionsSheetOpen: false, errorBanner: null }),
      ClosedModelsSheet: ($) => $.evolve({ modelsSheetOpen: false }),
      OpenedOptionsSheet: ($) => $.evolve({ optionsSheetOpen: true, modelsSheetOpen: false, errorBanner: null }),
      ClosedOptionsSheet: ($) => $.evolve({ optionsSheetOpen: false }),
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
        const next = $.evolve({ nativeLanguage: nextNative, targetLanguage: nextTarget, extraTargetLanguages: extras })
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
      UpdatedDraft: ($, { value }) => $.evolve({ draft: value }),
      SelectedStarterPrompt: ($, { prompt }) => {
        const submitted = startSubmit($.model, prompt)
        return submitted === null ? $.model : $.evolve(submitted)
      },
      PressedHoldVoice: ($) => {
        if ($.model.voicePhase !== 'idle') return $.model
        const nativeInfo = LANGUAGES[$.model.nativeLanguage]
        return $.evolve({ voicePhase: 'recording', liveTranscript: '', errorBanner: null }).run(
          StartHoldVoice.make({
            bcp47: nativeInfo.bcp47,
            languageLabel: nativeInfo.label,
            whisperLanguage: nativeInfo.whisperLanguage,
          }).pipe(
            Command.match({
              onSuccess: () => Component.noop,
              onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
            }),
          ),
        )
      },
      ReleasedHoldVoice: ($) => {
        if ($.model.voicePhase !== 'recording') return $.model
        return $.evolve({ voicePhase: 'transcribing' }).run(
          ReleaseHoldVoice.make({}).pipe(
            Command.match({
              onSuccess: ({ transcript, engine }) => AppMessage.CompletedVoiceTranscription({ transcript, engine }),
              onFailure: (error) => AppMessage.FailedVoiceInput({ reason: error.reason }),
            }),
          ),
        )
      },
      CancelledHoldVoice: ($) =>
        $.model.voicePhase === 'idle'
          ? $.model
          : $.evolve({ voicePhase: 'idle', liveTranscript: '' }).run(CancelHoldVoice.make({})),
      ReceivedLiveTranscript: ($, { text }) =>
        $.model.voicePhase === 'recording' ? $.evolve({ liveTranscript: text }) : $.model,
      CompletedVoiceTranscription: ($, { transcript, engine }) => {
        const clean = transcript.trim()
        if (clean.length === 0) return $.evolve({ voicePhase: 'idle', liveTranscript: '', lastVoiceEngine: engine })
        const nextDraft = $.model.draft.trim().length > 0 ? `${$.model.draft.trim()} ${clean}` : clean
        return $.evolve({
          voicePhase: 'idle',
          liveTranscript: '',
          lastVoiceEngine: engine,
          draft: nextDraft,
          announcement: 'Voice transcribed into message box',
        })
      },
      FailedVoiceInput: ($, { reason }) => $.evolve({ voicePhase: 'idle', liveTranscript: '', errorBanner: reason }),
      PickedFiles: ($, { files }) => {
        const remaining = Math.max(0, MAX_IMAGES_PER_MESSAGE - $.model.pendingImages.length)
        const selected = files.slice(0, remaining)
        if (selected.length === 0) return $.model
        let result = $.evolve({ errorBanner: null })
        for (const file of selected) result = result.run(PrepareImage.make({ file }))
        return result
      },
      AttachedImage: ($, { image }) =>
        $.evolve({
          pendingImages: [...$.model.pendingImages, image].slice(0, MAX_IMAGES_PER_MESSAGE),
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
      ClickedCopy: ($, { key, text }) => $.run(CopyText.make({ key, text })),
      CompletedCopy: ($, { key }) => $.evolve({ copiedKey: key }).run(ClearCopyBadge.make({})),
      ClearedCopyIndicator: ($) => $.evolve({ copiedKey: null }),
      OpenedShowCard: ($, { target }) => $.evolve({ showCard: target }),
      ClosedShowCard: ($) => $.evolve({ showCard: null }),
    },
    subscriptions: ({ model }) => {
      const active = model.activeStream
      return [
        active !== null &&
          Subscription.make(
            active.streamId,
            Stream.unwrap(
              Effect.gen(function* () {
                const transport = yield* ChatTransport
                return transport.stream(active.request).pipe(
                  Stream.map(mapStreamEvent(active.assistantId)),
                  Stream.catch((error) =>
                    Stream.succeed(AppMessage.FailedStream({ assistantId: active.assistantId, message: error.reason })),
                  ),
                )
              }),
            ),
          ),
        model.voicePhase === 'recording' &&
          Subscription.make(
            'voice-live-transcript',
            Stream.unwrap(
              Effect.gen(function* () {
                const voice = yield* SpeechInput
                return voice.interimStream().pipe(Stream.map((text) => AppMessage.ReceivedLiveTranscript({ text })))
              }),
            ),
          ),
        model.voicePhase === 'recording' &&
          HtmlSubscription.onDocument('pointerup', () => AppMessage.ReleasedHoldVoice()),
        model.voicePhase === 'recording' &&
          HtmlSubscription.onDocument('pointercancel', () => AppMessage.CancelledHoldVoice()),
        model.showCard !== null &&
          HtmlSubscription.onDocument('keydown', ({ key }) =>
            key === 'Escape' ? AppMessage.ClosedShowCard() : undefined,
          ),
        model.modelsSheetOpen &&
          HtmlSubscription.onDocument('keydown', ({ key }) =>
            key === 'Escape' ? AppMessage.ClosedModelsSheet() : undefined,
          ),
        model.optionsSheetOpen &&
          HtmlSubscription.onDocument('keydown', ({ key }) =>
            key === 'Escape' ? AppMessage.ClosedOptionsSheet() : undefined,
          ),
      ]
    },
    view: renderAppShell,
  })
  .pipe(Component.provide(AppCommandsLayer))
