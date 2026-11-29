import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import {
  CancelHoldVoice,
  CheckLocalAi,
  CheckVoiceSupport,
  DownloadOfflinePack,
  DownloadVoicePack,
  EnableLocalAi,
  LoadHistory,
  LoadModelInventory,
  PrimeLocalAi,
  ReleaseHoldVoice,
  RemoveVoicePack,
  SaveHistory,
  SpeakTranslation,
  StartHoldVoice,
  StopSpeaking,
  WarmupKokoro,
} from '../src/AppCommands.ts'
import { AppMessage } from '../src/AppModel.ts'

describe('App story', () => {
  it.effect(
    'loads saved history, checks local AI and inventory on boot, adds multi-language mic, saves, and auto-speaks',
    () =>
      Effect.gen(function* () {
        const story = yield* Story.make(App, {})
        story
          .expectExact(CheckLocalAi, CheckVoiceSupport, LoadModelInventory, LoadHistory)
          .resolve(CheckLocalAi, 'ready')
          .resolve(CheckVoiceSupport, true)
          .resolve(LoadModelInventory, {
            cachedVoices: ['en'],
            whisperCached: false,
            fastTranslateCached: false,
            cachedLocalLlms: [],
            resumablePack: null,
          })
          .resolve(LoadHistory, null)
          .expectExact(PrimeLocalAi)
          .resolve(PrimeLocalAi, Component.noop)
          .send(AppMessage.ToggledMicLanguage({ language: 'ja' }))
          .expectExact(SaveHistory, PrimeLocalAi)
          .resolve(SaveHistory, Component.noop)
          .resolve(PrimeLocalAi, Component.noop)
          .send(AppMessage.ToggledAutoSpeak({ enabled: true }))
          .expectExact(SaveHistory, WarmupKokoro)
          .resolve(SaveHistory, Component.noop)
          .resolve(WarmupKokoro, Component.noop)
          .send(AppMessage.ToggledKeyboard({ open: true }))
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
          .expectExact(SaveHistory, SpeakTranslation)
          .resolve(SaveHistory, Component.noop)
          .resolve(SpeakTranslation, 'piper-wasm')
        assert.strictEqual(story.model.localAiStatus, 'ready')
        assert.deepStrictEqual(story.model.extraTargetLanguages, ['ja'])
        assert.deepStrictEqual(story.model.cachedVoices, ['en', 'es'])
        assert.strictEqual(story.model.messages.length, 2)
        assert.strictEqual(story.model.lastEngine, 'piper-wasm')
        assert.strictEqual(story.model.speakingMessageId, null)
      }),
  )

  it.effect('supports multi-mic hold gestures (slide-left cancel, slide-up draft, partner mic incoming)', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .expectExact(CheckLocalAi, CheckVoiceSupport, LoadModelInventory, LoadHistory)
        .resolve(CheckLocalAi, 'downloadable')
        .resolve(CheckVoiceSupport, true)
        .resolve(LoadModelInventory, {
          cachedVoices: [],
          whisperCached: false,
          fastTranslateCached: false,
          cachedLocalLlms: [],
          resumablePack: null,
        })
        .resolve(LoadHistory, {
          nativeLanguage: 'en',
          targetLanguage: 'sl',
          extraTargetLanguages: [],
          mode: 'instant',
          autoSpeak: false,
          voiceAutoSend: true,
          messages: [],
          sequence: 0,
        })
        .send(AppMessage.ClickedDownloadVoice({ language: 'sl' }))
        .expectExact(DownloadVoicePack)
        .resolve(DownloadVoicePack, 'sl')
        .send(AppMessage.ClickedDownloadPack({ pack: 'whisper' }))
        .expectExact(DownloadOfflinePack)
        .keepPending(DownloadOfflinePack)
        .send(
          AppMessage.ReceivedDownloadProgress({
            progress: {
              percent: 45,
              loadedBytes: 35_000_000,
              totalBytes: 78_000_000,
              bytesPerSec: 12_000_000,
              phase: 'downloading',
            },
          }),
        )
        .resolve(DownloadOfflinePack, 'whisper')
        .send(AppMessage.ClickedDownloadPack({ pack: 'fast-translate' }))
        .expectExact(DownloadOfflinePack)
        .keepPending(DownloadOfflinePack)
        .send(
          AppMessage.ReceivedDownloadProgress({
            progress: {
              percent: 80,
              loadedBytes: 86_000_000,
              totalBytes: 108_000_000,
              bytesPerSec: 14_000_000,
              phase: 'downloading',
            },
          }),
        )
        .resolve(DownloadOfflinePack, 'fast-translate')
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ClickedDownloadPack({ pack: 'gemma-3-270m' }))
        .expectExact(DownloadOfflinePack)
        .keepPending(DownloadOfflinePack)
        .send(
          AppMessage.ReceivedDownloadProgress({
            progress: {
              percent: 60,
              loadedBytes: 168_000_000,
              totalBytes: 280_000_000,
              bytesPerSec: 16_000_000,
              phase: 'downloading',
            },
          }),
        )
        .resolve(DownloadOfflinePack, 'gemma-3-270m')
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.SelectedLocalLlm({ modelId: 'gemma-3-1b' }))
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ClickedEnableLocalAi())
        .expectExact(EnableLocalAi)
        .resolve(EnableLocalAi, 'ready')
        .expectExact(SaveHistory, PrimeLocalAi)
        .resolve(SaveHistory, Component.noop)
        .resolve(PrimeLocalAi, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, pointerType: 'touch', at: 1000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.MovedHoldVoice({ x: 120, y: 700 }))
        .send(AppMessage.ReleasedHoldVoice({ x: 120, y: 700, at: 1500 }))
        .expectExact(CancelHoldVoice)
        .resolve(CancelHoldVoice, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, pointerType: 'touch', at: 2000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReceivedLiveTranscript({ text: 'At reception, AC broken' }))
        .send(AppMessage.MovedHoldVoice({ x: 200, y: 620 }))
        .send(AppMessage.ReleasedHoldVoice({ x: 200, y: 620, at: 2600 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, {
          transcript: 'At reception, AC is broken — ask for a fan',
          engine: 'whisper-webgpu',
        })
      assert.strictEqual(story.model.messages.length, 2)
      assert.strictEqual(story.model.activeStream?.request.intent, 'draft')

      story
        .send(AppMessage.ClickedStopStream())
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'sl', x: 260, y: 700, pointerType: 'touch', at: 3000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 260, y: 700, at: 3500 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Dober dan', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.activeStream?.request.nativeLanguage, 'sl')
      assert.strictEqual(story.model.activeStream?.request.targetLanguage, 'en')
      assert.strictEqual(story.model.activeStream?.request.intent, 'translate')

      story
        .send(AppMessage.ClickedStopStream())
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.ClickedRemoveVoice({ language: 'sl' }))
        .expectExact(RemoveVoicePack)
        .resolve(RemoveVoicePack, 'sl')
        .send(AppMessage.ToggledAutoSpeak({ enabled: false }))
        .expectExact(SaveHistory, StopSpeaking)
        .resolve(SaveHistory, Component.noop)
        .resolve(StopSpeaking, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, pointerType: 'touch', at: 4000 }))
        .expectExact(StartHoldVoice)
        .resolve(StartHoldVoice, Component.noop)
        .send(AppMessage.ReleasedHoldVoice({ x: 204, y: 702, at: 4120 }))
      assert.strictEqual(story.model.voicePhase, 'recording')
      assert.strictEqual(story.model.voiceHandsFree, true)

      story
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, pointerType: 'touch', at: 5000 }))
        .expectExact(ReleaseHoldVoice)
        .resolve(ReleaseHoldVoice, { transcript: 'Hvala lepa', engine: 'whisper-webgpu' })
      assert.strictEqual(story.model.voicePhase, 'idle')
      assert.strictEqual(story.model.voiceHandsFree, false)
      assert.strictEqual(story.model.activeStream?.request.messages.at(-1)?.text, 'Hvala lepa')

      story
        .send(AppMessage.ClickedStopStream())
        .expectExact(SaveHistory)
        .resolve(SaveHistory, Component.noop)
        .send(AppMessage.PressedHoldVoice({ language: 'en', x: 200, y: 700, pointerType: 'mouse', at: 6000 }))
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
