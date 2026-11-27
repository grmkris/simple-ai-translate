import { Button, RadioGroup, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import {
  LANGUAGES,
  LANGUAGE_LABELS,
  LanguageCode,
  SUPPORTED_LANGUAGES,
  splitTranslationParts,
  type ChatMode,
  type ImageAttachment,
} from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import { styled } from './Styled.ts'
import type { TtsEngineKind } from './tts/TtsService.ts'

export interface ThreadMessageView {
  readonly id: string
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly images: ReadonlyArray<ImageAttachment>
  readonly status: 'done' | 'streaming' | 'error'
  readonly model: string
  readonly speakText: string
  readonly speakLanguage: LanguageCode
}

export interface HeaderHandlers<Msg> {
  readonly onNativeChange: (language: LanguageCode) => Msg
  readonly onTargetChange: (language: LanguageCode) => Msg
  readonly onSwap: Msg
  readonly onModeChange: (mode: ChatMode) => Msg
  readonly onAutoSpeakChange: (enabled: boolean) => Msg
  readonly onClear: Msg
}

export interface ComposerHandlers<Msg> {
  readonly onPickFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveImage: (id: string) => Msg
  readonly onDraftChange: (value: string) => Msg
  readonly onSubmit: Msg
  readonly onStop: Msg
}

const STARTER_PROMPTS = [
  'Can I have two espressos and still water, please?',
  'Which platform does the next train to the city center leave from?',
  'Does this dish contain nuts or dairy?',
] as const

const MODE_ITEMS = [{ value: 'instant' }, { value: 'deep' }] as const

const decodeLanguage = Schema.decodeUnknownOption(LanguageCode)
const decodeMode = Schema.decodeUnknownOption(Schema.Literals(['instant', 'deep']))

const languageOptions = <Msg>(h: Html.H<Msg>) =>
  SUPPORTED_LANGUAGES.map((code) =>
    h.option.key(code).attr('value', code).children(`${LANGUAGE_LABELS[code]} (${LANGUAGES[code].nativeName})`),
  )

const engineLabel = (engine: TtsEngineKind): string => {
  if (engine === 'kokoro-webgpu') return 'Kokoro WebGPU'
  if (engine === 'kokoro-wasm') return 'Kokoro WASM'
  return 'Browser Speech'
}

export const renderHeader = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly mode: ChatMode
    readonly autoSpeak: boolean
    readonly lastEngine: TtsEngineKind | null
    readonly hasMessages: boolean
    readonly handlers: HeaderHandlers<Msg>
  },
) =>
  styled(h.header, styles.topBar()).children(
    styled(h.div, styles.topBarInner()).children(
      styled(h.div, styles.brandRow()).children(
        styled(h.h1, styles.brandTitle()).children('Translate'),
        props.lastEngine !== null && styled(h.span, styles.speakingBadge()).children(engineLabel(props.lastEngine)),
      ),
      styled(h.div, styles.controlsRow()).children(
        styled(h.div, styles.langGroup()).children(
          styled(h.select, styles.select())
            .attr('aria-label', 'Your language')
            .value(props.nativeLanguage)
            .on('change', ({ value }) => {
              const decoded = decodeLanguage(value)
              return Option.isSome(decoded) ? props.handlers.onNativeChange(decoded.value) : undefined
            })
            .children(...languageOptions(h)),
          styled(Button(h, { onPress: props.handlers.onSwap }), styles.ghostButton())
            .attr('aria-label', 'Swap languages')
            .children('⇄'),
          styled(h.select, styles.select())
            .attr('aria-label', 'Destination language')
            .value(props.targetLanguage)
            .on('change', ({ value }) => {
              const decoded = decodeLanguage(value)
              return Option.isSome(decoded) ? props.handlers.onTargetChange(decoded.value) : undefined
            })
            .children(...languageOptions(h)),
        ),
        RadioGroup(h, {
          props: { value: props.mode, items: MODE_ITEMS },
          onEmit: {
            Picked: ({ value }) => {
              const decoded = decodeMode(value)
              return Option.isSome(decoded) ? props.handlers.onModeChange(decoded.value) : undefined
            },
          },
          view: (parts) =>
            parts
              .root(styled(h.div, styles.modeGroup()).attr('aria-label', 'Translation speed'))
              .children(
                parts.radio({ element: styled(h.button, styles.modeOption()), value: 'instant' }).children('Instant'),
                parts.radio({ element: styled(h.button, styles.modeOption()), value: 'deep' }).children('Deep'),
              ),
        }),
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
    readonly onPickStarter: (prompt: string) => Msg
  },
) =>
  styled(h.section, styles.emptyState()).children(
    styled(h.h2, styles.emptyHeading()).children(
      `Translate between ${LANGUAGE_LABELS[props.nativeLanguage]} and ${LANGUAGE_LABELS[props.targetLanguage]}`,
    ),
    styled(h.p, styles.emptyBody()).children(
      'Type a phrase or snap a menu, sign, or label. Turn on Auto-speak to hear translations aloud directly in your browser.',
    ),
    styled(h.div, styles.starterGrid()).children(
      ...STARTER_PROMPTS.map((prompt) =>
        styled(Button(h, { onPress: props.onPickStarter(prompt) }), styles.starterChip())
          .key(prompt)
          .children(prompt),
      ),
    ),
  )

export const renderMessage = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  options: {
    readonly speakingMessageId: string | null
    readonly copiedMessageId: string | null
    readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
    readonly onStopSpeak: Msg
    readonly onCopy: (messageId: string, text: string) => Msg
  },
) => {
  if (message.role === 'user') {
    return styled(h.article, styles.userRow())
      .key(message.id)
      .children(
        styled(h.div, styles.userBubble()).children(
          message.images.length > 0 &&
            styled(h.div, styles.thumbGrid()).children(
              ...message.images.map((image) =>
                styled(h.div, styles.thumbWrap())
                  .key(image.id)
                  .children(styled(h.img, styles.thumbImage()).attr('src', image.dataUrl).attr('alt', image.name)),
              ),
            ),
          message.text.length > 0 && h.p.children(message.text),
        ),
      )
  }

  const { primary, note } = splitTranslationParts(message.text)
  const speakable = message.speakText.length > 0 ? message.speakText : primary
  const isSpeaking = options.speakingMessageId === message.id
  const isCopied = options.copiedMessageId === message.id

  return styled(h.article, styles.assistantRow())
    .key(message.id)
    .children(
      styled(h.div, styles.assistantCard()).children(
        message.status === 'error'
          ? styled(h.p, styles.errorBanner()).children(message.text)
          : styled(h.p, styles.translationPrimary())
              .attr('aria-live', 'polite')
              .children(primary.length > 0 ? primary : 'Translating...'),
        note.length > 0 && styled(h.p, styles.translationNote()).children(note),
        styled(h.div, styles.messageFooter()).children(
          styled(h.div, styles.messageActions()).children(
            speakable.length > 0 &&
              styled(
                Button(h, {
                  onPress: isSpeaking
                    ? options.onStopSpeak
                    : options.onSpeak(message.id, speakable, message.speakLanguage),
                }),
                styles.smallAction(),
              ).children(isSpeaking ? 'Stop audio' : 'Speak'),
            primary.length > 0 &&
              styled(Button(h, { onPress: options.onCopy(message.id, primary) }), styles.smallAction()).children(
                isCopied ? 'Copied' : 'Copy',
              ),
          ),
          styled(h.span, styles.metaText()).children(
            message.status === 'streaming'
              ? 'Streaming...'
              : `${message.model} · ${LANGUAGE_LABELS[message.speakLanguage]}`,
          ),
        ),
      ),
    )
}

