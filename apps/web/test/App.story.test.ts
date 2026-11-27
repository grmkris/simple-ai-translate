import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import {
  CheckLocalAi,
  CheckVoiceSupport,
  EnableLocalAi,
  PrimeLocalAi,
  ReleaseHoldVoice,
  SpeakTranslation,
  StartHoldVoice,
  StopSpeaking,
  WarmupKokoro,
} from '../src/AppCommands.ts'
import { AppMessage } from '../src/AppModel.ts'

describe('App story', () => {
  it.effect('checks local AI and voice on boot, adds multi-language target, and auto-speaks', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckLocalAi, CheckVoiceSupport)
        .resolve(CheckLocalAi, 'ready')
        .resolve(CheckVoiceSupport, true)
        .expectExact(PrimeLocalAi)
        .resolve(PrimeLocalAi, Component.noop)
        .send(AppMessage.AddedExtraLanguage({ language: 'ja' }))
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
      assert.deepStrictEqual(story.model.extraTargetLanguages, ['ja'])
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.lastEngine, 'browser-speech')
      assert.strictEqual(story.model.speakingMessageId, null)
    }),
  )

  it.effect('supports hold-to-talk local audio transcription into composer draft', () =>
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
        .send(AppMessage.PressedHoldVoice())
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice())
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Where is the train?', engine: 'local-audio' })
        .send(AppMessage.ToggledAutoSpeak({ enabled: false }))
        .expectExact(StopSpeaking)
        .resolve(StopSpeaking, Component.noop)
      assert.strictEqual(story.model.voicePhase, 'idle')
      assert.strictEqual(story.model.lastVoiceEngine, 'local-audio')
      assert.strictEqual(story.model.draft, 'Where is the train?')
    }),
  )
})
