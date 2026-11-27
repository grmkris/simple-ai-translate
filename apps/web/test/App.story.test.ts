import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import {
  CancelHoldVoice,
  CheckLocalAi,
  CheckVoiceSupport,
  DownloadVoicePack,
  DownloadWhisperPack,
  EnableLocalAi,
  LoadModelInventory,
  PrimeLocalAi,
  ReleaseHoldVoice,
  RemoveVoicePack,
  SpeakTranslation,
  StartHoldVoice,
  StopSpeaking,
  WarmupKokoro,
} from '../src/AppCommands.ts'
import { AppMessage } from '../src/AppModel.ts'

describe('App story', () => {
  it.effect(
    'checks local AI, voice, and offline model inventory on boot, adds multi-language target, and auto-speaks',
    () =>
      Effect.gen(function* () {
        const story = yield* Story.make(App, {})
        story
          .expectExact(CheckLocalAi, CheckVoiceSupport, LoadModelInventory)
          .resolve(CheckLocalAi, 'ready')
          .resolve(CheckVoiceSupport, true)
          .resolve(LoadModelInventory, { cachedVoices: ['en'], whisperCached: false })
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
          .resolve(SpeakTranslation, 'piper-wasm')
        assert.strictEqual(story.model.localAiStatus, 'ready')
        assert.deepStrictEqual(story.model.extraTargetLanguages, ['ja'])
        assert.deepStrictEqual(story.model.cachedVoices, ['en', 'es'])
        assert.strictEqual(story.model.messages.length, 2)
        assert.strictEqual(story.model.lastEngine, 'piper-wasm')
        assert.strictEqual(story.model.speakingMessageId, null)
      }),
  )

  it.effect('downloads and removes Slovenian Piper voice and Whisper STT, and transcribes hold-to-talk', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckLocalAi, CheckVoiceSupport, LoadModelInventory)
        .resolve(CheckLocalAi, 'downloadable')
        .resolve(CheckVoiceSupport, true)
        .resolve(LoadModelInventory, { cachedVoices: [], whisperCached: false })
        .send(AppMessage.ChangedTargetLanguage({ language: 'sl' }))
        .send(AppMessage.ClickedDownloadVoice({ language: 'sl' }))
        .expectExact(DownloadVoicePack)
        .resolve(DownloadVoicePack, 'sl')
        .send(AppMessage.ClickedDownloadWhisper())
        .expectExact(DownloadWhisperPack)
        .resolve(DownloadWhisperPack, Component.noop)
        .send(AppMessage.ClickedEnableLocalAi())
        .expectExact(EnableLocalAi)
        .resolve(EnableLocalAi, 'ready')
        .expectExact(PrimeLocalAi)
        .resolve(PrimeLocalAi, Component.noop)
        .send(AppMessage.PressedHoldVoice({ x: 200, y: 700 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.MovedHoldVoice({ x: 200, y: 620 }))
        .send(AppMessage.ReleasedHoldVoice({ x: 200, y: 620 }))
        .expectExact(CancelHoldVoice)
        .resolve(CancelHoldVoice, Component.noop)
        .send(AppMessage.PressedHoldVoice({ x: 200, y: 700 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReceivedLiveTranscript({ text: 'Kje je železniška' }))
        .send(AppMessage.MovedHoldVoice({ x: 120, y: 700 }))
        .send(AppMessage.ReleasedHoldVoice({ x: 120, y: 700 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Kje je železniška postaja?', engine: 'whisper-webgpu' })
        .send(AppMessage.ClickedRemoveVoice({ language: 'sl' }))
        .expectExact(RemoveVoicePack)
        .resolve(RemoveVoicePack, 'sl')
        .send(AppMessage.ToggledAutoSpeak({ enabled: false }))
        .expectExact(StopSpeaking)
        .resolve(StopSpeaking, Component.noop)
      assert.strictEqual(story.model.voicePhase, 'idle')
      assert.strictEqual(story.model.liveTranscript, '')
      assert.strictEqual(story.model.whisperCached, true)
      assert.deepStrictEqual(story.model.cachedVoices, [])
      assert.strictEqual(story.model.lastVoiceEngine, 'whisper-webgpu')
      assert.strictEqual(story.model.draft, 'Kje je železniška postaja?')
      assert.strictEqual(story.model.messages.length, 0)

      story
        .send(AppMessage.UpdatedDraft({ value: '' }))
        .send(AppMessage.PressedHoldVoice({ x: 200, y: 700, pointerType: 'touch', at: 1000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 200, y: 700, at: 1100 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Dober dan', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.draft, '')
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.messages[0]?.text, 'Dober dan')
      assert.notStrictEqual(story.model.activeStream, null)

      story
        .send(AppMessage.ClickedStopStream())
        .send(AppMessage.PressedHoldVoice({ x: 200, y: 700, pointerType: 'mouse', at: 2000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 200, y: 700, at: 2080 }))
      assert.strictEqual(story.model.voicePhase, 'recording')
      assert.strictEqual(story.model.voiceHandsFree, true)

      story
        .send(AppMessage.FinishedVoiceAsEdit())
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Hvala lepa', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.voicePhase, 'idle')
      assert.strictEqual(story.model.voiceHandsFree, false)
      assert.strictEqual(story.model.draft, 'Hvala lepa')
    }),
  )
})
