import { Component, Mount } from '@effect/ui'
import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, LANGUAGE_LABELS, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { ChatMode, ImageAttachment, LanguageCode } from '@simple-ai-translate/protocol'
import { Effect } from 'effect'
import type { VoicePhase, VoiceReleaseMode } from './AppModel.ts'
import {
  closeIcon,
  keyboardIcon,
  micIcon,
  morphIcons,
  paperclipIcon,
  plusIcon,
  sendIcon,
  stopIcon,
  voiceWaveGlyph,
} from './Icons.ts'
import { micDotClass, ui } from './ui.ts'

export interface ComposerHandlers<Msg> {
  readonly onOpenMicsSheet: Msg
  readonly onToggleKeyboard: (open: boolean) => Msg
  readonly onPickFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveImage: (id: string) => Msg
  readonly onDraftChange: (value: string) => Msg
  readonly onSubmit: Msg
  readonly onStop: Msg
  readonly onResetMode: Msg
  readonly onDisableAutoSpeak: Msg
  readonly onEnableVoiceAutoSend: Msg
  readonly onPressHoldVoice: (language: LanguageCode, x: number, y: number, pointerType: string) => Msg
  readonly onReleaseHoldVoice: (x?: number, y?: number) => Msg
  readonly onFinishVoiceAsEdit: Msg
  readonly onFinishVoiceAsDraft: Msg
  readonly onCancelHoldVoice: Msg
}

export const FocusTextarea = Mount.make('FocusKeyboardTextarea', { args: {} }, (node) =>
  Effect.sync(() => {
    if (node instanceof HTMLTextAreaElement) {
      queueMicrotask(() => node.focus())
    }
    return Component.noop
  }),
)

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
    readonly mode: ChatMode
    readonly autoSpeak: boolean
    readonly voiceAutoSend: boolean
    readonly handlers: Pick<ComposerHandlers<Msg>, 'onResetMode' | 'onDisableAutoSpeak' | 'onEnableVoiceAutoSend'>
  },
) => {
  const hasAny = props.mode === 'deep' || props.autoSpeak || !props.voiceAutoSend
  if (!hasAny) return false
  return h.div
    .key('active-chips')
    .class('w-full max-w-[680px] mx-auto flex flex-wrap items-center gap-1.5 px-0.5 min-w-0')
    .children(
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

const renderGestureHud = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly voicePhase: VoicePhase
    readonly activeVoiceLanguage: LanguageCode | null
    readonly nativeLanguage: LanguageCode
    readonly liveTranscript: string
    readonly voiceHandsFree: boolean
    readonly voiceReleaseMode: VoiceReleaseMode
    readonly handlers: Pick<ComposerHandlers<Msg>, 'onFinishVoiceAsDraft' | 'onFinishVoiceAsEdit' | 'onCancelHoldVoice'>
  },
) => {
  if (props.voicePhase !== 'recording') return false
  const lang = props.activeVoiceLanguage ?? props.nativeLanguage
  const live = props.liveTranscript.trim()
  const hudText =
    props.voiceReleaseMode === 'cancel'
      ? 'Release to cancel'
      : live.length > 0
        ? live
        : `Listening in ${LANGUAGE_LABELS[lang]}…`
  const pillBase =
    'inline-flex items-center min-h-[26px] px-2.5 rounded-full text-[12px] font-medium transition-[background-color,color] duration-120 ease-standard'

  return h.div
    .key('voice-gesture-hud')
    .class(
      'glass-composer w-full max-w-[680px] mx-auto rounded-[18px] py-2.5 px-3.5 shadow-composer grid gap-2 min-w-0',
    )
    .attr('aria-live', 'polite')
    .children(
      h.p.class('text-[15px] font-medium text-ink leading-[1.35] wrap-anywhere').children(hudText),
      props.voiceHandsFree
        ? h.div
            .class('flex flex-wrap items-center gap-1.5')
            .children(
              Button(h, { onPress: props.handlers.onFinishVoiceAsDraft })
                .class(
                  ui.touchControl,
                  'inline-flex items-center min-h-[30px] px-3 text-[12.5px] font-semibold bg-cobalt-bg text-cobalt',
                )
                .attr('aria-label', 'Draft phrasing from voice')
                .children('Draft'),
              Button(h, { onPress: props.handlers.onFinishVoiceAsEdit })
                .class(
                  ui.touchControl,
                  'inline-flex items-center min-h-[30px] px-3 text-[12.5px] font-semibold bg-surface-muted',
                )
                .attr('aria-label', 'Put transcript in message box')
                .children('Box'),
              Button(h, { onPress: props.handlers.onCancelHoldVoice })
                .class(
                  ui.touchControl,
                  'inline-flex items-center min-h-[30px] px-3 text-[12.5px] font-semibold bg-surface-muted',
                )
                .attr('aria-label', 'Cancel recording')
                .children('Cancel'),
            )
        : h.div
            .class('flex flex-wrap items-center justify-between gap-2')
            .children(
              h.span
                .class(
                  pillBase,
                  props.voiceReleaseMode === 'draft'
                    ? 'bg-cobalt-bg text-cobalt font-semibold'
                    : 'bg-surface-muted text-ink-muted',
                )
                .children('↑ Slide up · Draft'),
              h.span
                .class(
                  pillBase,
                  props.voiceReleaseMode === 'cancel'
                    ? 'bg-danger-bg text-danger font-semibold'
                    : 'bg-surface-muted text-ink-muted',
                )
                .children('← Slide left · Cancel'),
            ),
    )
}

