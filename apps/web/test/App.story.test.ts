import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App, AppMessage, SpeakTranslation, StopSpeaking, WarmupKokoro } from '../src/App.ts'

describe('App story', () => {
  it.effect('warms up Kokoro when auto-speak is enabled and speaks automatically on completion', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .send(AppMessage.ToggledAutoSpeak({ enabled: true }))
        .expectExact(WarmupKokoro)
        .resolve(WarmupKokoro, Component.noop)
        .send(AppMessage.UpdatedDraft({ value: 'Two coffees, please' }))
        .send(AppMessage.SubmittedMessage())
        .send(AppMessage.ReceivedStreamDelta({ assistantId: 'a-1', text: 'Dos cafés, por favor.' }))
        .send(
          AppMessage.CompletedStream({
            assistantId: 'a-1',
            model: 'qwen3.8-flash',
            speakText: 'Dos cafés, por favor.',
            speakLanguage: 'es',
          }),
        )
        .expectExact(SpeakTranslation)
        .resolve(SpeakTranslation, 'browser-speech')
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.lastEngine, 'browser-speech')
      assert.strictEqual(story.model.speakingMessageId, null)
    }),
  )

  it.effect('attaches images, switches mode, swaps languages, and stops audio when disabling auto-speak', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .send(AppMessage.ChangedMode({ mode: 'deep' }))
        .send(AppMessage.ClickedSwapLanguages())
        .send(
          AppMessage.AttachedImage({
            image: {
              id: 'img-1',
              name: 'menu.jpg',
              mimeType: 'image/jpeg',
              dataUrl: 'data:image/jpeg;base64,AAAA',
            },
          }),
        )
        .send(AppMessage.ToggledAutoSpeak({ enabled: false }))
        .expectExact(StopSpeaking)
        .resolve(StopSpeaking, Component.noop)
      assert.strictEqual(story.model.mode, 'deep')
      assert.strictEqual(story.model.nativeLanguage, 'es')
      assert.strictEqual(story.model.targetLanguage, 'en')
      assert.strictEqual(story.model.pendingImages.length, 1)
    }),
  )
})
