import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, parseMultiTranslations } from '@simple-ai-translate/protocol'
import type { ImageAttachment, LanguageCode, TranslationParts, TranslationSource } from '@simple-ai-translate/protocol'
import type { ShowCardTarget } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import {
  checkIcon,
  chevronRightIcon,
  copyIcon,
  downloadIcon,
  expandIcon,
  slidersIcon,
  speakerIcon,
  stopIcon,
} from './Icons.ts'
import type { TtsEngineKind } from './tts/TtsService.ts'
import { ui } from './ui.ts'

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
  readonly onOpenModels: Msg
  readonly onOpenOptions: Msg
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

const ttsEngineLabel = (engine: TtsEngineKind): string => {
  if (engine === 'kokoro-webgpu') return 'Kokoro WebGPU'
  if (engine === 'kokoro-wasm') return 'Kokoro WASM'
  if (engine === 'piper-wasm') return 'Piper Local'
  return 'OS Speech'
}

const renderAiBadge = <Msg>(h: Html.H<Msg>, status: LocalAiStatus, onEnable: Msg) => {
  if (status === 'ready') return h.span.class(ui.statusPillLive).children('On-device AI')
  if (status === 'downloadable') {
    return Button(h, { onPress: onEnable })
      .class(ui.statusPillButton)
      .attr('aria-label', 'Enable local AI')
      .children('Local AI')
  }
  if (status === 'downloading') return h.span.class(ui.statusPillLive).children('Downloading…')
  return false
}

export const renderHeader = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly loadedCount: number
    readonly hasActiveOptions: boolean
    readonly localStatus: LocalAiStatus
    readonly lastEngine: TtsEngineKind | null
    readonly hasMessages: boolean
    readonly handlers: HeaderHandlers<Msg>
  },
) =>
  h.header.class('pt-3 pb-1.5 px-3.5 bg-canvas').children(
    h.div.class('w-full max-w-[680px] mx-auto flex items-center justify-between gap-2 min-w-0').children(
      Button(h, { onPress: props.handlers.onOpenModels })
        .class(ui.touchControl, ui.modelsTrigger)
        .attr('aria-label', 'Offline models')
        .children(
          h.span.class(props.loadedCount > 0 ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
          downloadIcon(h),
          props.loadedCount > 0 ? `Offline (${String(props.loadedCount)})` : 'Offline',
        ),
      h.div.class('flex flex-nowrap items-center gap-1.5 shrink-0').children(
        renderAiBadge(h, props.localStatus, props.handlers.onEnableLocalAi),
        props.lastEngine !== null && h.span.class(ui.statusPillMuted).children(ttsEngineLabel(props.lastEngine)),
        Button(h, { onPress: props.handlers.onOpenOptions })
          .class(ui.touchControl, 'inline-flex items-center justify-center size-[34px] bg-surface shadow-control')
          .attr('aria-label', 'Options')
          .children(
            slidersIcon(h),
            props.hasActiveOptions &&
              h.span
                .class('absolute top-[5px] right-[5px] size-1.5 rounded-full bg-cobalt')
                .attr('aria-hidden', 'true'),
          ),
        props.hasMessages &&
          Button(h, { onPress: props.handlers.onClear }).class(ui.touchControl, ui.ghostButton).children('Clear'),
      ),
    ),
  )

const renderEmptyState = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly onPickStarter: (prompt: string) => Msg
  },
) => {
  const targets = [props.targetLanguage, ...props.extraTargetLanguages].map((code) => LANGUAGE_LABELS[code]).join(', ')
  return h.section.class('mt-auto pt-4 pb-2 grid gap-4 justify-items-start w-full min-w-0').children(
    h.h1
      .class('text-[clamp(26px,22px+1.2vw,34px)] font-bold tracking-[-0.03em] leading-[1.12]')
      .children(`${LANGUAGE_LABELS[props.nativeLanguage]} to ${targets}`),
    h.p
      .class('text-ink-muted max-w-[42ch] text-[16px] leading-[1.45]')
      .children('Hold the mic to speak, type a phrase, or snap a menu or sign.'),
    h.div.class('grid w-full bg-surface rounded-card shadow-card overflow-clip').children(
      ...STARTER_PROMPTS.map((prompt) =>
        Button(h, { onPress: props.onPickStarter(prompt) })
          .class(
            'w-full min-w-0 min-h-[50px] px-4 py-[13px] flex items-center justify-between gap-3 text-[14px] font-medium leading-[1.35] bg-transparent border-0 border-b border-border last:border-b-0 cursor-pointer text-start transition-[background-color,transform] duration-120 ease-standard active:bg-surface-muted active:scale-[0.99] hover:bg-surface-muted',
          )
          .key(prompt)
          .children(prompt, h.span.class('text-ink-muted shrink-0').children(chevronRightIcon(h))),
      ),
    ),
  )
}

