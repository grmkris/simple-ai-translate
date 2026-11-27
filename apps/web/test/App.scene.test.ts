import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import { SpeakTranslation } from '../src/AppCommands.ts'

describe('App scene', () => {
  it.effect('renders translation card with pronunciation, note, Show big modal, and Speak control', () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(App, {})
      scene
        .given({
          nativeLanguage: 'en',
          targetLanguage: 'es',
          mode: 'instant',
          localAiStatus: 'ready',
          voiceSupported: true,
          isListening: false,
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
              text: '¿Dónde está el tren?\n~~~\nDOHN-deh ehs-TAH ehl trehn\n---\nWorks for metro and regional trains.',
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
          showCardMessageId: null,
          lastEngine: null,
          copiedMessageId: null,
          announcement: '',
          errorBanner: null,
          sequence: 1,
        })
        .expect(Locator.text('¿Dónde está el tren?'))
        .toExist()
        .expect(Locator.text('DOHN-deh ehs-TAH ehl trehn'))
        .toExist()
        .expect(Locator.text('Works for metro and regional trains.'))
        .toExist()
        .expect(Locator.text('On-device · gemini-nano'))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Show big' }))
        .expect(HtmlLocator.role('dialog', { name: 'Enlarged translation card' }))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Close' }))
        .click(HtmlLocator.role('button', { name: 'Speak' }))
        .expectExact(SpeakTranslation)
        .expect(HtmlLocator.role('button', { name: 'Stop audio' }))
        .toExist()
        .resolve(SpeakTranslation, 'kokoro-webgpu')
        .expect(Locator.text('Kokoro WebGPU'))
        .toExist()
    }),
  )
})
