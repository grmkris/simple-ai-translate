import { Drawer, DrawerEvents } from '@effect/ui-kit'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App } from '../src/App.ts'
import { DownloadVoicePack, SpeakTranslation } from '../src/AppCommands.ts'

describe('App scene', () => {
  it.effect(
    'renders compact bottom dock with active chips only when enabled, Options sheet, Offline Models sheet, and Speak control',
    () =>
      Effect.gen(function* () {
        const scene = yield* HtmlScene.make(App, {})
        scene
          .given({
            nativeLanguage: 'en',
            targetLanguage: 'sl',
            extraTargetLanguages: ['zh'],
            mode: 'instant',
            localAiStatus: 'ready',
            voiceSupported: true,
            voicePhase: 'idle',
            voiceAutoSend: true,
            voiceHandsFree: false,
            voicePointerType: '',
            voicePressAt: 0,
            voicePressOrigin: null,
            voiceReleaseMode: 'send',
            swapFlipped: false,
            liveTranscript: '',
            lastVoiceEngine: null,
            cachedVoices: ['en'],
            whisperCached: false,
            busyModelId: null,
            settingsTab: null,
            languagePickerSlot: null,
            languageQuery: '',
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
                text: '===sl\nKje je vlak?\n~~~\nkyeh yeh vlahk\n---\nNatural everyday question.\n===zh\n火车在哪里？\n~~~\nhuǒchē zài nǎlǐ',
                images: [],
                status: 'done',
                model: 'gemini-nano',
                source: 'local',
                speakText: 'Kje je vlak?',
                pronunciation: 'kyeh yeh vlahk',
                speakLanguage: 'sl',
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
          .expect(Locator.text('Kje je vlak?'))
          .toExist()
          .expect(Locator.text('火车在哪里？'))
          .toExist()
          .expect(Locator.text('huǒchē zài nǎlǐ'))
          .toExist()
          .expect(HtmlLocator.role('button', { name: 'Remove Chinese' }))
          .toExist()
          .click(HtmlLocator.role('button', { name: 'Destination language: Slovenian' }))
          .expect(HtmlLocator.role('dialog', { name: 'Destination language', hidden: true }))
          .toExist()
          .expect(HtmlLocator.role('searchbox', { name: 'Search languages', hidden: true }))
          .toExist()
          .childEmit(Drawer, 'language-picker-drawer', DrawerEvents.RequestedClose({ reason: 'close-press' }))
          .click(HtmlLocator.role('button', { name: 'Settings and offline models' }))
          .expect(HtmlLocator.role('dialog', { name: 'Settings', hidden: true }))
          .toExist()
          .expect(HtmlLocator.role('switch', { name: 'Auto-send voice translations', hidden: true }))
          .toExist()
          .click(HtmlLocator.role('tab', { name: 'Offline models (1)', hidden: true }))
          .expect(Locator.text('Piper Artur (CLARIN.SI), 63 MB'))
          .toExist()
          .expect(Locator.text('Piper Huayan, 63 MB'))
          .toExist()
          .expect(Locator.text('Whisper Small (Multilingual)'))
          .toExist()
          .click(HtmlLocator.role('button', { name: 'Download Slovenian voice', hidden: true }))
          .expectExact(DownloadVoicePack)
          .resolve(DownloadVoicePack, 'sl')
          .expect(HtmlLocator.role('tab', { name: 'Offline models (2)', hidden: true }))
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
