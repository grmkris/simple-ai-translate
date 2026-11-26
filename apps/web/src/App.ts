import { Command, Component, Subscription, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import {
  ChatMode,
  ChatRequest,
  ImageAttachment,
  LANGUAGE_LABELS,
  LanguageCode,
  MAX_IMAGES_PER_MESSAGE,
  type ChatStreamEvent,
  type ChatTurn,
} from '@simple-ai-translate/protocol'
import { Effect, Layer, Match, Schema, Stream } from 'effect'
import * as styles from './App.styles.ts'
import { renderComposer, renderEmptyState, renderHeader, renderMessage } from './AppViews.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { prepareImageAttachment } from './chat/ImageAttachment.ts'
import { styled } from './Styled.ts'
import { SpeechSynthesizer, TtsEngineKind, TtsFailure } from './tts/TtsService.ts'
import { announceStatus, uiSdkLoaded } from './ui-sdk/Elements.ts'

const ThreadMessage = Schema.Struct({
  id: Schema.String,
  role: Schema.Literals(['user', 'assistant']),
  text: Schema.String,
  images: Schema.Array(ImageAttachment),
  status: Schema.Literals(['done', 'streaming', 'error']),
  model: Schema.String,
  speakText: Schema.String,
  speakLanguage: LanguageCode,
})

const ActiveStream = Schema.Struct({
  streamId: Schema.String,
  assistantId: Schema.String,
  request: ChatRequest,
})

export const AppModel = Schema.Struct({
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  mode: ChatMode,
  autoSpeak: Schema.Boolean,
  draft: Schema.String,
  pendingImages: Schema.Array(ImageAttachment),
  messages: Schema.Array(ThreadMessage),
  activeStream: Schema.NullOr(ActiveStream),
  speakingMessageId: Schema.NullOr(Schema.String),
  lastEngine: Schema.NullOr(TtsEngineKind),
  copiedMessageId: Schema.NullOr(Schema.String),
  errorBanner: Schema.NullOr(Schema.String),
  sequence: Schema.Int,
})
export type AppModel = typeof AppModel.Type

export const AppMessage = UiSchema.TaggedEnum({
  ChangedNativeLanguage: { language: LanguageCode },
  ChangedTargetLanguage: { language: LanguageCode },
  ClickedSwapLanguages: {},
  ChangedMode: { mode: ChatMode },
  ToggledAutoSpeak: { enabled: Schema.Boolean },
  UpdatedDraft: { value: Schema.String },
  SelectedStarterPrompt: { prompt: Schema.String },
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
    speakText: Schema.String,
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
})

export class WarmupKokoro extends Command.Service<WarmupKokoro>()('WarmupKokoro', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return () => tts.warmupKokoro().pipe(Effect.as(Component.noop))
    }),
  )
}

export class SpeakTranslation extends Command.Service<SpeakTranslation>()('SpeakTranslation', {
  args: {
    messageId: Schema.String,
    text: Schema.String,
    language: LanguageCode,
  },
  success: TtsEngineKind,
  error: TtsFailure,
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return ({ text, language }) => tts.speak({ text, language }).pipe(Effect.map(({ engine }) => engine))
    }),
  )
}

export class StopSpeaking extends Command.Service<StopSpeaking>()('StopSpeaking', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const tts = yield* SpeechSynthesizer
      return () => tts.stop().pipe(Effect.as(Component.noop))
    }),
  )
}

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

const CopyText = Command.make(
  'CopyText',
  { args: { messageId: Schema.String, text: Schema.String } },
  ({ messageId, text }) =>
    Effect.tryPromise({
      try: async () => {
        if (typeof navigator !== 'undefined' && 'clipboard' in navigator) {
          await navigator.clipboard.writeText(text)
        }
      },
      catch: () => undefined,
    }).pipe(Effect.ignore, Effect.as(AppMessage.CompletedCopy({ messageId }))),
)

const ClearCopyBadge = Command.make('ClearCopyBadge', { args: {} }, () =>
  Effect.sleep('1500 millis').pipe(Effect.as(AppMessage.ClearedCopyIndicator())),
)

