import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App, SpeakTranslation } from '../src/App.ts'

describe('App scene', () => {
  it.effect('renders primary translation, cultural note, and Speak control for completed replies', () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(App, {})
      scene
        .given({
          nativeLanguage: 'en',
          targetLanguage: 'es',
          mode: 'instant',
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
              speakText: '',
              speakLanguage: 'en',
            },
            {
              id: 'a-1',
              role: 'assistant',
              text: '¿Dónde está el tren?\n---\nWorks for both metro and regional trains.',
              images: [],
              status: 'done',
              model: 'qwen3.8-flash',
              speakText: '¿Dónde está el tren?',
              speakLanguage: 'es',
            },
          ],
          activeStream: null,
          speakingMessageId: null,
          lastEngine: null,
          copiedMessageId: null,
          announcement: '',
          errorBanner: null,
          sequence: 1,
        })
        .expect(Locator.text('¿Dónde está el tren?'))
        .toExist()
        .expect(Locator.text('Works for both metro and regional trains.'))
        .toExist()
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
