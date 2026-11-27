import { Button, RadioGroup } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, type ChatMode, type ImageAttachment, type LanguageCode } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import type { VoicePhase } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import * as composerStyles from './Composer.styles.ts'
import { styled } from './Styled.ts'
import type { VoiceEngineKind } from './voice/SpeechInput.ts'

export interface ComposerHandlers<Msg> {
  readonly onPickFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveImage: (id: string) => Msg
  readonly onDraftChange: (value: string) => Msg
  readonly onSubmit: Msg
  readonly onStop: Msg
  readonly onModeChange: (mode: ChatMode) => Msg
  readonly onPressHoldVoice: Msg
  readonly onReleaseHoldVoice: Msg
  readonly onCancelHoldVoice: Msg
}

const MODE_ITEMS = [{ value: 'instant' }, { value: 'deep' }] as const
const decodeMode = Schema.decodeUnknownOption(Schema.Literals(['instant', 'deep']))

const engineFootnote = (
  mode: ChatMode,
  localStatus: LocalAiStatus,
  voiceEngine: VoiceEngineKind | null,
  extraCount: number,
): string => {
  const voiceTag = voiceEngine === 'local-audio' ? ' · Local STT' : ''
  const multiTag = extraCount > 0 ? ` · ${String(extraCount + 1)} langs` : ''
  if (mode === 'deep') return `Cloud Deep · Qwen4-Max${multiTag}${voiceTag}`
  if (localStatus === 'ready') return `On-device Gemini Nano first · Cloud backup${multiTag}${voiceTag}`
  return `Fast Cloud backup · On-device AI ready in Chrome${multiTag}${voiceTag}`
}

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
  voicePhase: VoicePhase,
  handlers: Pick<ComposerHandlers<Msg>, 'onPressHoldVoice' | 'onReleaseHoldVoice' | 'onCancelHoldVoice'>,
) => {
  const label =
    voicePhase === 'recording'
      ? 'Release to transcribe'
      : voicePhase === 'transcribing'
        ? 'Transcribing…'
        : 'Hold to talk'
  const buttonStyle = voicePhase === 'recording' ? composerStyles.micButtonListening() : composerStyles.micButton()

  return styled(h.div, composerStyles.voiceControlGroup()).children(
    styled(h.button, buttonStyle)
      .attr('type', 'button')
      .attr('aria-label', label)
      .attr('aria-pressed', voicePhase === 'recording' ? 'true' : 'false')
      .attr('disabled', voicePhase === 'transcribing' ? '' : undefined)
      .on('pointerdown', handlers.onPressHoldVoice)
      .on('mouseup', handlers.onReleaseHoldVoice)
      .on('keydown', ({ key, repeat }) =>
        !repeat && (key === ' ' || key === 'Enter') ? handlers.onPressHoldVoice : undefined,
      )
      .on('keyup', ({ key }) => (key === ' ' || key === 'Enter' ? handlers.onReleaseHoldVoice : undefined))
      .children(label),
    voicePhase === 'recording' &&
      styled(Button(h, { onPress: handlers.onCancelHoldVoice }), styles.ghostButton())
        .attr('aria-label', 'Cancel recording')
        .children('Cancel'),
  )
}

const renderDockFooter = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly mode: ChatMode
    readonly localStatus: LocalAiStatus
    readonly lastVoiceEngine: VoiceEngineKind | null
    readonly extraCount: number
    readonly onModeChange: (mode: ChatMode) => Msg
  },
) =>
  styled(h.div, composerStyles.dockFooter()).children(
    RadioGroup(h, {
      props: { value: props.mode, items: MODE_ITEMS },
      onEmit: {
        Picked: ({ value }) => {
          const decoded = decodeMode(value)
          return Option.isSome(decoded) ? props.onModeChange(decoded.value) : undefined
        },
      },
      view: (parts) =>
        parts
          .root(styled(h.div, composerStyles.modeGroup()).attr('aria-label', 'Translation engine'))
          .children(
            parts
              .radio({ element: styled(h.button, composerStyles.modeOption()), value: 'instant' })
              .children('Local first'),
            parts
              .radio({ element: styled(h.button, composerStyles.modeOption()), value: 'deep' })
              .children('Cloud deep'),
          ),
    }),
    styled(h.span, styles.metaText()).children(
      engineFootnote(props.mode, props.localStatus, props.lastVoiceEngine, props.extraCount),
    ),
  )

export const renderComposer = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly mode: ChatMode
    readonly localStatus: LocalAiStatus
    readonly draft: string
    readonly pendingImages: ReadonlyArray<ImageAttachment>
    readonly isStreaming: boolean
    readonly voiceSupported: boolean
    readonly voicePhase: VoicePhase
    readonly lastVoiceEngine: VoiceEngineKind | null
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  const canSend = !props.isStreaming && (props.draft.trim().length > 0 || props.pendingImages.length > 0)
  return styled(h.footer, composerStyles.composerDock()).children(
    styled(h.form, composerStyles.composerBox())
      .on('submit', props.handlers.onSubmit)
      .children(
        renderPendingThumbs(h, props.pendingImages, props.handlers.onRemoveImage),
        styled(h.div, composerStyles.composerInputRow()).children(
          styled(h.label, composerStyles.attachLabel()).children(
            'Photo',
            styled(h.input, composerStyles.hiddenInput())
              .attr('type', 'file')
              .attr('accept', 'image/*')
              .attr('multiple', '')
              .attr('aria-label', 'Attach photo')
              .on('change', ({ files }) =>
                files !== undefined && files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined,
              ),
          ),
          props.voiceSupported && renderHoldVoiceControl(h, props.voicePhase, props.handlers),
          styled(h.textarea, composerStyles.composerTextarea())
            .attr('aria-label', 'Message to translate')
            .attr('rows', '1')
            .attr(
              'placeholder',
              `Type, paste, or hold mic in ${LANGUAGE_LABELS[props.nativeLanguage]} or ${LANGUAGE_LABELS[props.targetLanguage]}…`,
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
                composerStyles.sendButton(),
              ).children('Translate'),
        ),
      ),
    renderDockFooter(h, {
      mode: props.mode,
      localStatus: props.localStatus,
      lastVoiceEngine: props.lastVoiceEngine,
      extraCount: props.extraTargetLanguages.length,
      onModeChange: props.handlers.onModeChange,
    }),
  )
}
