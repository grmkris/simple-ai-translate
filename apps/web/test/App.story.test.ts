import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import {
  CheckLocalAi,
  CheckVoiceSupport,
  EnableLocalAi,
  ListenVoice,
  PrimeLocalAi,
  SpeakTranslation,
  StopSpeaking,
  WarmupKokoro,
} from '../src/AppCommands.ts'
import { AppMessage } from '../src/AppModel.ts'

describe('App story', () => {
  it.effect('checks local AI and voice on boot, primes ready model, and auto-speaks completed replies', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckLocalAi, CheckVoiceSupport)
        .resolve(CheckLocalAi, 'ready')
        .resolve(CheckVoiceSupport, true)
        .expectExact(PrimeLocalAi)
        .resolve(PrimeLocalAi, Component.noop)
        .send(AppMessage.ToggledAutoSpeak({ enabled: true }))
        .expectExact(WarmupKokoro)
        .resolve(WarmupKokoro, Component.noop)
        .send(AppMessage.UpdatedDraft({ value: 'Two coffees, please' }))
        .send(AppMessage.SubmittedMessage())
        .send(AppMessage.ReceivedStreamDelta({ assistantId: 'a-1', text: 'Dos cafés, por favor.' }))
        .send(
          AppMessage.CompletedStream({
            assistantId: 'a-1',
            model: 'gemini-nano',
            source: 'local',
            speakText: 'Dos cafés, por favor.',
            pronunciation: 'dohs kah-FEHS, pohr fah-VOHR',
            speakLanguage: 'es',
          }),
        )
        .expectExact(SpeakTranslation)
        .resolve(SpeakTranslation, 'browser-speech')
      assert.strictEqual(story.model.localAiStatus, 'ready')
      assert.strictEqual(story.model.voiceSupported, true)
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.lastEngine, 'browser-speech')
      assert.strictEqual(story.model.speakingMessageId, null)
    }),
  )

  it.effect('enables downloadable local AI, dictates via voice, and stops audio when disabling auto-speak', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckLocalAi, CheckVoiceSupport)
        .resolve(CheckLocalAi, 'downloadable')
        .resolve(CheckVoiceSupport, true)
        .send(AppMessage.ClickedEnableLocalAi())
        .expectExact(EnableLocalAi)
        .resolve(EnableLocalAi, 'ready')
        .expectExact(PrimeLocalAi)
        .resolve(PrimeLocalAi, Component.noop)
        .send(AppMessage.ClickedStartVoice())
        .expectExact(ListenVoice)
        .resolve(ListenVoice, 'Where is the train?')
        .send(AppMessage.ToggledAutoSpeak({ enabled: false }))
        .expectExact(StopSpeaking)
        .resolve(StopSpeaking, Component.noop)
      assert.strictEqual(story.model.localAiStatus, 'ready')
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.messages[0]?.text, 'Where is the train?')
    }),
  )
})
