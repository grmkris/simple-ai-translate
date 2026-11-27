import { Button, RadioGroup, Switch } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import {
  LANGUAGE_LABELS,
  LanguageCode,
  MAX_EXTRA_TARGET_LANGUAGES,
  SUPPORTED_LANGUAGES,
  localVoicePackOf,
} from '@simple-ai-translate/protocol'
import type { ChatMode, ImageAttachment } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import * as styles from './App.styles.ts'
import type { VoicePhase } from './AppModel.ts'
import * as composerStyles from './Composer.styles.ts'
import { cameraIcon, micIcon, sendIcon, stopIcon, swapIcon } from './Icons.ts'
import * as sheetStyles from './ModelsSheet.styles.ts'
import { styled } from './Styled.ts'

export interface ComposerHandlers<Msg> {
  readonly onNativeChange: (language: LanguageCode) => Msg
  readonly onTargetChange: (language: LanguageCode) => Msg
  readonly onAddExtraLanguage: (language: LanguageCode) => Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onSwap: Msg
  readonly onOpenModels: Msg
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

interface LangBarProps<Msg> {
  readonly nativeLanguage: LanguageCode
  readonly targetLanguage: LanguageCode
  readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
  readonly cachedVoices: ReadonlyArray<LanguageCode>
  readonly handlers: ComposerHandlers<Msg>
}

const renderLangMetaRow = <Msg>(h: Html.H<Msg>, props: LangBarProps<Msg>) => {
  const available = SUPPORTED_LANGUAGES.filter(
    (code) =>
      code !== props.nativeLanguage && code !== props.targetLanguage && !props.extraTargetLanguages.includes(code),
  )
  const targetPack = localVoicePackOf(props.targetLanguage)
  const targetLoaded = props.cachedVoices.includes(props.targetLanguage)
  const hintText =
    targetPack === undefined
      ? `${LANGUAGE_LABELS[props.targetLanguage]}: OS voice`
      : targetLoaded
        ? `${LANGUAGE_LABELS[props.targetLanguage]}: Loaded`
        : `${LANGUAGE_LABELS[props.targetLanguage]}: Not loaded`

  return styled(h.div, composerStyles.langMetaRow()).children(
    styled(h.div, composerStyles.extraLangRow()).children(
      ...props.extraTargetLanguages.map((code) =>
        styled(Button(h, { onPress: props.handlers.onRemoveExtraLanguage(code) }), composerStyles.extraLangChip())
          .key(code)
          .attr('aria-label', `Remove ${LANGUAGE_LABELS[code]}`)
          .children(
            styled(h.span, props.cachedVoices.includes(code) ? sheetStyles.dotReady() : sheetStyles.dotMuted()).attr(
              'aria-hidden',
              'true',
            ),
            `${LANGUAGE_LABELS[code]} ×`,
          ),
      ),
      props.extraTargetLanguages.length < MAX_EXTRA_TARGET_LANGUAGES &&
        styled(h.select, composerStyles.addLangSelect())
          .attr('aria-label', 'Add target language')
          .value('')
          .on('change', ({ value }) => {
            const decoded = decodeLanguage(value)
            return Option.isSome(decoded) ? props.handlers.onAddExtraLanguage(decoded.value) : undefined
          })
          .children(
            h.option.attr('value', '').children('+ Language'),
            ...available.map((code) => h.option.key(code).attr('value', code).children(LANGUAGE_LABELS[code])),
          ),
    ),
    styled(Button(h, { onPress: props.handlers.onOpenModels }), composerStyles.voicePackHint()).children(
      styled(h.span, targetLoaded ? sheetStyles.dotReady() : sheetStyles.dotMuted()).attr('aria-hidden', 'true'),
      hintText,
    ),
  )
}

const renderBottomLanguageBar = <Msg>(h: Html.H<Msg>, props: LangBarProps<Msg>) => {
  const targetLoaded = props.cachedVoices.includes(props.targetLanguage)
  return styled(h.div, composerStyles.langDock()).children(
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
      styled(Button(h, { onPress: props.handlers.onSwap }), composerStyles.swapButton())
        .attr('aria-label', 'Swap languages')
        .children(swapIcon(h)),
      styled(h.div, composerStyles.langField()).children(
        styled(h.span, targetLoaded ? sheetStyles.dotReady() : sheetStyles.dotMuted())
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
    ),
    renderLangMetaRow(h, props),
  )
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
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  const canSend = !props.isStreaming && (props.draft.trim().length > 0 || props.pendingImages.length > 0)
  return styled(h.footer, composerStyles.composerDock()).children(
    renderBottomLanguageBar(h, {
      nativeLanguage: props.nativeLanguage,
      targetLanguage: props.targetLanguage,
      extraTargetLanguages: props.extraTargetLanguages,
      cachedVoices: props.cachedVoices,
      handlers: props.handlers,
    }),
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
