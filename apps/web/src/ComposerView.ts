import { Button, RadioGroup, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import type { ChatMode, ImageAttachment } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import type { VoicePhase } from './AppModel.ts'
import * as composerStyles from './Composer.styles.ts'
import { cameraIcon, micIcon, sendIcon, stopIcon } from './Icons.ts'
import { styled } from './Styled.ts'

export interface ComposerHandlers<Msg> {
  readonly onPickFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveImage: (id: string) => Msg
  readonly onDraftChange: (value: string) => Msg
  readonly onSubmit: Msg
  readonly onStop: Msg
  readonly onModeChange: (mode: ChatMode) => Msg
  readonly onAutoSpeakChange: (enabled: boolean) => Msg
  readonly onPressHoldVoice: Msg
  readonly onReleaseHoldVoice: Msg
  readonly onCancelHoldVoice: Msg
}

const MODE_ITEMS = [{ value: 'instant' }, { value: 'deep' }] as const
const decodeMode = Schema.decodeUnknownOption(Schema.Literals(['instant', 'deep']))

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
      .children(micIcon(h), label),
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
    readonly autoSpeak: boolean
    readonly onModeChange: (mode: ChatMode) => Msg
    readonly onAutoSpeakChange: (enabled: boolean) => Msg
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
    Switch(h, {
      props: { checked: props.autoSpeak, name: 'auto-speak' },
      onToggle: ({ checked }) => props.onAutoSpeakChange(checked),
      view: (parts) =>
        styled(h.label, composerStyles.switchField()).children(
          'Auto-speak',
          parts
            .root(styled(h.button, composerStyles.switchTrack()).attr('aria-label', 'Auto-speak translations'))
            .children(parts.thumb(styled(h.span, composerStyles.switchThumb()))),
        ),
    }),
  )

export const renderComposer = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly mode: ChatMode
    readonly autoSpeak: boolean
    readonly draft: string
    readonly pendingImages: ReadonlyArray<ImageAttachment>
    readonly isStreaming: boolean
    readonly voiceSupported: boolean
    readonly voicePhase: VoicePhase
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  const canSend = !props.isStreaming && (props.draft.trim().length > 0 || props.pendingImages.length > 0)
  return styled(h.footer, composerStyles.composerDock()).children(
    styled(h.form, composerStyles.composerBox())
      .on('submit', props.handlers.onSubmit)
      .children(
        renderPendingThumbs(h, props.pendingImages, props.handlers.onRemoveImage),
        styled(h.textarea, composerStyles.composerTextarea())
          .attr('aria-label', 'Message to translate')
          .attr('rows', '1')
          .attr('placeholder', 'Type or paste a phrase…')
          .value(props.draft)
          .on('input', ({ value }) => props.handlers.onDraftChange(value))
          .on(
            'keydown',
            ({ key, shift, composing }) =>
              key === 'Enter' && !shift && !composing ? props.handlers.onSubmit : undefined,
            { preventDefault: true },
          ),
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
            ? renderHoldVoiceControl(h, props.voicePhase, props.handlers)
            : styled(h.span, composerStyles.spacer()),
          props.isStreaming
            ? styled(Button(h, { onPress: props.handlers.onStop }), composerStyles.sendButton())
                .attr('aria-label', 'Stop')
                .children(stopIcon(h))
            : styled(
                Button(h, {
                  props: { disabled: !canSend, focusableWhenDisabled: true },
                  onPress: props.handlers.onSubmit,
                }),
                composerStyles.sendButton(),
              )
                .attr('aria-label', 'Translate')
                .children(sendIcon(h)),
        ),
      ),
    renderDockFooter(h, {
      mode: props.mode,
      autoSpeak: props.autoSpeak,
      onModeChange: props.handlers.onModeChange,
      onAutoSpeakChange: props.handlers.onAutoSpeakChange,
    }),
  )
}