const sourceBadgeText = (message: ThreadMessageView): string => {
  if (message.status === 'streaming') return 'Translating…'
  return message.source === 'local' ? 'On-device' : 'Cloud'
}

const renderUserTurn = <Msg>(h: Html.H<Msg>, message: ThreadMessageView) =>
  h.div
    .class('grid gap-1.5 px-1 min-w-0')
    .key(message.id)
    .children(
      h.span.class(ui.sourceMeta).children(LANGUAGE_LABELS[message.speakLanguage]),
      message.images.length > 0 &&
        h.div
          .class(ui.thumbGrid)
          .children(
            ...message.images.map((image) =>
              h.div
                .class(ui.thumbWrap)
                .key(image.id)
                .children(h.img.class(ui.thumbImage).attr('src', image.dataUrl).attr('alt', image.name)),
            ),
          ),
      message.text.length > 0 &&
        h.p.class('text-[16px] text-ink whitespace-pre-wrap wrap-anywhere').children(message.text),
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

  return h.div
    .class('w-full min-w-0 p-[18px] bg-surface rounded-card shadow-card grid gap-3')
    .key(sectionKey)
    .children(
      h.div
        .class('flex flex-wrap items-center justify-between gap-2')
        .children(
          h.span.class(ui.sourceMeta).children(LANGUAGE_LABELS[speakLanguage]),
          props.showOrigin &&
            h.span.class('text-[13px] text-ink-muted tabular-nums').children(sourceBadgeText(message)),
        ),
      message.status === 'error'
        ? h.p
            .class('py-2.5 px-3.5 rounded-inner bg-danger-bg text-danger text-[14px] font-medium')
            .children(message.text)
        : h.p
            .class(
              'text-[clamp(24px,21px+0.9vw,32px)] font-semibold tracking-[-0.025em] leading-[1.24] whitespace-pre-wrap wrap-anywhere',
            )
            .attr('aria-live', 'polite')
            .children(bodyText),
      pronunciation.length > 0 &&
        h.p.class(ui.pronunciationStrip).attr('aria-label', 'Pronunciation guide').children(pronunciation),
      section.note.length > 0 &&
        h.p
          .class('pt-2.5 border-t border-border text-[14px] text-ink-muted whitespace-pre-wrap leading-normal')
          .children(section.note),
      h.div.class('flex flex-wrap items-center justify-between gap-2 pt-0.5').children(
        h.div.class(ui.actionGroup).children(
          primary.length > 0 &&
            Button(h, {
              onPress: isSpeaking ? options.onStopSpeak : options.onSpeak(sectionKey, primary, speakLanguage),
            })
              .class(ui.speakAction)
              .attr('aria-label', isSpeaking ? 'Stop audio' : `Speak ${LANGUAGE_LABELS[speakLanguage]}`)
              .children(isSpeaking ? stopIcon(h) : speakerIcon(h), isSpeaking ? 'Stop' : 'Speak'),
          primary.length > 0 &&
            Button(h, {
              onPress: options.onShowCard({
                messageId: sectionKey,
                text: primary,
                pronunciation,
                language: speakLanguage,
              }),
            })
              .class(ui.secondaryAction)
              .attr('aria-label', `Show ${LANGUAGE_LABELS[speakLanguage]} big`)
              .children(expandIcon(h), 'Show'),
          primary.length > 0 &&
            Button(h, { onPress: options.onCopy(sectionKey, primary) })
              .class(ui.secondaryAction)
              .children(isCopied ? checkIcon(h) : copyIcon(h), isCopied ? 'Copied' : 'Copy'),
        ),
      ),
    )
}

