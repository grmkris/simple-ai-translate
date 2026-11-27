import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import {
  LANGUAGE_LABELS,
  LanguageCode,
  MAX_EXTRA_TARGET_LANGUAGES,
  SUPPORTED_LANGUAGES,
  parseMultiTranslations,
  type ImageAttachment,
  type TranslationParts,
  type TranslationSource,
} from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import type { ShowCardTarget } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import * as modalStyles from './Composer.styles.ts'
import { checkIcon, copyIcon, expandIcon, speakerIcon, stopIcon, swapIcon } from './Icons.ts'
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
  readonly onAddExtraLanguage: (language: LanguageCode) => Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onSwap: Msg
  readonly onEnableLocalAi: Msg
  readonly onClear: Msg
}

export interface MessageHandlers<Msg> {
  readonly speakingMessageId: string | null
  readonly copiedKey: string | null
  readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
  readonly onStopSpeak: Msg
  readonly onCopy: (key: string, text: string) => Msg
  readonly onShowCard: (target: ShowCardTarget) => Msg
  readonly onRefine: (instruction: string) => Msg
}

const STARTER_PROMPTS = [
  'Two espressos and still water, please.',
  'Which platform does the next train leave from?',
  'Does this dish contain nuts or dairy?',
  'Can we pay by card here?',
] as const

const REFINE_ACTIONS = [
  { label: 'More polite', prompt: 'Rewrite the previous translation in a more polite register.' },
  { label: 'Shorter', prompt: 'Make the previous translation shorter and simpler to say aloud.' },
  { label: 'Explain words', prompt: 'Explain the key words in the previous translation.' },
] as const

const decodeLanguage = Schema.decodeUnknownOption(LanguageCode)

const languageOptions = <Msg>(h: Html.H<Msg>) =>
  SUPPORTED_LANGUAGES.map((code) => h.option.key(code).attr('value', code).children(LANGUAGE_LABELS[code]))

const ttsEngineLabel = (engine: TtsEngineKind): string => {
  if (engine === 'kokoro-webgpu') return 'Kokoro WebGPU'
  if (engine === 'kokoro-wasm') return 'Kokoro WASM'
  return 'Browser Speech'
}

const renderAiBadge = <Msg>(h: Html.H<Msg>, status: LocalAiStatus, onEnable: Msg) => {
  if (status === 'ready') return styled(h.span, styles.statusPillLive()).children('On-device AI')
  if (status === 'downloadable') {
    return styled(Button(h, { onPress: onEnable }), styles.statusPillButton()).children('Enable local AI')
  }
  if (status === 'downloading') return styled(h.span, styles.statusPillLive()).children('Downloading…')
  return styled(h.span, styles.statusPillMuted()).children('Cloud')
}

const renderExtraLanguages = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly onAdd: (language: LanguageCode) => Msg
    readonly onRemove: (language: LanguageCode) => Msg
  },
) => {
  const available = SUPPORTED_LANGUAGES.filter(
    (code) =>
      code !== props.nativeLanguage && code !== props.targetLanguage && !props.extraTargetLanguages.includes(code),
  )
  return styled(h.div, styles.extraLangRow()).children(
    ...props.extraTargetLanguages.map((code) =>
      styled(Button(h, { onPress: props.onRemove(code) }), styles.extraLangChip())
        .key(code)
        .attr('aria-label', `Remove ${LANGUAGE_LABELS[code]}`)
        .children(`${LANGUAGE_LABELS[code]} ×`),
    ),
    props.extraTargetLanguages.length < MAX_EXTRA_TARGET_LANGUAGES &&
      styled(h.select, styles.addLangSelect())
        .attr('aria-label', 'Add target language')
        .value('')
        .on('change', ({ value }) => {
          const decoded = decodeLanguage(value)
          return Option.isSome(decoded) ? props.onAdd(decoded.value) : undefined
        })
        .children(
          h.option.attr('value', '').children('+ Language'),
          ...available.map((code) => h.option.key(code).attr('value', code).children(LANGUAGE_LABELS[code])),
        ),
  )
}

export const renderHeader = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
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
          .children(swapIcon(h)),
        styled(h.select, styles.langSelect())
          .attr('aria-label', 'Destination language')
          .value(props.targetLanguage)
          .on('change', ({ value }) => {
            const decoded = decodeLanguage(value)
            return Option.isSome(decoded) ? props.handlers.onTargetChange(decoded.value) : undefined
          })
          .children(...languageOptions(h)),
      ),
      styled(h.div, styles.topSubRow()).children(
        renderExtraLanguages(h, {
          nativeLanguage: props.nativeLanguage,
          targetLanguage: props.targetLanguage,
          extraTargetLanguages: props.extraTargetLanguages,
          onAdd: props.handlers.onAddExtraLanguage,
          onRemove: props.handlers.onRemoveExtraLanguage,
        }),
        styled(h.div, styles.utilityRow()).children(
          renderAiBadge(h, props.localStatus, props.handlers.onEnableLocalAi),
          props.lastEngine !== null &&
            styled(h.span, styles.statusPillMuted()).children(ttsEngineLabel(props.lastEngine)),
          props.hasMessages &&
            styled(Button(h, { onPress: props.handlers.onClear }), styles.ghostButton()).children('Clear'),
        ),
      ),
    ),
  )

