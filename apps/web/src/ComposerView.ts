import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, LanguageCode, SUPPORTED_LANGUAGES, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { ChatMode, ImageAttachment } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import { cx } from 'zyzz'
import * as styles from './App.styles.ts'
import type { VoicePhase } from './AppModel.ts'
import * as composerStyles from './Composer.styles.ts'
import { cameraIcon, micIcon, sendIcon, stopIcon, swapIcon } from './Icons.ts'
import * as sheetStyles from './ModelsSheet.styles.ts'
import { styled } from './Styled.ts'

export interface ComposerHandlers<Msg> {
  readonly onNativeChange: (language: LanguageCode) => Msg
  readonly onTargetChange: (language: LanguageCode) => Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onSwap: Msg
  readonly onPickFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveImage: (id: string) => Msg
  readonly onDraftChange: (value: string) => Msg
  readonly onSubmit: Msg
  readonly onStop: Msg
  readonly onResetMode: Msg
  readonly onDisableAutoSpeak: Msg
  readonly onPressHoldVoice: Msg
  readonly onReleaseHoldVoice: Msg
  readonly onCancelHoldVoice: Msg
}

const decodeLanguage = Schema.decodeUnknownOption(LanguageCode)

const languageOptions = <Msg>(h: Html.H<Msg>) =>
  SUPPORTED_LANGUAGES.map((code) => h.option.key(code).attr('value', code).children(LANGUAGE_LABELS[code]))

const voiceReadyTitle = (code: LanguageCode, cachedVoices: ReadonlyArray<LanguageCode>): string => {
  const pack = localVoicePackOf(code)
  if (pack === undefined) return `${LANGUAGE_LABELS[code]} uses device OS voice`
  return cachedVoices.includes(code)
    ? `${pack.label} loaded offline`
    : `${pack.label} not downloaded (${String(pack.sizeMb)} MB)`
}

export const renderExtraLangChip = <Msg>(
  h: Html.H<Msg>,
  code: LanguageCode,
  isCached: boolean,
  onRemove: Msg,
  prefix = '',
) =>
  styled(Button(h, { onPress: onRemove }), composerStyles.extraLangChip())
    .key(code)
    .attr('aria-label', `Remove ${LANGUAGE_LABELS[code]}`)
    .children(
      styled(h.span, isCached ? sheetStyles.dotReady() : sheetStyles.dotMuted()).attr('aria-hidden', 'true'),
      `${prefix}${LANGUAGE_LABELS[code]} ×`,
    )

const renderActiveChips = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly mode: ChatMode
    readonly autoSpeak: boolean
    readonly handlers: Pick<ComposerHandlers<Msg>, 'onRemoveExtraLanguage' | 'onResetMode' | 'onDisableAutoSpeak'>
  },
) => {
  const hasAny = props.extraTargetLanguages.length > 0 || props.mode === 'deep' || props.autoSpeak
  if (!hasAny) return false
  return styled(h.div, composerStyles.activeChipsRow()).children(
    ...props.extraTargetLanguages.map((code) =>
      renderExtraLangChip(h, code, props.cachedVoices.includes(code), props.handlers.onRemoveExtraLanguage(code), '+'),
    ),
    props.mode === 'deep' &&
      styled(Button(h, { onPress: props.handlers.onResetMode }), composerStyles.extraLangChip())
        .attr('aria-label', 'Switch back to Local first')
        .children('Cloud deep ×'),
    props.autoSpeak &&
      styled(Button(h, { onPress: props.handlers.onDisableAutoSpeak }), composerStyles.activeChipLive())
        .attr('aria-label', 'Turn off auto-speak')
        .children('Auto-speak ×'),
  )
}