const renderMessage = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  isLatest: boolean,
  options: MessageHandlers<Msg>,
) => {
  if (message.role === 'user') return renderUserTurn(h, message)
  const sections = parseMultiTranslations(message.text, message.speakLanguage)
  return h.article
    .class('grid gap-3 min-w-0')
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
        h.div.class('flex flex-wrap gap-2').children(
          ...REFINE_ACTIONS.map((action) =>
            Button(h, { onPress: options.onRefine(action.prompt) })
              .class(
                'min-h-[36px] px-3 text-[13px] font-medium bg-surface text-ink-muted border-0 rounded-full shadow-control cursor-pointer transition-[background-color,color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-muted hover:text-ink',
              )
              .key(action.label)
              .children(action.label),
          ),
        ),
    )
}

export const renderThread = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly errorBanner: string | null
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
    readonly messages: ReadonlyArray<ThreadMessageView>
    readonly speakingMessageId: string | null
    readonly copiedKey: string | null
    readonly onPickStarter: (prompt: string) => Msg
    readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
    readonly onStopSpeak: Msg
    readonly onCopy: (key: string, text: string) => Msg
    readonly onShowCard: (target: ShowCardTarget) => Msg
    readonly onRefine: (instruction: string) => Msg
  },
) => {
  const lastMessageId = props.messages.at(-1)?.id
  return h.main.class('overflow-y-auto overflow-x-clip overscroll-y-contain pt-3 pb-7 px-3.5 scroll-fade').children(
    h.div.class('w-full min-h-full max-w-[680px] mx-auto flex flex-col gap-6 min-w-0').children(
      props.errorBanner !== null &&
        h.div
          .class('py-2.5 px-3.5 rounded-inner bg-danger-bg text-danger text-[14px] font-medium')
          .attr('role', 'alert')
          .children(props.errorBanner),
      ...(props.messages.length === 0
        ? [
            renderEmptyState(h, {
              nativeLanguage: props.nativeLanguage,
              targetLanguage: props.targetLanguage,
              extraTargetLanguages: props.extraTargetLanguages,
              onPickStarter: props.onPickStarter,
            }),
          ]
        : props.messages.map((message) =>
            renderMessage(h, message, message.id === lastMessageId, {
              speakingMessageId: props.speakingMessageId,
              copiedKey: props.copiedKey,
              onSpeak: props.onSpeak,
              onStopSpeak: props.onStopSpeak,
              onCopy: props.onCopy,
              onShowCard: props.onShowCard,
              onRefine: props.onRefine,
            }),
          )),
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
  h.div
    .class(ui.sheetOverlay)
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Enlarged translation card')
    .children(
      h.div.class('w-full max-w-[680px] p-7 rounded-composer bg-surface shadow-composer grid gap-6').children(
        h.span.class(ui.sourceMeta).children(LANGUAGE_LABELS[target.language]),
        h.p
          .class('text-[clamp(34px,7vw,56px)] font-bold tracking-[-0.03em] leading-[1.12] wrap-anywhere')
          .children(target.text),
        target.pronunciation.length > 0 && h.p.class(ui.pronunciationStrip).children(target.pronunciation),
        h.div.class(ui.actionGroup).children(
          Button(h, {
            onPress: options.isSpeaking
              ? options.onStopSpeak
              : options.onSpeak(target.messageId, target.text, target.language),
          })
            .class(ui.speakAction)
            .children(options.isSpeaking ? stopIcon(h) : speakerIcon(h), options.isSpeaking ? 'Stop audio' : 'Speak'),
          Button(h, { onPress: options.onClose }).class(ui.touchControl, ui.ghostButton).children('Close'),
        ),
      ),
    )