const sendBtnClass =
  'inline-flex items-center justify-center size-[38px] border-0 rounded-[12px] bg-accent text-on-accent cursor-pointer shrink-0 transition-[background-color,opacity,transform] duration-120 ease-standard active:scale-[0.95] disabled:opacity-35 disabled:cursor-not-allowed hover:not-disabled:bg-accent-hover'

const kbIconBtnClass =
  'inline-flex items-center justify-center size-[36px] border-0 rounded-[12px] bg-surface-muted text-ink cursor-pointer shrink-0 transition-[background-color,transform] duration-120 ease-standard active:scale-[0.95] hover:bg-surface-hover'

const renderKeyboardBox = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly keyboardOpen: boolean
    readonly draft: string
    readonly pendingImages: ReadonlyArray<ImageAttachment>
    readonly canSend: boolean
    readonly isStreaming: boolean
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  if (!props.keyboardOpen && !props.isStreaming && props.pendingImages.length === 0) return false
  return h.form
    .key('keyboard-composer')
    .class('glass-composer w-full max-w-[680px] mx-auto p-2.5 rounded-composer shadow-composer grid gap-2 min-w-0')
    .dropTarget({ accepts: ['Files'] })
    .on('drop', ({ files }) => (files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined))
    .on('submit', props.handlers.onSubmit)
    .children(
      renderPendingThumbs(h, props.pendingImages, props.handlers.onRemoveImage),
      h.textarea
        .key('composer-textarea')
        .onMount(FocusTextarea({}))
        .class(
          'w-full min-w-0 field-sizing-content min-h-[38px] max-h-[130px] p-1.5 border-0 rounded-chip bg-transparent resize-none text-[16px] leading-[1.4]',
        )
        .attr('aria-label', 'Message to translate')
        .attr('rows', '1')
        .attr('placeholder', 'Phrase or situation…')
        .value(props.draft)
        .on('input', ({ value }) => props.handlers.onDraftChange(value))
        .on(
          'keydown',
          ({ key, shift, composing }) => {
            if (key === 'Escape') return props.handlers.onToggleKeyboard(false)
            return key === 'Enter' && !shift && !composing ? props.handlers.onSubmit : undefined
          },
          { preventDefault: true },
        ),
      h.div.class('flex items-center justify-between gap-2').children(
        h.div.class('flex items-center gap-1.5').children(
          h.label
            .class(kbIconBtnClass)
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
          Button(h, { onPress: props.handlers.onToggleKeyboard(false) })
            .class(kbIconBtnClass)
            .attr('aria-label', 'Hide keyboard')
            .attr('title', 'Hide keyboard')
            .children(closeIcon(h)),
        ),
        Button(h, {
          props: { disabled: !props.isStreaming && !props.canSend, focusableWhenDisabled: true },
          onPress: props.isStreaming ? props.handlers.onStop : props.handlers.onSubmit,
        })
          .class(sendBtnClass)
          .attr('aria-label', props.isStreaming ? 'Stop' : 'Translate')
          .children(morphIcons(h, { active: props.isStreaming, inactiveIcon: sendIcon(h), activeIcon: stopIcon(h) })),
      ),
    )
}

