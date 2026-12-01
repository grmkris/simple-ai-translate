import {
  ProviderUnavailable,
  type ChatError,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Stream } from 'effect'
import { makeListenerStream, type DownloadProgress } from '../workers/webgpu.ts'
import { makeBrowserFastTranslateClient, type FastTranslateClient } from './FastTranslateClient.ts'

export interface ChatTransportService {
  readonly checkTranslatorCached: () => Effect.Effect<boolean>
  readonly downloadTranslator: () => Effect.Effect<void, ProviderUnavailable>
  readonly removeTranslator: () => Effect.Effect<void, ProviderUnavailable>
  readonly downloadProgressStream: () => Stream.Stream<DownloadProgress>
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ChatError>
}

export const makeOfflineTransport = (translator: FastTranslateClient): ChatTransportService => {
  const progressListeners = new Set<(progress: DownloadProgress) => void>()
  const emitProgress = (progress: DownloadProgress) => {
    for (const listener of progressListeners) listener(progress)
  }

  return {
    checkTranslatorCached: () => Effect.promise(() => translator.checkCached()),
    downloadTranslator: () =>
      Effect.tryPromise({
        try: () => translator.download(emitProgress),
        catch: (error) =>
          new ProviderUnavailable({
            reason: error instanceof Error ? error.message : 'Could not download offline translator.',
          }),
      }),
    removeTranslator: () =>
      Effect.tryPromise({
        try: () => translator.remove(),
        catch: (error) =>
          new ProviderUnavailable({
            reason: error instanceof Error ? error.message : 'Could not remove offline translator.',
          }),
      }),
    downloadProgressStream: () => makeListenerStream(progressListeners),
    stream: (request) => translator.stream(request),
  }
}

export class ChatTransport extends Context.Service<ChatTransport, ChatTransportService>()(
  '@simple-ai-translate/web/ChatTransport',
) {
  static readonly layerLive = Layer.sync(ChatTransport, () => makeOfflineTransport(makeBrowserFastTranslateClient()))

  static readonly layerTest = (events: ReadonlyArray<ChatStreamEvent>, initialCached = true) => {
    let cached = initialCached
    return Layer.succeed(
      ChatTransport,
      ChatTransport.of({
        checkTranslatorCached: () => Effect.sync(() => cached),
        downloadTranslator: () =>
          Effect.sync(() => {
            cached = true
          }),
        removeTranslator: () =>
          Effect.sync(() => {
            cached = false
          }),
        downloadProgressStream: () => Stream.empty,
        stream: () => Stream.fromIterable(events),
      }),
    )
  }
}