const speakCommand = (messageId: string, text: string, language: LanguageCode) =>
  SpeakTranslation.make({ messageId, text, language }).pipe(
    Command.match({
      onSuccess: (engine) => AppMessage.CompletedSpeak({ messageId, engine }),
      onFailure: (error) => AppMessage.FailedSpeak({ reason: error.reason }),
    }),
  )

const toHistoryTurns = (messages: ReadonlyArray<typeof ThreadMessage.Type>): ReadonlyArray<ChatTurn> =>
  messages
    .filter((entry) => entry.status === 'done')
    .map((entry) => ({ role: entry.role, text: entry.text, images: [...entry.images] }))

const updateMessage = (
  messages: ReadonlyArray<typeof ThreadMessage.Type>,
  id: string,
  updater: (message: typeof ThreadMessage.Type) => typeof ThreadMessage.Type,
) => messages.map((message) => (message.id === id ? updater(message) : message))

const startSubmit = (model: AppModel, overridePrompt?: string) => {
  const text = (overridePrompt ?? model.draft).trim()
  const images = overridePrompt === undefined ? model.pendingImages : []
  if (text.length === 0 && images.length === 0) return null
  const nextSeq = model.sequence + 1
  const userId = `u-${String(nextSeq)}`
  const assistantId = `a-${String(nextSeq)}`
  const userEntry: typeof ThreadMessage.Type = {
    id: userId,
    role: 'user',
    text,
    images: [...images],
    status: 'done',
    model: '',
    speakText: '',
    speakLanguage: model.nativeLanguage,
  }
  const assistantEntry: typeof ThreadMessage.Type = {
    id: assistantId,
    role: 'assistant',
    text: '',
    images: [],
    status: 'streaming',
    model: '',
    speakText: '',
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

const mapStreamEvent = (assistantId: string) =>
  Match.type<ChatStreamEvent>().pipe(
    Match.tag('Delta', ({ text }) => AppMessage.ReceivedStreamDelta({ assistantId, text })),
    Match.tag('Done', ({ model, speakText, speakLanguage }) =>
      AppMessage.CompletedStream({ assistantId, model, speakText, speakLanguage }),
    ),
    Match.tag('Error', ({ message }) => AppMessage.FailedStream({ assistantId, message })),
    Match.exhaustive,
  )

const AppCommandsLayer = Layer.mergeAll(WarmupKokoro.layer, SpeakTranslation.layer, StopSpeaking.layer)

export const App = Html.component({
  name: 'App',
  model: AppModel,
  message: AppMessage,
})
  .make({
    init: () => ({
      nativeLanguage: 'en',
      targetLanguage: 'es',
      mode: 'instant',
      autoSpeak: false,
      draft: '',
      pendingImages: [],
      messages: [],
      activeStream: null,
      speakingMessageId: null,
      lastEngine: null,
      copiedMessageId: null,
      errorBanner: null,
      sequence: 0,
    }),
    update: {
      ChangedNativeLanguage: ($, { language }) => $.evolve({ nativeLanguage: language }),
      ChangedTargetLanguage: ($, { language }) => $.evolve({ targetLanguage: language }),
      ClickedSwapLanguages: ($) =>
        $.evolve({
          nativeLanguage: $.model.targetLanguage,
          targetLanguage: $.model.nativeLanguage,
        }),
      ChangedMode: ($, { mode }) => $.evolve({ mode }),
      ToggledAutoSpeak: ($, { enabled }) => {
        announceStatus(enabled ? 'Auto-speak enabled' : 'Auto-speak disabled')
        const next = $.evolve({ autoSpeak: enabled, errorBanner: null })
        return enabled ? next.run(WarmupKokoro.make({})) : next.run(StopSpeaking.make({}))
      },
      UpdatedDraft: ($, { value }) => $.evolve({ draft: value }),
      SelectedStarterPrompt: ($, { prompt }) => {
        const submitted = startSubmit($.model, prompt)
        return submitted === null ? $.model : $.evolve(submitted)
      },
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
        $.evolve({
          pendingImages: $.model.pendingImages.filter((item) => item.id !== id),
        }),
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
          errorBanner: null,
        }).run(StopSpeaking.make({})),
      ReceivedStreamDelta: ($, { assistantId, text }) =>
        $.evolve({
          messages: updateMessage($.model.messages, assistantId, (msg) => ({ ...msg, text: `${msg.text}${text}` })),
        }),
      CompletedStream: ($, { assistantId, model, speakText, speakLanguage }) => {
        announceStatus(`Translation ready in ${LANGUAGE_LABELS[speakLanguage]}`)
        const updated = $.evolve({
          activeStream: null,
          messages: updateMessage($.model.messages, assistantId, (msg) => ({
            ...msg,
            status: 'done',
            model,
            speakText,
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
      CompletedSpeak: ($, { messageId, engine }) =>
        $.evolve({
          speakingMessageId: $.model.speakingMessageId === messageId ? null : $.model.speakingMessageId,
          lastEngine: engine,
        }),
      FailedSpeak: ($, { reason }) => $.evolve({ speakingMessageId: null, errorBanner: reason }),
      ClickedCopy: ($, { messageId, text }) => $.run(CopyText.make({ messageId, text })),
      CompletedCopy: ($, { messageId }) => $.evolve({ copiedMessageId: messageId }).run(ClearCopyBadge.make({})),
      ClearedCopyIndicator: ($) => $.evolve({ copiedMessageId: null }),
    },
    subscriptions: ({ model }) => {
      const active = model.activeStream
      if (active === null) return []
      return [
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
      ]
    },
    view: (h, model) =>
      styled(h.div, styles.shell())
        .attr('data-ui-sdk', uiSdkLoaded ? 'ready' : 'ssr')
        .children(
          renderHeader(h, {
            nativeLanguage: model.nativeLanguage,
            targetLanguage: model.targetLanguage,
            mode: model.mode,
            autoSpeak: model.autoSpeak,
            lastEngine: model.lastEngine,
            hasMessages: model.messages.length > 0,
            handlers: {
              onNativeChange: (language) => AppMessage.ChangedNativeLanguage({ language }),
              onTargetChange: (language) => AppMessage.ChangedTargetLanguage({ language }),
              onSwap: AppMessage.ClickedSwapLanguages(),
              onModeChange: (mode) => AppMessage.ChangedMode({ mode }),
              onAutoSpeakChange: (enabled) => AppMessage.ToggledAutoSpeak({ enabled }),
              onClear: AppMessage.ClickedClearChat(),
            },
          }),
          styled(h.main, styles.threadScroll()).children(
            styled(h.div, styles.threadInner()).children(
              model.errorBanner !== null &&
                styled(h.div, styles.errorBanner()).attr('role', 'alert').children(model.errorBanner),
              ...(model.messages.length === 0
                ? [
                    renderEmptyState(h, {
                      nativeLanguage: model.nativeLanguage,
                      targetLanguage: model.targetLanguage,
                      onPickStarter: (prompt) => AppMessage.SelectedStarterPrompt({ prompt }),
                    }),
                  ]
                : model.messages.map((message) =>
                    renderMessage(h, message, {
                      speakingMessageId: model.speakingMessageId,
                      copiedMessageId: model.copiedMessageId,
                      onSpeak: (messageId, text, language) => AppMessage.ClickedSpeak({ messageId, text, language }),
                      onStopSpeak: AppMessage.ClickedStopSpeak(),
                      onCopy: (messageId, text) => AppMessage.ClickedCopy({ messageId, text }),
                    }),
                  )),
            ),
          ),
          renderComposer(h, {
            nativeLanguage: model.nativeLanguage,
            targetLanguage: model.targetLanguage,
            draft: model.draft,
            pendingImages: model.pendingImages,
            isStreaming: model.activeStream !== null,
            handlers: {
              onPickFiles: (files) => AppMessage.PickedFiles({ files }),
              onRemoveImage: (id) => AppMessage.RemovedPendingImage({ id }),
              onDraftChange: (value) => AppMessage.UpdatedDraft({ value }),
              onSubmit: AppMessage.SubmittedMessage(),
              onStop: AppMessage.ClickedStopStream(),
            },
          }),
        ),
  })
  .pipe(Component.provide(AppCommandsLayer))
