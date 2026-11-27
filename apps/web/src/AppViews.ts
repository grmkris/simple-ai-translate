import { Button, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import {
  LANGUAGES,
  LANGUAGE_LABELS,
  LanguageCode,
  SUPPORTED_LANGUAGES,
  parseTranslationParts,
  type ImageAttachment,
  type TranslationSource,
} from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { styled } from './Styled.ts'
import type { TtsEngineKind } from './tts/TtsService.ts'

export interface ThreadMessageView {
  readonly id: string
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly images: ReadonlyArray<ImageAttachment>
  readonly status: 'done' | 'streaming' | 'error'
  readonly model: string
  readonly source: TranslationSource
  readonly speakText: string
  readonly pronunciation: string
  readonly speakLanguage: LanguageCode
}

export interface HeaderHandlers<Msg> {
  readonly onNativeChange: (language: LanguageCode) => Msg
  readonly onTargetChange: (language: LanguageCode) => Msg
  readonly onSwap: Msg
  readonly onAutoSpeakChange: (enabled: boolean) => Msg
  readonly onEnableLocalAi: Msg
  readonly onClear: Msg
}

export interface MessageHandlers<Msg> {
  readonly speakingMessageId: string | null
  readonly copiedMessageId: string | null
  readonly lastEngine: TtsEngineKind | null
  readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
  readonly onStopSpeak: Msg
  readonly onCopy: (messageId: string, text: string) => Msg
  readonly onShowCard: (messageId: string) => Msg
  readonly onRefine: (instruction: string) => Msg
}

const STARTER_PROMPTS = [
  'Two espressos and still water, please.',
  'Which platform does the next train to the center leave from?',
  'Does this dish contain nuts or dairy?',
  'Can we pay by card here?',
] as const

const REFINE_ACTIONS = [
  { label: 'More polite', prompt: 'Rewrite the previous translation in a more polite register.' },
  { label: 'Shorter', prompt: 'Make the previous translation shorter and simpler to say aloud.' },
  { label: 'Word breakdown', prompt: 'Explain the key words in the previous translation.' },
] as const

const decodeLanguage = Schema.decodeUnknownOption(LanguageCode)

const languageOptions = <Msg>(h: Html.H<Msg>) =>
  SUPPORTED_LANGUAGES.map((code) =>
    h.option.key(code).attr('value', code).children(`${LANGUAGE_LABELS[code]} (${LANGUAGES[code].nativeName})`),
  )

const ttsEngineLabel = (engine: TtsEngineKind): string => {
  if (engine === 'kokoro-webgpu') return 'Kokoro WebGPU'
  if (engine === 'kokoro-wasm') return 'Kokoro WASM'
  return 'Browser Speech'
}

const renderAiBadge = <Msg>(h: Html.H<Msg>, status: LocalAiStatus, onEnable: Msg) => {
  if (status === 'ready') return styled(h.span, styles.statusPillLive()).children('On-device AI')
  if (status === 'downloadable') {
    return styled(Button(h, { onPress: onEnable }), styles.statusPillButton()).children('Enable on-device AI')
  }
  if (status === 'downloading') return styled(h.span, styles.statusPillLive()).children('Downloading AI…')
  return styled(h.span, styles.statusPillMuted()).children('Cloud backup')
}

export const renderHeader = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly autoSpeak: boolean
    readonly localStatus: LocalAiStatus
    readonly lastEngine: TtsEngineKind | null
    readonly hasMessages: boolean
    readonly handlers: HeaderHandlers<Msg>
  },
) =>
  styled(h.header, styles.topBar()).children(
    styled(h.div, styles.topBarInner()).children(
      styled(h.div, styles.langPill()).children(
        styled(h.select, styles.langSelect())
          .attr('aria-label', 'Your language')
          .value(props.nativeLanguage)
          .on('change', ({ value }) => {
            const decoded = decodeLanguage(value)
            return Option.isSome(decoded) ? props.handlers.onNativeChange(decoded.value) : undefined
          })
          .children(...languageOptions(h)),
        styled(Button(h, { onPress: props.handlers.onSwap }), styles.swapButton())
          .attr('aria-label', 'Swap languages')
          .children('⇄'),
        styled(h.select, styles.langSelect())
          .attr('aria-label', 'Destination language')
          .value(props.targetLanguage)
          .on('change', ({ value }) => {
            const decoded = decodeLanguage(value)
            return Option.isSome(decoded) ? props.handlers.onTargetChange(decoded.value) : undefined
          })
          .children(...languageOptions(h)),
      ),
      styled(h.div, styles.utilityRow()).children(
        renderAiBadge(h, props.localStatus, props.handlers.onEnableLocalAi),
        props.lastEngine !== null &&
          styled(h.span, styles.statusPillMuted()).children(ttsEngineLabel(props.lastEngine)),
        Switch(h, {
          props: { checked: props.autoSpeak, name: 'auto-speak' },
          onToggle: ({ checked }) => props.handlers.onAutoSpeakChange(checked),
          view: (parts) =>
            styled(h.label, styles.switchField()).children(
              'Auto-speak',
              parts
                .root(styled(h.button, styles.switchTrack()).attr('aria-label', 'Auto-speak translations'))
                .children(parts.thumb(styled(h.span, styles.switchThumb()))),
            ),
        }),
        props.hasMessages &&
          styled(Button(h, { onPress: props.handlers.onClear }), styles.ghostButton()).children('Clear'),
      ),
    ),
  )

