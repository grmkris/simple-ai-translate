import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, LanguageCode, SUPPORTED_LANGUAGES, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { ChatMode, ImageAttachment } from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import type { VoicePhase } from './AppModel.ts'
import { cameraIcon, micIcon, sendIcon, stopIcon, swapIcon } from './Icons.ts'
import { ui } from './ui.ts'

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
  Button(h, { onPress: onRemove })
    .class(ui.extraLangChip)
    .key(code)
    .attr('aria-label', `Remove ${LANGUAGE_LABELS[code]}`)
    .children(
      h.span.class(isCached ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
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
  return h.div
    .class('flex flex-wrap items-center gap-1.5 px-0.5 min-w-0')
    .children(
      ...props.extraTargetLanguages.map((code) =>
        renderExtraLangChip(
          h,
          code,
          props.cachedVoices.includes(code),
          props.handlers.onRemoveExtraLanguage(code),
          '+',
        ),
      ),
      props.mode === 'deep' &&
        Button(h, { onPress: props.handlers.onResetMode })
          .class(ui.extraLangChip)
          .attr('aria-label', 'Switch back to Local first')
          .children('Cloud deep ×'),
      props.autoSpeak &&
        Button(h, { onPress: props.handlers.onDisableAutoSpeak })
          .class(
            'inline-flex items-center gap-1.5 min-h-[28px] px-2.5 rounded-full border-0 bg-cobalt-bg text-cobalt text-[13px] font-semibold cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-cobalt-hover',
          )
          .attr('aria-label', 'Turn off auto-speak')
          .children('Auto-speak ×'),
    )
}

const langSelectClass =
  'flex-1 w-full min-w-0 min-h-[34px] pe-1.5 text-[14px] font-semibold bg-transparent border-0 rounded-full cursor-pointer overflow-clip text-ellipsis whitespace-nowrap'

const renderBottomLanguageBar = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly handlers: Pick<ComposerHandlers<Msg>, 'onNativeChange' | 'onTargetChange' | 'onSwap'>
  },
) =>
  h.div
    .class(
      'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 w-full p-[3px] bg-surface-muted rounded-full shadow-control',
    )
    .children(
      h.div.class('flex items-center gap-2 min-w-0 ps-3').children(
        h.span
          .class(props.cachedVoices.includes(props.nativeLanguage) ? ui.dotReady : ui.dotMuted)
          .attr('aria-hidden', 'true')
          .attr('title', voiceReadyTitle(props.nativeLanguage, props.cachedVoices)),
        h.select
          .class(langSelectClass)
          .attr('aria-label', 'Your language')
          .value(props.nativeLanguage)
          .on('change', ({ value }) => {
            const decoded = decodeLanguage(value)
            return Option.isSome(decoded) ? props.handlers.onNativeChange(decoded.value) : undefined
          })
          .children(...languageOptions(h)),
      ),
      Button(h, { onPress: props.handlers.onSwap })
        .class(ui.touchControl, 'inline-flex items-center justify-center size-8 bg-surface shadow-control')
        .attr('aria-label', 'Swap languages')
        .children(swapIcon(h)),
      h.div.class('flex items-center gap-2 min-w-0 ps-3').children(
        h.span
          .class(props.cachedVoices.includes(props.targetLanguage) ? ui.dotReady : ui.dotMuted)
          .attr('aria-hidden', 'true')
          .attr('title', voiceReadyTitle(props.targetLanguage, props.cachedVoices)),
        h.select
          .class(langSelectClass)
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
  h.div.class(ui.thumbGrid).children(
    ...images.map((image) =>
      h.div
        .class(ui.thumbWrap)
        .key(image.id)
        .children(
          h.img.class(ui.thumbImage).attr('src', image.dataUrl).attr('alt', image.name),
          Button(h, { onPress: onRemoveImage(image.id) })
            .class(
              'absolute top-1 end-1 size-[22px] rounded-full border-0 bg-ink text-surface text-[13px] font-bold cursor-pointer',
            )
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
  const buttonClass =
    voicePhase === 'recording'
      ? 'flex-1 min-w-0 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 border-0 rounded-inner bg-danger-bg text-danger text-[14px] font-bold cursor-pointer select-none touch-none whitespace-nowrap overflow-clip scale-[0.98]'
      : 'flex-1 min-w-0 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 border-0 rounded-inner bg-surface-muted text-ink text-[14px] font-semibold cursor-pointer select-none touch-none whitespace-nowrap overflow-clip transition-[background-color,color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover'

  return h.div.class('flex-1 min-w-0 flex items-center gap-1.5').children(
    h.button
      .class(buttonClass)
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
      Button(h, { onPress: handlers.onCancelHoldVoice })
        .class(ui.touchControl, ui.ghostButton)
        .attr('aria-label', 'Cancel recording')
        .children('Cancel'),
  )
}

const sendBtnClass =
  'inline-flex items-center justify-center size-[44px] border-0 rounded-inner bg-accent text-on-accent cursor-pointer shrink-0 transition-[background-color,opacity,transform] duration-120 ease-standard active:scale-[0.96] disabled:opacity-35 disabled:cursor-not-allowed hover:not-disabled:bg-accent-hover'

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
  h.div.class('flex items-center gap-2 min-w-0').children(
    h.label
      .class(
        'inline-flex items-center justify-center size-[44px] rounded-inner bg-surface-muted text-ink cursor-pointer shrink-0 transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover',
      )
      .children(
        cameraIcon(h),
        h.input
          .class('sr-only')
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
      : h.span.class('flex-1'),
    props.isStreaming
      ? Button(h, { onPress: props.handlers.onStop })
          .class(sendBtnClass)
          .attr('aria-label', 'Stop')
          .children(stopIcon(h))
      : Button(h, {
          props: { disabled: !props.canSend, focusableWhenDisabled: true },
          onPress: props.handlers.onSubmit,
        })
          .class(sendBtnClass)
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

  return h.footer.class('w-full pt-1 pb-3.5 px-3.5 bg-canvas grid gap-2').children(
    h.div.class('w-full max-w-[680px] mx-auto grid gap-1.5 min-w-0').children(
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
    h.form
      .class('w-full max-w-[680px] mx-auto p-2.5 rounded-composer bg-surface shadow-composer grid gap-2 min-w-0')
      .on('submit', props.handlers.onSubmit)
      .children(
        renderPendingThumbs(h, props.pendingImages, props.handlers.onRemoveImage),
        h.textarea
          .class(
            'w-full min-w-0 field-sizing-content min-h-[40px] max-h-[140px] p-1.5 border-0 rounded-chip bg-transparent resize-none text-[16px] leading-[1.4]',
          )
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
