import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import { SpeakTranslation } from '../src/AppCommands.ts'

describe('App scene', () => {
  it.effect('renders multi-language translation cards with pronunciation, Show big modal, and Speak control', () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(App, {})
      scene
        .given({
          nativeLanguage: 'en',
          targetLanguage: 'es',
          extraTargetLanguages: ['ja'],
          mode: 'instant',
          localAiStatus: 'ready',
          voiceSupported: true,
          voicePhase: 'idle',
          lastVoiceEngine: null,
          autoSpeak: false,
          draft: '',
          pendingImages: [],
          messages: [
            {
              id: 'u-1',
              role: 'user',
              text: 'Where is the train?',
              images: [],
              status: 'done',
              model: '',
              source: 'local',
              speakText: '',
              pronunciation: '',
              speakLanguage: 'en',
            },
            {
              id: 'a-1',
              role: 'assistant',
              text: '===es\n¿Dónde está el tren?\n~~~\nDOHN-deh ehs-TAH ehl trehn\n---\nWorks for metro and regional trains.\n===ja\n電車はどこですか？\n~~~\ndensha wa doko desu ka',
              images: [],
              status: 'done',
              model: 'gemini-nano',
              source: 'local',
              speakText: '¿Dónde está el tren?',
              pronunciation: 'DOHN-deh ehs-TAH ehl trehn',
              speakLanguage: 'es',
            },
          ],
          activeStream: null,
          speakingMessageId: null,
          showCard: null,
          lastEngine: null,
          copiedKey: null,
          announcement: '',
          errorBanner: null,
          sequence: 1,
        })
        .expect(Locator.text('¿Dónde está el tren?'))
        .toExist()
        .expect(Locator.text('電車はどこですか？'))
        .toExist()
        .expect(Locator.text('densha wa doko desu ka'))
        .toExist()
        .expect(Locator.text('On-device · gemini-nano'))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Show Spanish big' }))
        .expect(HtmlLocator.role('dialog', { name: 'Enlarged translation card' }))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Close' }))
        .click(HtmlLocator.role('button', { name: 'Speak Spanish' }))
        .expectExact(SpeakTranslation)
        .expect(HtmlLocator.role('button', { name: 'Stop audio' }))
        .toExist()
        .resolve(SpeakTranslation, 'kokoro-webgpu')
        .expect(Locator.text('Kokoro WebGPU'))
        .toExist()
    }),
  )
})