const micLabelFor = (
  code: LanguageCode,
  isRecording: boolean,
  isTranscribing: boolean,
  compact: boolean,
  releaseMode: VoiceReleaseMode,
  handsFree: boolean,
): string => {
  if (isTranscribing) return compact ? '…' : 'Transcribing…'
  if (isRecording) {
    if (compact) return ''
    if (handsFree) return 'Tap to translate'
    if (releaseMode === 'cancel') return 'Cancel'
    if (releaseMode === 'draft') return 'Draft'
    return 'Listening…'
  }
  return compact ? code.toUpperCase() : LANGUAGES[code].label
}

const micAriaLabelFor = (
  code: LanguageCode,
  isRecording: boolean,
  isTranscribing: boolean,
  handsFree: boolean,
): string => {
  if (isRecording) return handsFree ? 'Tap to translate' : `Listening in ${LANGUAGE_LABELS[code]}`
  if (isTranscribing) return 'Transcribing…'
  return `Hold to speak ${LANGUAGE_LABELS[code]}`
}

const micToneClassFor = (isRecording: boolean, releaseMode: VoiceReleaseMode): string => {
  if (!isRecording) return 'bg-surface-muted text-ink hover:bg-surface-hover active:scale-[0.96]'
  return releaseMode === 'cancel' ? 'bg-danger-bg text-danger scale-[0.97]' : 'bg-cobalt-bg text-cobalt scale-[0.97]'
}

const renderMicPad = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly code: LanguageCode
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly compact: boolean
    readonly voiceSupported: boolean
    readonly voicePhase: VoicePhase
    readonly activeVoiceLanguage: LanguageCode | null
    readonly voiceHandsFree: boolean
    readonly voiceReleaseMode: VoiceReleaseMode
    readonly handlers: ComposerHandlers<Msg>
  },
) => {
  const {
    code,
    activeLanguages,
    compact,
    voicePhase,
    activeVoiceLanguage,
    voiceHandsFree,
    voiceReleaseMode,
    handlers,
  } = props
  const isThisActive = activeVoiceLanguage === code || (activeVoiceLanguage === null && code === activeLanguages[0])
  const isRec = voicePhase === 'recording' && isThisActive
  const isTrans = voicePhase === 'transcribing' && isThisActive
  const label = micLabelFor(code, isRec, isTrans, compact, voiceReleaseMode, voiceHandsFree)
  const triggerVoice = (x: number, y: number, pointerType: string) =>
    props.voiceSupported ? handlers.onPressHoldVoice(code, x, y, pointerType) : handlers.onToggleKeyboard(true)

  return h.button
    .key(`mic-${code}`)
    .class(
      'flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 h-[48px] px-2.5 border-0 rounded-[16px] text-[14.5px] font-semibold cursor-pointer select-none touch-none whitespace-nowrap overflow-clip transition-[background-color,color,transform] duration-130 ease-standard',
      micToneClassFor(isRec, voiceReleaseMode),
    )
    .attr('type', 'button')
    .attr('aria-label', micAriaLabelFor(code, isRec, isTrans, voiceHandsFree))
    .attr('aria-pressed', isRec ? 'true' : 'false')
    .attr('title', voiceReadyTitle(code, props.cachedVoices))
    .attr('disabled', voicePhase === 'transcribing' ? '' : undefined)
    .on('pointerdown', ({ x, y, pointerType }) => triggerVoice(x, y, pointerType))
    .on('mouseup', ({ x, y }) => (props.voiceSupported ? handlers.onReleaseHoldVoice(x, y) : undefined))
    .on('keydown', ({ key, repeat }) =>
      !repeat && (key === ' ' || key === 'Enter') ? triggerVoice(0, 0, 'keyboard') : undefined,
    )
    .on('keyup', ({ key }) =>
      props.voiceSupported && (key === ' ' || key === 'Enter') ? handlers.onReleaseHoldVoice() : undefined,
    )
    .children(
      isRec ? voiceWaveGlyph(h) : h.span.class(micDotClass(code, activeLanguages)).attr('aria-hidden', 'true'),
      !isRec && micIcon(h),
      label.length > 0 && h.span.class('truncate').children(label),
    )
}