const renderBottomLanguageBar = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly handlers: Pick<ComposerHandlers<Msg>, 'onNativeChange' | 'onTargetChange' | 'onSwap'>
  },
) =>
  styled(h.div, composerStyles.langPill()).children(
    styled(h.div, composerStyles.langField()).children(
      styled(
        h.span,
        props.cachedVoices.includes(props.nativeLanguage) ? sheetStyles.dotReady() : sheetStyles.dotMuted(),
      )
        .attr('aria-hidden', 'true')
        .attr('title', voiceReadyTitle(props.nativeLanguage, props.cachedVoices)),
      styled(h.select, composerStyles.langSelect())
        .attr('aria-label', 'Your language')
        .value(props.nativeLanguage)
        .on('change', ({ value }) => {
          const decoded = decodeLanguage(value)
          return Option.isSome(decoded) ? props.handlers.onNativeChange(decoded.value) : undefined
        })
        .children(...languageOptions(h)),
    ),
    styled(Button(h, { onPress: props.handlers.onSwap }), cx(styles.touchControl(), composerStyles.swapButton()))
      .attr('aria-label', 'Swap languages')
      .children(swapIcon(h)),
    styled(h.div, composerStyles.langField()).children(
      styled(
        h.span,
        props.cachedVoices.includes(props.targetLanguage) ? sheetStyles.dotReady() : sheetStyles.dotMuted(),
      )
        .attr('aria-hidden', 'true')
        .attr('title', voiceReadyTitle(props.targetLanguage, props.cachedVoices)),
      styled(h.select, composerStyles.langSelect())
        .attr('aria-label', 'Destination language')
        .value(props.targetLanguage)
        .on('change', ({ value }) => {
          const decoded = decodeLanguage(value)
          return Option.isSome(decoded) ? props.handlers.onTargetChange(decoded.value) : undefined
        })
        .children(...languageOptions(h)),
    ),
  )

const renderPendingThumbs = <Msg>(
  h: Html.H<Msg>,
  images: ReadonlyArray<ImageAttachment>,
  onRemoveImage: (id: string) => Msg,
) =>
  images.length > 0 &&
  styled(h.div, styles.thumbGrid()).children(
    ...images.map((image) =>
      styled(h.div, styles.thumbWrap())
        .key(image.id)
        .children(
          styled(h.img, styles.thumbImage()).attr('src', image.dataUrl).attr('alt', image.name),
          styled(Button(h, { onPress: onRemoveImage(image.id) }), styles.thumbRemove())
            .attr('aria-label', `Remove ${image.name}`)
            .children('×'),
        ),
    ),
  )

const renderHoldVoiceControl = <Msg>(
  h: Html.H<Msg>,
  nativeLanguage: LanguageCode,
  voicePhase: VoicePhase,
  handlers: Pick<ComposerHandlers<Msg>, 'onPressHoldVoice' | 'onReleaseHoldVoice' | 'onCancelHoldVoice'>,
) => {
  const langName = LANGUAGE_LABELS[nativeLanguage]
  const ariaLabel =
    voicePhase === 'recording'
      ? 'Release to transcribe'
      : voicePhase === 'transcribing'
        ? 'Transcribing…'
        : 'Hold to talk'
  const visibleLabel =
    voicePhase === 'recording'
      ? `Listening in ${langName}…`
      : voicePhase === 'transcribing'
        ? 'Transcribing…'
        : `Hold to speak ${langName}`
  const buttonStyle = voicePhase === 'recording' ? composerStyles.micButtonListening() : composerStyles.micButton()

  return styled(h.div, composerStyles.voiceControlGroup()).children(
    styled(h.button, buttonStyle)
      .attr('type', 'button')
      .attr('aria-label', ariaLabel)
      .attr('aria-pressed', voicePhase === 'recording' ? 'true' : 'false')
      .attr('disabled', voicePhase === 'transcribing' ? '' : undefined)
      .on('pointerdown', handlers.onPressHoldVoice)
      .on('mouseup', handlers.onReleaseHoldVoice)
      .on('keydown', ({ key, repeat }) =>
        !repeat && (key === ' ' || key === 'Enter') ? handlers.onPressHoldVoice : undefined,
      )
      .on('keyup', ({ key }) => (key === ' ' || key === 'Enter' ? handlers.onReleaseHoldVoice : undefined))
      .children(micIcon(h), visibleLabel),
    voicePhase === 'recording' &&
      styled(Button(h, { onPress: handlers.onCancelHoldVoice }), cx(styles.touchControl(), styles.ghostButton()))
        .attr('aria-label', 'Cancel recording')
        .children('Cancel'),
  )
}

