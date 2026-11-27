import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { ChatMode, ImageAttachment, LanguageCode } from '@simple-ai-translate/protocol'
import type { VoicePhase, VoiceReleaseMode } from './AppModel.ts'
import {
  chevronDownIcon,
  micIcon,
  morphIcons,
  paperclipIcon,
  sendIcon,
  stopIcon,
  swapIcon,
  voiceWaveGlyph,
} from './Icons.ts'
import { ui } from './ui.ts'

export interface ComposerHandlers<Msg> {
  readonly onOpenNativePicker: Msg
  readonly onOpenTargetPicker: Msg
  readonly onRemoveExtraLanguage: (language: LanguageCode) => Msg
  readonly onSwap: Msg
  readonly onPickFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveImage: (id: string) => Msg
  readonly onDraftChange: (value: string) => Msg
  readonly onSubmit: Msg
  readonly onStop: Msg
  readonly onResetMode: Msg
  readonly onDisableAutoSpeak: Msg
  readonly onEnableVoiceAutoSend: Msg
  readonly onPressHoldVoice: (x: number, y: number, pointerType: string) => Msg
  readonly onReleaseHoldVoice: (x?: number, y?: number) => Msg
  readonly onFinishVoiceAsEdit: Msg
  readonly onCancelHoldVoice: Msg
}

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
    readonly voiceAutoSend: boolean
    readonly handlers: Pick<
      ComposerHandlers<Msg>,
      'onRemoveExtraLanguage' | 'onResetMode' | 'onDisableAutoSpeak' | 'onEnableVoiceAutoSend'
    >
  },
) => {
  const hasAny =
    props.extraTargetLanguages.length > 0 || props.mode === 'deep' || props.autoSpeak || !props.voiceAutoSend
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
      !props.voiceAutoSend &&
        Button(h, { onPress: props.handlers.onEnableVoiceAutoSend })
          .class(ui.extraLangChip)
          .attr('aria-label', 'Re-enable voice auto-send')
          .children('Draft voice ×'),
    )
}

const langTriggerClass =
  'flex items-center justify-between gap-2 w-full min-w-0 min-h-[36px] px-3 border-0 rounded-full bg-transparent text-ink text-[14px] font-semibold cursor-pointer transition-[background-color,transform] duration-120 ease-standard hover:bg-surface-hover active:scale-[0.98]'

const renderLanguageTrigger = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly code: LanguageCode
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly ariaLabel: string
    readonly onPress: Msg
  },
) =>
  Button(h, { onPress: props.onPress })
    .class(langTriggerClass)
    .attr('aria-label', props.ariaLabel)
    .attr('title', voiceReadyTitle(props.code, props.cachedVoices))
    .children(
      h.span
        .class('flex items-center gap-2 min-w-0')
        .children(
          h.span.class(props.cachedVoices.includes(props.code) ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
          h.span.class('truncate').children(LANGUAGE_LABELS[props.code]),
        ),
      h.span.class('text-ink-muted inline-flex shrink-0').children(chevronDownIcon(h)),
    )

const renderBottomLanguageBar = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly swapFlipped: boolean
    readonly handlers: Pick<ComposerHandlers<Msg>, 'onOpenNativePicker' | 'onOpenTargetPicker' | 'onSwap'>
  },
) =>
  h.div
    .class(
      'glass-pill grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 w-full p-[3px] rounded-full shadow-control',
    )
    .children(
      renderLanguageTrigger(h, {
        code: props.nativeLanguage,
        cachedVoices: props.cachedVoices,
        ariaLabel: `Your language: ${LANGUAGE_LABELS[props.nativeLanguage]}`,
        onPress: props.handlers.onOpenNativePicker,
      }),
      Button(h, { onPress: props.handlers.onSwap })
        .class(ui.touchControl, 'inline-flex items-center justify-center size-8 bg-surface shadow-control')
        .attr('aria-label', 'Swap languages')
        .attr('title', 'Swap languages (S)')
        .children(swapIcon(h, props.swapFlipped)),
      renderLanguageTrigger(h, {
        code: props.targetLanguage,
        cachedVoices: props.cachedVoices,
        ariaLabel: `Destination language: ${LANGUAGE_LABELS[props.targetLanguage]}`,
        onPress: props.handlers.onOpenTargetPicker,
      }),
    )