export const renderComposer = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly draft: string
    readonly pendingImages: ReadonlyArray<ImageAttachment>
    readonly isStreaming: boolean
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  const canSend = !props.isStreaming && (props.draft.trim().length > 0 || props.pendingImages.length > 0)
  return styled(h.footer, styles.composerDock()).children(
    styled(h.form, styles.composerBox())
      .on('submit', props.handlers.onSubmit)
      .children(
        props.pendingImages.length > 0 &&
          styled(h.div, styles.thumbGrid()).children(
            ...props.pendingImages.map((image) =>
              styled(h.div, styles.thumbWrap())
                .key(image.id)
                .children(
                  styled(h.img, styles.thumbImage()).attr('src', image.dataUrl).attr('alt', image.name),
                  styled(Button(h, { onPress: props.handlers.onRemoveImage(image.id) }), styles.thumbRemove())
                    .attr('aria-label', `Remove ${image.name}`)
                    .children('×'),
                ),
            ),
          ),
        styled(h.div, styles.composerInputRow()).children(
          styled(h.label, styles.attachLabel()).children(
            'Photo',
            styled(h.input, styles.hiddenInput())
              .attr('type', 'file')
              .attr('accept', 'image/*')
              .attr('multiple', '')
              .attr('aria-label', 'Attach photo')
              .on('change', ({ files }) =>
                files !== undefined && files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined,
              ),
          ),
          styled(h.textarea, styles.composerTextarea())
            .attr('aria-label', 'Message to translate')
            .attr('rows', '1')
            .attr(
              'placeholder',
              `Write in ${LANGUAGE_LABELS[props.nativeLanguage]} or ${LANGUAGE_LABELS[props.targetLanguage]}...`,
            )
            .value(props.draft)
            .on('input', ({ value }) => props.handlers.onDraftChange(value))
            .on(
              'keydown',
              ({ key, shift, composing }) =>
                key === 'Enter' && !shift && !composing ? props.handlers.onSubmit : undefined,
              { preventDefault: true },
            ),
          props.isStreaming
            ? styled(Button(h, { onPress: props.handlers.onStop }), styles.ghostButton()).children('Stop')
            : styled(
                Button(h, {
                  props: { disabled: !canSend, focusableWhenDisabled: true },
                  onPress: props.handlers.onSubmit,
                }),
                styles.sendButton(),
              ).children('Send'),
        ),
      ),
  )
}
