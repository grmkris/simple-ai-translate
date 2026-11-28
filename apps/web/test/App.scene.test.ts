import { Drawer, DrawerEvents } from '@effect/ui-kit'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import { DownloadVoicePack, SpeakTranslation } from '../src/AppCommands.ts'
import { INITIAL_APP_MODEL } from '../src/AppModel.ts'
import { StickToBottom } from '../src/AppViews.ts'
import { FocusTextarea } from '../src/ComposerView.ts'

const MULTI_REPLY =
  '===sl\nKje je vlak?\n~~~\nkyeh yeh vlahk\n---\nNatural everyday question.\n===zh\n火车在哪里？\n~~~\nhuǒchē zài nǎlǐ'

describe('App scene', () => {
  it.effect(
    'renders single-row multi-mic dock, on-demand keyboard, Languages sheet, Settings sheet, and Speak control',
    () =>
      Effect.gen(function* () {
        const scene = yield* HtmlScene.make(App, {})
        scene
          .given({
            ...INITIAL_APP_MODEL,
            targetLanguage: 'sl',
            extraTargetLanguages: ['zh'],
            localAiStatus: 'ready',
            voiceSupported: true,
            cachedVoices: ['en'],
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
                text: MULTI_REPLY,
                images: [],
                status: 'done',
                model: 'gemini-nano',
                source: 'local',
                speakText: 'Kje je vlak?',
                pronunciation: 'kyeh yeh vlahk',
                speakLanguage: 'sl',
              },
            ],
            sequence: 1,
          })
          .expectMount(StickToBottom({ messageCount: 2, tailLength: MULTI_REPLY.length }))
          .expect(HtmlLocator.role('button', { name: 'Clear conversation' }))
          .toExist()
          .expect(Locator.text('Kje je vlak?'))
          .toExist()
          .expect(Locator.text('火车在哪里？'))
          .toExist()
          .expect(Locator.text('huǒchē zài nǎlǐ'))
          .toExist()
          .expect(HtmlLocator.role('button', { name: 'Hold to speak English' }))
          .toExist()
          .expect(HtmlLocator.role('button', { name: 'Hold to speak Slovenian' }))
          .toExist()
          .expect(HtmlLocator.role('button', { name: 'Hold to speak Chinese' }))
          .toExist()
          .click(HtmlLocator.role('button', { name: 'Type message' }))
          .mounted(FocusTextarea)
          .expect(HtmlLocator.role('textbox', { name: 'Message to translate' }))
          .toExist()
          .click(HtmlLocator.role('button', { name: 'Add or edit languages' }))
          .expect(HtmlLocator.role('dialog', { name: 'Languages', hidden: true }))
          .toExist()
          .expect(HtmlLocator.role('searchbox', { name: 'Search languages', hidden: true }))
          .toExist()
          .childEmit(Drawer, 'language-picker-drawer', DrawerEvents.RequestedClose({ reason: 'close-press' }))
          .click(HtmlLocator.role('button', { name: 'Settings and offline models' }))
          .expect(HtmlLocator.role('dialog', { name: 'Settings', hidden: true }))
          .toExist()
          .expect(HtmlLocator.role('switch', { name: 'Auto-send voice translations', hidden: true }))
          .toExist()
          .click(HtmlLocator.role('tab', { name: 'Models (1)', hidden: true }))
          .expect(Locator.text('Fast Translator (29 languages)'))
          .toExist()
          .expect(Locator.text('Gemma 3 270M'))
          .toExist()
          .expect(Locator.text('Qwen3 0.6B'))
          .toExist()
          .expect(Locator.text('Gemma 3 1B'))
          .toExist()
          .expect(Locator.text('Gemma 4 E2B'))
          .toExist()
          .expect(Locator.text('Piper Artur (CLARIN.SI), 63 MB'))
          .toExist()
          .expect(Locator.text('Piper Huayan, 63 MB'))
          .toExist()
          .expect(Locator.text('Whisper Base (Multilingual)'))
          .toExist()
          .click(HtmlLocator.role('button', { name: 'Download Slovenian voice', hidden: true }))
          .expectExact(DownloadVoicePack)
          .resolve(DownloadVoicePack, 'sl')
          .expect(HtmlLocator.role('tab', { name: 'Models (2)', hidden: true }))
          .toExist()
          .click(HtmlLocator.role('tab', { name: 'Nearby', hidden: true }))
          .expect(HtmlLocator.role('button', { name: 'Create QR code', hidden: true }))
          .toExist()
          .childEmit(Drawer, 'settings-drawer', DrawerEvents.RequestedClose({ reason: 'close-press' }))
          .click(HtmlLocator.role('button', { name: 'Show Slovenian big' }))
          .expect(HtmlLocator.role('dialog', { name: 'Slovenian', hidden: true }))
          .toExist()
          .childEmit(Drawer, 'show-card-drawer', DrawerEvents.RequestedClose({ reason: 'close-press' }))
          .click(HtmlLocator.role('button', { name: 'Speak Slovenian' }))
          .expectExact(SpeakTranslation)
          .expect(HtmlLocator.role('button', { name: 'Stop audio' }))
          .toExist()
          .resolve(SpeakTranslation, 'piper-wasm')
          .expect(HtmlLocator.role('button', { name: 'Speak Slovenian' }))
          .toExist()
      }),
  )
})