const renderPendingThumbs = <Msg>(
  h: Html.H<Msg>,
  images: ReadonlyArray<ImageAttachment>,
  onRemoveImage: (id: string) => Msg,
) =>
  images.length > 0 &&
  h.div
    .key('pending-thumbs')
    .class(ui.thumbGrid)
    .children(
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

const renderVoiceGestureHint = <Msg>(
  h: Html.H<Msg>,
  voicePhase: VoicePhase,
  voiceHandsFree: boolean,
  voiceAutoSend: boolean,
  voiceReleaseMode: VoiceReleaseMode,
) => {
  if (voicePhase !== 'recording' || voiceHandsFree) return false
  const leftMode = voiceAutoSend ? 'edit' : 'send'
  const leftActive = voiceReleaseMode === leftMode
  const cancelActive = voiceReleaseMode === 'cancel'
  const pillBase =
    'inline-flex items-center gap-1 min-h-[26px] px-2.5 rounded-full text-[12px] transition-[background-color,color] duration-120 ease-standard'
  return h.div
    .key('voice-gesture')
    .class('flex flex-wrap items-center justify-between gap-1.5 px-1')
    .attr('aria-live', 'polite')
    .children(
      h.span
        .class(pillBase, leftActive ? 'bg-cobalt-bg text-cobalt font-semibold' : 'bg-surface-muted text-ink-muted')
        .children(voiceAutoSend ? '← Slide left: Put in box' : '← Slide left: Auto-send'),
      h.span
        .class(pillBase, cancelActive ? 'bg-danger-bg text-danger font-semibold' : 'bg-surface-muted text-ink-muted')
        .children('↑ Slide up: Cancel'),
    )
}

const recordingLabelFor = (mode: VoiceReleaseMode, handsFree: boolean): string => {
  if (handsFree) return mode === 'edit' ? 'Tap to put in box' : 'Tap to translate'
  if (mode === 'cancel') return 'Release to cancel'
  if (mode === 'edit') return 'Release to put in box'
  return 'Release to translate'
}

const renderHoldVoiceControl = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly voicePhase: VoicePhase
    readonly voiceHandsFree: boolean
    readonly voiceReleaseMode: VoiceReleaseMode
    readonly handlers: Pick<
      ComposerHandlers<Msg>,
      'onPressHoldVoice' | 'onReleaseHoldVoice' | 'onFinishVoiceAsEdit' | 'onCancelHoldVoice'
    >
  },
) => {
  const { nativeLanguage, voicePhase, voiceHandsFree, voiceReleaseMode, handlers } = props
  const langName = LANGUAGE_LABELS[nativeLanguage]
  const recordingText = recordingLabelFor(voiceReleaseMode, voiceHandsFree)
  const ariaLabel =
    voicePhase === 'recording' ? recordingText : voicePhase === 'transcribing' ? 'Transcribing…' : 'Hold to talk'
  const visibleLabel =
    voicePhase === 'recording' ? recordingText : voicePhase === 'transcribing' ? 'Transcribing…' : `Speak ${langName}`
  const recordingTone =
    voiceReleaseMode === 'cancel'
      ? 'bg-danger-bg text-danger font-bold scale-[0.98]'
      : 'bg-cobalt-bg text-cobalt font-bold scale-[0.98]'
  const buttonClass =
    voicePhase === 'recording'
      ? `flex-1 min-w-0 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 border-0 rounded-inner text-[14px] cursor-pointer select-none touch-none whitespace-nowrap overflow-clip transition-[background-color,color,transform] duration-140 ease-standard ${recordingTone}`
      : 'flex-1 min-w-0 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 border-0 rounded-inner bg-surface-muted text-ink text-[14px] font-semibold cursor-pointer select-none touch-none whitespace-nowrap overflow-clip transition-[background-color,color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover'

  return h.div.class('flex-1 min-w-0 flex items-center gap-1.5').children(
    h.button
      .key('hold-voice-btn')
      .class(buttonClass)
      .attr('type', 'button')
      .attr('aria-label', ariaLabel)
      .attr('aria-pressed', voicePhase === 'recording' ? 'true' : 'false')
      .attr('disabled', voicePhase === 'transcribing' ? '' : undefined)
      .on('pointerdown', ({ x, y, pointerType }) => handlers.onPressHoldVoice(x, y, pointerType))
      .on('mouseup', ({ x, y }) => handlers.onReleaseHoldVoice(x, y))
      .on('keydown', ({ key, repeat }) =>
        !repeat && (key === ' ' || key === 'Enter') ? handlers.onPressHoldVoice(0, 0, 'keyboard') : undefined,
      )
      .on('keyup', ({ key }) => (key === ' ' || key === 'Enter' ? handlers.onReleaseHoldVoice() : undefined))
      .children(
        voicePhase === 'recording' ? voiceWaveGlyph(h) : micIcon(h),
        h.span.class('truncate').children(visibleLabel),
        voicePhase === 'idle' &&
          h.kbd
            .class('hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-surface text-[11px] text-ink-muted')
            .children('M'),
      ),
    voicePhase === 'recording' &&
      voiceHandsFree &&
      Button(h, { onPress: handlers.onFinishVoiceAsEdit })
        .class(ui.touchControl, ui.ghostButton)
        .attr('aria-label', 'Put transcript in message box')
        .children('Box'),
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
    readonly voiceHandsFree: boolean
    readonly voiceReleaseMode: VoiceReleaseMode
    readonly handlers: ComposerHandlers<Msg>
  },
) =>
  h.div
    .key('composer-actions')
    .class('flex items-center gap-2 min-w-0')
    .children(
      h.label
        .class(
          'inline-flex items-center justify-center size-[44px] rounded-inner bg-surface-muted text-ink cursor-pointer shrink-0 transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover',
        )
        .attr('title', 'Attach photo or text file')
        .children(
          paperclipIcon(h),
          h.input
            .class('sr-only')
            .attr('type', 'file')
            .attr('accept', 'image/*,.txt,.md,.csv,.json,.srt,.vtt')
            .attr('multiple', '')
            .attr('aria-label', 'Attach photo or file')
            .on('change', ({ files }) =>
              files !== undefined && files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined,
            ),
        ),
      props.voiceSupported ? renderHoldVoiceControl(h, props) : h.span.class('flex-1'),
      Button(h, {
        props: { disabled: !props.isStreaming && !props.canSend, focusableWhenDisabled: true },
        onPress: props.isStreaming ? props.handlers.onStop : props.handlers.onSubmit,
      })
        .class(sendBtnClass)
        .attr('aria-label', props.isStreaming ? 'Stop' : 'Translate')
        .children(morphIcons(h, { active: props.isStreaming, inactiveIcon: sendIcon(h), activeIcon: stopIcon(h) })),
    )