export const renderEmptyState = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly localStatus: LocalAiStatus
    readonly onPickStarter: (prompt: string) => Msg
    readonly onEnableLocalAi: Msg
  },
) =>
  styled(h.section, styles.emptyState()).children(
    styled(h.h1, styles.emptyHeading()).children(
      `${LANGUAGE_LABELS[props.nativeLanguage]} ⇄ ${LANGUAGE_LABELS[props.targetLanguage]}`,
    ),
    styled(h.p, styles.emptyBody()).children(
      'Pocket interpreter with spoken playback, phonetic reading, and photo translation. Runs locally in Chrome when available, with automatic cloud backup.',
    ),
    props.localStatus === 'downloadable' &&
      styled(h.div, styles.localOfferCard()).children(
        styled(h.p, styles.localOfferText()).children(
          'Your browser supports Chrome built-in Gemini Nano for private offline translations.',
        ),
        styled(Button(h, { onPress: props.onEnableLocalAi }), styles.statusPillButton()).children(
          'Download on-device model',
        ),
      ),
    styled(h.div, styles.starterGrid()).children(
      ...STARTER_PROMPTS.map((prompt) =>
        styled(Button(h, { onPress: props.onPickStarter(prompt) }), styles.starterChip())
          .key(prompt)
          .children(prompt),
      ),
    ),
  )

const sourceBadgeText = (message: ThreadMessageView): string => {
  if (message.status === 'streaming') return 'Translating…'
  const origin = message.source === 'local' ? 'On-device' : 'Cloud backup'
  return message.model.length > 0 ? `${origin} · ${message.model}` : origin
}

const renderUserTurn = <Msg>(h: Html.H<Msg>, message: ThreadMessageView) =>
  styled(h.div, styles.sourceUtterance())
    .key(message.id)
    .children(
      styled(h.span, styles.sourceMeta()).children(`You · ${LANGUAGE_LABELS[message.speakLanguage]}`),
      message.images.length > 0 &&
        styled(h.div, styles.thumbGrid()).children(
          ...message.images.map((image) =>
            styled(h.div, styles.thumbWrap())
              .key(image.id)
              .children(styled(h.img, styles.thumbImage()).attr('src', image.dataUrl).attr('alt', image.name)),
          ),
        ),
      message.text.length > 0 && styled(h.p, styles.sourceText()).children(message.text),
    )