const renderComposerActions = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly canSend: boolean
    readonly isStreaming: boolean
    readonly voiceSupported: boolean
    readonly voicePhase: VoicePhase
    readonly handlers: ComposerHandlers<Msg>
  },
) =>
  styled(h.div, composerStyles.composerActionRow()).children(
    styled(h.label, composerStyles.attachLabel()).children(
      cameraIcon(h),
      styled(h.input, composerStyles.hiddenInput())
        .attr('type', 'file')
        .attr('accept', 'image/*')
        .attr('multiple', '')
        .attr('aria-label', 'Attach photo')
        .on('change', ({ files }) =>
          files !== undefined && files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined,
        ),
    ),
    props.voiceSupported
      ? renderHoldVoiceControl(h, props.nativeLanguage, props.voicePhase, props.handlers)
      : styled(h.span, composerStyles.spacer()),
    props.isStreaming
      ? styled(Button(h, { onPress: props.handlers.onStop }), composerStyles.sendButton())
          .attr('aria-label', 'Stop')
          .children(stopIcon(h))
      : styled(
          Button(h, {
            props: { disabled: !props.canSend, focusableWhenDisabled: true },
            onPress: props.handlers.onSubmit,
          }),
          composerStyles.sendButton(),
        )
          .attr('aria-label', 'Translate')
          .children(sendIcon(h)),
  )

export const renderComposer = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly mode: ChatMode
    readonly autoSpeak: boolean
    readonly draft: string
    readonly pendingImages: ReadonlyArray<ImageAttachment>
    readonly isStreaming: boolean
    readonly voiceSupported: boolean
    readonly voicePhase: VoicePhase
    readonly liveTranscript: string
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  const canSend = !props.isStreaming && (props.draft.trim().length > 0 || props.pendingImages.length > 0)
  const liveChunk = props.liveTranscript.trim()
  const displayDraft =
    props.voicePhase !== 'idle' && liveChunk.length > 0
      ? props.draft.trim().length > 0
        ? `${props.draft.trim()} ${liveChunk}`
        : liveChunk
      : props.draft
  const placeholder =
    props.voicePhase === 'recording'
      ? `Listening in ${LANGUAGE_LABELS[props.nativeLanguage]}…`
      : 'Type or paste a phrase…'

  return styled(h.footer, composerStyles.composerDock()).children(
    styled(h.div, composerStyles.langDock()).children(
      renderActiveChips(h, {
        extraTargetLanguages: props.extraTargetLanguages,
        cachedVoices: props.cachedVoices,
        mode: props.mode,
        autoSpeak: props.autoSpeak,
        handlers: props.handlers,
      }),
      renderBottomLanguageBar(h, {
        nativeLanguage: props.nativeLanguage,
        targetLanguage: props.targetLanguage,
        cachedVoices: props.cachedVoices,
        handlers: props.handlers,
      }),
    ),
    styled(h.form, composerStyles.composerBox())
      .on('submit', props.handlers.onSubmit)
      .children(
        renderPendingThumbs(h, props.pendingImages, props.handlers.onRemoveImage),
        styled(h.textarea, composerStyles.composerTextarea())
          .attr('aria-label', 'Message to translate')
          .attr('rows', '1')
          .attr('placeholder', placeholder)
          .value(displayDraft)
          .on('input', ({ value }) => props.handlers.onDraftChange(value))
          .on(
            'keydown',
            ({ key, shift, composing }) =>
              key === 'Enter' && !shift && !composing ? props.handlers.onSubmit : undefined,
            { preventDefault: true },
          ),
        renderComposerActions(h, {
          nativeLanguage: props.nativeLanguage,
          canSend,
          isStreaming: props.isStreaming,
          voiceSupported: props.voiceSupported,
          voicePhase: props.voicePhase,
          handlers: props.handlers,
        }),
      ),
  )
}