const glowStateFor = (
  voicePhase: VoicePhase,
  voiceReleaseMode: VoiceReleaseMode,
  isStreaming: boolean,
): 'idle' | 'active' | 'edit' | 'cancel' | 'stream' => {
  if (voicePhase === 'recording') {
    if (voiceReleaseMode === 'cancel') return 'cancel'
    if (voiceReleaseMode === 'edit') return 'edit'
    return 'active'
  }
  if (voicePhase === 'transcribing') return 'active'
  return isStreaming ? 'stream' : 'idle'
}

export interface ComposerProps<Msg> {
  readonly nativeLanguage: LanguageCode
  readonly targetLanguage: LanguageCode
  readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
  readonly cachedVoices: ReadonlyArray<LanguageCode>
  readonly mode: ChatMode
  readonly autoSpeak: boolean
  readonly voiceAutoSend: boolean
  readonly voiceHandsFree: boolean
  readonly voiceReleaseMode: VoiceReleaseMode
  readonly swapFlipped: boolean
  readonly draft: string
  readonly pendingImages: ReadonlyArray<ImageAttachment>
  readonly isStreaming: boolean
  readonly voiceSupported: boolean
  readonly voicePhase: VoicePhase
  readonly liveTranscript: string
  readonly handlers: ComposerHandlers<Msg>
}

export const renderComposer = <Msg>(h: Html.H<Msg>, props: ComposerProps<Msg>) => {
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
      : 'Type, paste, or drop a photo or file…'
  const glow = glowStateFor(props.voicePhase, props.voiceReleaseMode, props.isStreaming)

  return h.footer.class('w-full pt-1 pb-3.5 px-3.5 bg-canvas grid gap-2').children(
    h.div
      .class('w-full max-w-[680px] mx-auto grid gap-1.5 min-w-0')
      .children(renderActiveChips(h, props), renderBottomLanguageBar(h, props)),
    h.div
      .class('composer-shell w-full max-w-[680px] mx-auto min-w-0')
      .attr('data-glow', glow)
      .children(
        h.div.class('composer-glow').attr('aria-hidden', 'true'),
        h.form
          .class('glass-composer w-full p-2.5 rounded-composer shadow-composer grid gap-2 min-w-0')
          .dropTarget({ accepts: ['Files'] })
          .on('drop', ({ files }) => (files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined))
          .on('submit', props.handlers.onSubmit)
          .children(
            renderVoiceGestureHint(
              h,
              props.voicePhase,
              props.voiceHandsFree,
              props.voiceAutoSend,
              props.voiceReleaseMode,
            ),
            renderPendingThumbs(h, props.pendingImages, props.handlers.onRemoveImage),
            h.textarea
              .key('composer-textarea')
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
            renderComposerActions(h, { ...props, canSend }),
          ),
      ),
  )
}