const renderCardActions = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly messageId: string
    readonly primary: string
    readonly speakable: string
    readonly speakLanguage: LanguageCode
    readonly isSpeaking: boolean
    readonly isCopied: boolean
    readonly options: MessageHandlers<Msg>
  },
) =>
  styled(h.div, styles.cardFooter()).children(
    styled(h.div, styles.actionGroup()).children(
      props.speakable.length > 0 &&
        styled(
          Button(h, {
            onPress: props.isSpeaking
              ? props.options.onStopSpeak
              : props.options.onSpeak(props.messageId, props.speakable, props.speakLanguage),
          }),
          styles.speakAction(),
        ).children(props.isSpeaking ? 'Stop audio' : 'Speak'),
      props.primary.length > 0 &&
        styled(Button(h, { onPress: props.options.onShowCard(props.messageId) }), styles.secondaryAction()).children(
          'Show big',
        ),
      props.primary.length > 0 &&
        styled(
          Button(h, { onPress: props.options.onCopy(props.messageId, props.primary) }),
          styles.secondaryAction(),
        ).children(props.isCopied ? 'Copied' : 'Copy'),
    ),
  )

export const renderMessage = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  isLatest: boolean,
  options: MessageHandlers<Msg>,
) => {
  if (message.role === 'user') return renderUserTurn(h, message)

  const parsed = parseTranslationParts(message.text, message.speakLanguage)
  const primary = parsed.primary
  const pronunciation = message.pronunciation.length > 0 ? message.pronunciation : parsed.pronunciation
  const speakable = message.speakText.length > 0 ? message.speakText : primary
  const speakLanguage = message.status === 'done' ? message.speakLanguage : parsed.speakLanguage
  const bodyText = primary.length > 0 ? primary : 'Translating…'

  return styled(h.article, styles.exchangeGroup())
    .key(message.id)
    .children(
      styled(h.div, styles.translationCard()).children(
        styled(h.div, styles.cardHeader()).children(
          styled(h.span, styles.sourceMeta()).children(LANGUAGE_LABELS[speakLanguage]),
          styled(h.span, styles.metaText()).children(sourceBadgeText(message)),
        ),
        message.status === 'error'
          ? styled(h.p, styles.errorBanner()).children(message.text)
          : styled(h.p, styles.translationPrimary()).attr('aria-live', 'polite').children(bodyText),
        pronunciation.length > 0 &&
          styled(h.p, styles.pronunciationStrip()).attr('aria-label', 'Pronunciation guide').children(pronunciation),
        parsed.note.length > 0 && styled(h.p, styles.translationNote()).children(parsed.note),
        renderCardActions(h, {
          messageId: message.id,
          primary,
          speakable,
          speakLanguage,
          isSpeaking: options.speakingMessageId === message.id,
          isCopied: options.copiedMessageId === message.id,
          options,
        }),
      ),
      isLatest &&
        message.status === 'done' &&
        styled(h.div, styles.refineRow()).children(
          ...REFINE_ACTIONS.map((action) =>
            styled(Button(h, { onPress: options.onRefine(action.prompt) }), styles.refineChip())
              .key(action.label)
              .children(action.label),
          ),
        ),
    )
}

export const renderShowCardModal = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  options: {
    readonly isSpeaking: boolean
    readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
    readonly onStopSpeak: Msg
    readonly onClose: Msg
  },
) => {
  const parsed = parseTranslationParts(message.text, message.speakLanguage)
  const primary = message.speakText.length > 0 ? message.speakText : parsed.primary
  const pronunciation = message.pronunciation.length > 0 ? message.pronunciation : parsed.pronunciation
  return styled(h.div, styles.showOverlay())
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Enlarged translation card')
    .children(
      styled(h.div, styles.showCard()).children(
        styled(h.span, styles.sourceMeta()).children(LANGUAGE_LABELS[message.speakLanguage]),
        styled(h.p, styles.showCardText()).children(primary),
        pronunciation.length > 0 && styled(h.p, styles.pronunciationStrip()).children(pronunciation),
        styled(h.div, styles.actionGroup()).children(
          styled(
            Button(h, {
              onPress: options.isSpeaking
                ? options.onStopSpeak
                : options.onSpeak(message.id, primary, message.speakLanguage),
            }),
            styles.speakAction(),
          ).children(options.isSpeaking ? 'Stop audio' : 'Speak aloud'),
          styled(Button(h, { onPress: options.onClose }), styles.ghostButton()).children('Close'),
        ),
      ),
    )
}