const glowStateFor = (
  voicePhase: VoicePhase,
  voiceReleaseMode: VoiceReleaseMode,
  isStreaming: boolean,
): 'idle' | 'active' | 'edit' | 'cancel' | 'stream' => {
  if (voicePhase === 'recording') {
    if (voiceReleaseMode === 'cancel') return 'cancel'
    if (voiceReleaseMode === 'draft' || voiceReleaseMode === 'edit') return 'edit'
    return 'active'
  }
  if (voicePhase === 'transcribing') return 'active'
  return isStreaming ? 'stream' : 'idle'
}

export interface ComposerProps<Msg> {
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly nativeLanguage: LanguageCode
  readonly cachedVoices: ReadonlyArray<LanguageCode>
  readonly mode: ChatMode
  readonly autoSpeak: boolean
  readonly voiceAutoSend: boolean
  readonly voiceHandsFree: boolean
  readonly voiceReleaseMode: VoiceReleaseMode
  readonly activeVoiceLanguage: LanguageCode | null
  readonly keyboardOpen: boolean
  readonly draft: string
  readonly pendingImages: ReadonlyArray<ImageAttachment>
  readonly isStreaming: boolean
  readonly voiceSupported: boolean
  readonly voicePhase: VoicePhase
  readonly liveTranscript: string
  readonly handlers: ComposerHandlers<Msg>
}

const dockToolBtnClass =
  'inline-flex items-center justify-center w-[44px] h-[48px] border-0 rounded-[16px] cursor-pointer shrink-0 transition-[background-color,color,transform] duration-130 ease-standard active:scale-[0.94]'

export const renderComposer = <Msg>(h: Html.H<Msg>, props: ComposerProps<Msg>) => {
  const canSend = !props.isStreaming && (props.draft.trim().length > 0 || props.pendingImages.length > 0)
  const compact = props.activeLanguages.length >= 3
  const glow = glowStateFor(props.voicePhase, props.voiceReleaseMode, props.isStreaming)

  return h.footer
    .class('w-full min-w-0 pt-1 pb-[calc(12px+env(safe-area-inset-bottom))] px-3 bg-canvas grid gap-2')
    .dropTarget({ accepts: ['Files'] })
    .on('drop', ({ files }) => (files.length > 0 ? props.handlers.onPickFiles([...files]) : undefined))
    .children(
      renderActiveChips(h, props),
      renderGestureHud(h, props),
      renderKeyboardBox(h, { ...props, canSend }),
      h.div
        .key('mic-dock-shell')
        .class('composer-shell w-full max-w-[680px] mx-auto min-w-0')
        .attr('data-glow', glow)
        .children(
          h.div.class('composer-glow').attr('aria-hidden', 'true'),
          h.div
            .class('glass-composer w-full p-1.5 rounded-[22px] shadow-composer flex items-stretch gap-1.5 min-w-0')
            .children(
              ...props.activeLanguages.map((code) => renderMicPad(h, { ...props, code, compact })),
              Button(h, { onPress: props.handlers.onOpenMicsSheet })
                .class(dockToolBtnClass, 'bg-transparent text-ink-muted hover:bg-surface-muted hover:text-ink')
                .attr('aria-label', 'Add or edit languages')
                .attr('title', 'Languages (⌘K)')
                .children(plusIcon(h)),
              Button(h, { onPress: props.handlers.onToggleKeyboard(!props.keyboardOpen) })
                .class(
                  dockToolBtnClass,
                  props.keyboardOpen
                    ? 'bg-surface-muted text-ink'
                    : 'bg-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
                )
                .attr('aria-label', props.keyboardOpen ? 'Hide keyboard' : 'Type message')
                .attr('aria-pressed', props.keyboardOpen ? 'true' : 'false')
                .attr('title', 'Type message (K)')
                .children(keyboardIcon(h)),
            ),
        ),
    )
}
