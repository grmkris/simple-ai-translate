import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import {
  CancelHoldVoice,
  CheckVoiceSupport,
  DownloadOfflinePack,
  LoadHistory,
  LoadModelInventory,
  ReleaseHoldVoice,
  RemoveOfflinePack,
  SaveHistory,
  SpeakTranslation,
  StartHoldVoice,
  StopSpeaking,
} from '../src/AppCommands.ts'
import { AppMessage } from '../src/AppModel.ts'

describe('App story', () => {
  it.effect('loads history and inventory on boot, adds multi-language mic, translates, and auto-speaks', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckVoiceSupport, LoadModelInventory, LoadHistory)
        .resolve(CheckVoiceSupport, true)
        .resolve(LoadModelInventory, {
          translatorCached: true,
          whisperCached: false,
          resumableTranslatorBytes: 0,
        })
        .resolve(LoadHistory, null)
        .send(AppMessage.ToggledMicLanguage({ language: 'ja' }))
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ToggledAutoSpeak({ enabled: true }))
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ToggledKeyboard({ open: true }))
        .send(AppMessage.UpdatedDraft({ value: 'Two coffees, please' }))
        .send(AppMessage.SubmittedMessage())
        .send(AppMessage.ReceivedStreamDelta({ assistantId: 'a-1', text: 'Dos cafés, por favor.' }))
        .send(
          AppMessage.CompletedStream({
            assistantId: 'a-1',
            model: 'opus-mt',
            speakText: 'Dos cafés, por favor.',
            speakLanguage: 'es',
          }),
        )
        .expectExact(SaveHistory, SpeakTranslation)
        .resolve(SaveHistory, Component.noop)
        .resolve(SpeakTranslation, Component.noop)
      assert.strictEqual(story.model.translatorCached, true)
      assert.deepStrictEqual(story.model.extraTargetLanguages, ['ja'])
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.speakingMessageId, null)
    }),
  )

  it.effect('supports pack downloads, slide-left cancel, hold-to-talk, and hybrid tap-to-toggle mic gestures', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckVoiceSupport, LoadModelInventory, LoadHistory)
        .resolve(CheckVoiceSupport, true)
        .resolve(LoadModelInventory, {
          translatorCached: false,
          whisperCached: false,
          resumableTranslatorBytes: 32_000_000,
        })
        .resolve(LoadHistory, {
          nativeLanguage: 'en',
          targetLanguage: 'sl',
          extraTargetLanguages: [],
          autoSpeak: false,
          voiceAutoSend: true,
          messages: [],
          sequence: 0,
        })
      assert.strictEqual(story.model.onboardingStep, 'download')

      story
        .send(AppMessage.ClickedDownloadPack({ pack: 'translator' }))
        .expectExact(DownloadOfflinePack)
        .keepPending(DownloadOfflinePack)
        .send(
          AppMessage.ReceivedDownloadProgress({
            progress: {
              percent: 80,
              loadedBytes: 180_000_000,
              totalBytes: 225_000_000,
              bytesPerSec: 14_000_000,
              phase: 'downloading',
            },
          }),
        )
        .resolve(DownloadOfflinePack, 'translator')
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ClickedDownloadPack({ pack: 'whisper' }))
        .expectExact(DownloadOfflinePack)
        .resolve(DownloadOfflinePack, 'whisper')
        .send(AppMessage.ClickedRemovePack({ pack: 'whisper' }))
        .expectExact(RemoveOfflinePack)
        .resolve(RemoveOfflinePack, 'whisper')
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, at: 1000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.MovedHoldVoice({ x: 120, y: 700 }))
        .send(AppMessage.ReleasedHoldVoice({ x: 120, y: 700, at: 1500 }))
        .expectExact(CancelHoldVoice)
        .resolve(CancelHoldVoice, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'sl', x: 260, y: 700, at: 3000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 260, y: 700, at: 3500 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Dober dan', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.activeStream?.request.nativeLanguage, 'sl')
      assert.strictEqual(story.model.activeStream?.request.targetLanguage, 'en')

      story
        .send(AppMessage.ClickedStopStream())
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ToggledAutoSpeak({ enabled: false }))
        .expectExact(SaveHistory, StopSpeaking)
        .resolve(SaveHistory, Component.noop)
        .resolve(StopSpeaking, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, at: 4000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 204, y: 702, at: 4120 }))
      assert.strictEqual(story.model.voicePhase, 'recording')
      assert.strictEqual(story.model.voiceHandsFree, true)

      story
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, at: 5000 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Hvala lepa', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.voicePhase, 'idle')
      assert.strictEqual(story.model.voiceHandsFree, false)
      assert.strictEqual(story.model.activeStream?.request.messages.at(-1)?.text, 'Hvala lepa')

      story
        .send(AppMessage.ClickedStopStream())
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, at: 6000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 200, y: 700, at: 6080 }))
        .send(AppMessage.FinishedVoiceAsEdit())
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Hvala lepa', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.voicePhase, 'idle')
      assert.strictEqual(story.model.keyboardOpen, true)
      assert.strictEqual(story.model.draft, 'Hvala lepa')
    }),
  )
})