export const renderEmptyState = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly onPickStarter: (prompt: string) => Msg
  },
) => {
  const targets = [props.targetLanguage, ...props.extraTargetLanguages].map((code) => LANGUAGE_LABELS[code]).join(', ')
  return styled(h.section, styles.emptyState()).children(
    styled(h.h1, styles.emptyHeading()).children(`${LANGUAGE_LABELS[props.nativeLanguage]} to ${targets}`),
    styled(h.p, styles.emptyBody()).children('Hold the mic to speak, type a phrase, or snap a menu or sign.'),
    styled(h.div, styles.starterGrid()).children(
      ...STARTER_PROMPTS.map((prompt) =>
        styled(Button(h, { onPress: props.onPickStarter(prompt) }), styles.starterChip())
          .key(prompt)
          .children(prompt),
      ),
    ),
  )
}

const sourceBadgeText = (message: ThreadMessageView): string => {
  if (message.status === 'streaming') return 'Translating…'
  return message.source === 'local' ? 'On-device' : 'Cloud'
}

const renderUserTurn = <Msg>(h: Html.H<Msg>, message: ThreadMessageView) =>
  styled(h.div, styles.sourceUtterance())
    .key(message.id)
    .children(
      styled(h.span, styles.sourceMeta()).children(LANGUAGE_LABELS[message.speakLanguage]),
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

const renderTranslationSection = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly message: ThreadMessageView
    readonly section: TranslationParts
    readonly sectionKey: string
    readonly showOrigin: boolean
    readonly options: MessageHandlers<Msg>
  },
) => {
  const { message, section, sectionKey, options } = props
  const primary = section.primary
  const pronunciation = section.pronunciation
  const speakLanguage = section.speakLanguage
  const isSpeaking = options.speakingMessageId === sectionKey
  const isCopied = options.copiedKey === sectionKey
  const bodyText = primary.length > 0 ? primary : 'Translating…'

  return styled(h.div, styles.translationCard())
    .key(sectionKey)
    .children(
      styled(h.div, styles.cardHeader()).children(
        styled(h.span, styles.sourceMeta()).children(LANGUAGE_LABELS[speakLanguage]),
        props.showOrigin && styled(h.span, styles.metaText()).children(sourceBadgeText(message)),
      ),
      message.status === 'error'
        ? styled(h.p, styles.errorBanner()).children(message.text)
        : styled(h.p, styles.translationPrimary()).attr('aria-live', 'polite').children(bodyText),
      pronunciation.length > 0 &&
        styled(h.p, styles.pronunciationStrip()).attr('aria-label', 'Pronunciation guide').children(pronunciation),
      section.note.length > 0 && styled(h.p, styles.translationNote()).children(section.note),
      styled(h.div, styles.cardFooter()).children(
        styled(h.div, styles.actionGroup()).children(
          primary.length > 0 &&
            styled(
              Button(h, {
                onPress: isSpeaking ? options.onStopSpeak : options.onSpeak(sectionKey, primary, speakLanguage),
              }),
              styles.speakAction(),
            )
              .attr('aria-label', isSpeaking ? 'Stop audio' : `Speak ${LANGUAGE_LABELS[speakLanguage]}`)
              .children(isSpeaking ? stopIcon(h) : speakerIcon(h), isSpeaking ? 'Stop' : 'Speak'),
          primary.length > 0 &&
            styled(
              Button(h, {
                onPress: options.onShowCard({
                  messageId: sectionKey,
                  text: primary,
                  pronunciation,
                  language: speakLanguage,
                }),
              }),
              styles.secondaryAction(),
            )
              .attr('aria-label', `Show ${LANGUAGE_LABELS[speakLanguage]} big`)
              .children(expandIcon(h), 'Show'),
          primary.length > 0 &&
            styled(Button(h, { onPress: options.onCopy(sectionKey, primary) }), styles.secondaryAction()).children(
              isCopied ? checkIcon(h) : copyIcon(h),
              isCopied ? 'Copied' : 'Copy',
            ),
        ),
      ),
    )
}

export const renderMessage = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  isLatest: boolean,
  options: MessageHandlers<Msg>,
) => {
  if (message.role === 'user') return renderUserTurn(h, message)
  const sections = parseMultiTranslations(message.text, message.speakLanguage)
  return styled(h.article, styles.exchangeGroup())
    .key(message.id)
    .children(
      ...sections.map((section, index) =>
        renderTranslationSection(h, {
          message,
          section:
            sections.length === 1 && message.pronunciation.length > 0 && section.pronunciation.length === 0
              ? { ...section, pronunciation: message.pronunciation }
              : section,
          sectionKey: sections.length === 1 ? message.id : `${message.id}-${section.speakLanguage}-${String(index)}`,
          showOrigin: index === 0,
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
  target: ShowCardTarget,
  options: {
    readonly isSpeaking: boolean
    readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
    readonly onStopSpeak: Msg
    readonly onClose: Msg
  },
) =>
  styled(h.div, modalStyles.showOverlay())
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Enlarged translation card')
    .children(
      styled(h.div, modalStyles.showCard()).children(
        styled(h.span, styles.sourceMeta()).children(LANGUAGE_LABELS[target.language]),
        styled(h.p, modalStyles.showCardText()).children(target.text),
        target.pronunciation.length > 0 && styled(h.p, styles.pronunciationStrip()).children(target.pronunciation),
        styled(h.div, styles.actionGroup()).children(
          styled(
            Button(h, {
              onPress: options.isSpeaking
                ? options.onStopSpeak
                : options.onSpeak(target.messageId, target.text, target.language),
            }),
            styles.speakAction(),
          ).children(options.isSpeaking ? stopIcon(h) : speakerIcon(h), options.isSpeaking ? 'Stop audio' : 'Speak'),
          styled(Button(h, { onPress: options.onClose }), styles.ghostButton()).children('Close'),
        ),
      ),
    )
