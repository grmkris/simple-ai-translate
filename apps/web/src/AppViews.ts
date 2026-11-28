import { Component, Mount } from '@effect/ui'
import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, parseMultiTranslations } from '@simple-ai-translate/protocol'
import type {
  ChatIntent,
  ImageAttachment,
  LanguageCode,
  TranslationParts,
  TranslationSource,
} from '@simple-ai-translate/protocol'
import { Effect, Schema, Stream } from 'effect'
import type { ShowCardTarget } from './AppModel.ts'
import {
  checkIcon,
  chevronRightIcon,
  copyIcon,
  downloadIcon,
  expandIcon,
  morphIcons,
  slidersIcon,
  speakerIcon,
  stopIcon,
  trashIcon,
} from './Icons.ts'
import { renderOnboardingCard, type OnboardingCardProps } from './OnboardingView.ts'
import { micDotClass, renderDrawerSheet, ui } from './ui.ts'

export const StickToBottom = Mount.make(
  'StickToBottom',
  { args: { messageCount: Schema.Int, tailLength: Schema.Int } },
  (node, initial, changes) =>
    Effect.gen(function* () {
      if (!(node instanceof HTMLElement)) return Component.noop
      let pinned = true
      let prevCount = initial.messageCount
      const onScroll = () => {
        const gap = node.scrollHeight - node.scrollTop - node.clientHeight
        pinned = gap < 80
      }
      const scrollToEnd = (smooth: boolean) => {
        requestAnimationFrame(() => {
          node.scrollTo({ top: node.scrollHeight, behavior: smooth ? 'smooth' : 'instant' })
        })
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          node.addEventListener('scroll', onScroll, { passive: true })
          if (initial.messageCount > 0) scrollToEnd(false)
        }),
        () => Effect.sync(() => node.removeEventListener('scroll', onScroll)),
      )
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          const addedTurn = next.messageCount > prevCount
          prevCount = next.messageCount
          if (addedTurn) {
            pinned = true
            scrollToEnd(true)
          } else if (pinned && next.tailLength > 0) {
            scrollToEnd(false)
          }
        }),
      )
      return Component.noop
    }),
)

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
  readonly intent?: ChatIntent
  readonly incoming?: boolean
  readonly sourcePrompt?: string
}

export interface HeaderHandlers<Msg> {
  readonly onOpenSettings: Msg
  readonly onClear: Msg
}

export interface MessageHandlers<Msg> {
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly targetLanguage: LanguageCode
  readonly speakingMessageId: string | null
  readonly copiedKey: string | null
  readonly canDownloadOfflineLlm: boolean
  readonly downloadingOfflineLlm: boolean
  readonly downloadPercent: number | null
  readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
  readonly onStopSpeak: Msg
  readonly onCopy: (key: string, text: string) => Msg
  readonly onShowCard: (target: ShowCardTarget) => Msg
  readonly onRefine: (instruction: string) => Msg
  readonly onLiteralTranslate: (text: string, fromLanguage: LanguageCode) => Msg
  readonly onDownloadOfflineLlm: Msg
}

const STARTER_PROMPTS = [
  'Two espressos and still water, please.',
  "I'm at hotel reception, our AC is broken — ask politely for another room or a fan.",
  'Does this dish contain nuts or dairy?',
  'Which platform does the next train leave from?',
] as const

const REFINE_ACTIONS = [
  { label: 'More polite', prompt: 'Rewrite the previous phrase in a more polite register.' },
  { label: 'Shorter', prompt: 'Make the previous phrase shorter and easier to say aloud.' },
  { label: 'Firmer', prompt: 'Make the previous phrase slightly firmer while staying polite.' },
] as const

export const renderHeader = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly loadedCount: number
    readonly hasActiveOptions: boolean
    readonly hasMessages: boolean
    readonly handlers: HeaderHandlers<Msg>
  },
) => {
  const badgeClass = props.hasActiveOptions
    ? 'absolute top-1.5 end-1.5 size-1.5 rounded-full bg-cobalt'
    : props.loadedCount > 0
      ? 'absolute top-1.5 end-1.5 size-1.5 rounded-full bg-live'
      : null

  return h.header.class('w-full min-w-0 pt-3 pb-1.5 px-3.5 bg-canvas').children(
    h.div.class('w-full max-w-[680px] mx-auto flex items-center justify-end gap-2 min-w-0').children(
      props.hasMessages &&
        Button(h, { onPress: props.handlers.onClear })
          .class(ui.touchControl, ui.modelsTrigger, 'text-ink-muted hover:text-ink')
          .attr('aria-label', 'Clear conversation')
          .attr('title', 'Clear conversation')
          .children(trashIcon(h)),
      Button(h, { onPress: props.handlers.onOpenSettings })
        .class(ui.touchControl, ui.modelsTrigger)
        .attr('aria-label', 'Settings and offline models')
        .attr('title', 'Settings (⌘,)')
        .children(slidersIcon(h), badgeClass !== null && h.span.class(badgeClass).attr('aria-hidden', 'true')),
    ),
  )
}

const renderEmptyState = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly onPickStarter: (prompt: string) => Msg
  },
) =>
  h.section.class('mt-auto pt-4 pb-2 grid gap-3 justify-items-start w-full min-w-0').children(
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

const renderUserTurn = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  activeLanguages: ReadonlyArray<LanguageCode>,
) => {
  const showDot = activeLanguages.length > 2 || message.incoming === true
  return h.div
    .class('grid gap-1.5 px-1 min-w-0')
    .key(message.id)
    .children(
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
        h.p
          .class('flex items-baseline gap-2 text-[15.5px] text-ink-muted whitespace-pre-wrap wrap-anywhere')
          .children(
            showDot && h.span.class(micDotClass(message.speakLanguage, activeLanguages)).attr('aria-hidden', 'true'),
            h.span.children(message.text),
          ),
    )
}

const renderSectionActions = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly sectionKey: string
    readonly primary: string
    readonly pronunciation: string
    readonly speakLanguage: LanguageCode
    readonly options: MessageHandlers<Msg>
  },
) => {
  const { sectionKey, primary, pronunciation, speakLanguage, options } = props
  if (primary.length === 0) return false
  const isSpeaking = options.speakingMessageId === sectionKey
  const isCopied = options.copiedKey === sectionKey
  return h.div.class('flex flex-wrap items-center justify-between gap-2 pt-0.5').children(
    h.div.class(ui.actionGroup).children(
      Button(h, {
        onPress: isSpeaking ? options.onStopSpeak : options.onSpeak(sectionKey, primary, speakLanguage),
      })
        .class(ui.speakAction)
        .attr('aria-label', isSpeaking ? 'Stop audio' : `Speak ${LANGUAGE_LABELS[speakLanguage]}`)
        .children(
          morphIcons(h, { active: isSpeaking, inactiveIcon: speakerIcon(h), activeIcon: stopIcon(h) }),
          isSpeaking ? 'Stop' : 'Speak',
        ),
      Button(h, {
        onPress: options.onShowCard({ messageId: sectionKey, text: primary, pronunciation, language: speakLanguage }),
      })
        .class(ui.secondaryAction)
        .attr('aria-label', `Show ${LANGUAGE_LABELS[speakLanguage]} big`)
        .children(expandIcon(h), 'Show'),
      Button(h, { onPress: options.onCopy(sectionKey, primary) })
        .class(ui.secondaryAction)
        .children(
          morphIcons(h, { active: isCopied, inactiveIcon: copyIcon(h), activeIcon: checkIcon(h) }),
          isCopied ? 'Copied' : 'Copy',
        ),
    ),
  )
}

const renderCardBody = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  bodyText: string,
  options: MessageHandlers<Msg>,
) => {
  if (message.status !== 'error') {
    return h.p
      .class(
        'text-[clamp(24px,21px+0.9vw,32px)] font-semibold tracking-[-0.025em] leading-[1.24] whitespace-pre-wrap wrap-anywhere',
      )
      .attr('aria-live', 'polite')
      .children(bodyText)
  }
  const dlLabel = options.downloadingOfflineLlm
    ? options.downloadPercent !== null
      ? `Downloading… ${String(options.downloadPercent)}%`
      : 'Downloading…'
    : 'Download fast translator (~106 MB)'
  return h.div.class('grid gap-2.5 justify-items-start').children(
    h.p
      .class('w-full py-2.5 px-3.5 rounded-inner bg-danger-bg text-danger text-[14px] font-medium')
      .children(message.text),
    options.canDownloadOfflineLlm &&
      Button(h, { props: { disabled: options.downloadingOfflineLlm }, onPress: options.onDownloadOfflineLlm })
        .class(ui.primaryPill)
        .children(downloadIcon(h), dlLabel),
  )
}

const renderTranslationSection = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly message: ThreadMessageView
    readonly section: TranslationParts
    readonly sectionKey: string
    readonly showLanguageLabel: boolean
    readonly showStreamingTag: boolean
    readonly showLiteralFlip: boolean
    readonly options: MessageHandlers<Msg>
  },
) => {
  const { message, section, sectionKey, options } = props
  const primary = section.primary
  const pronunciation = section.pronunciation
  const speakLanguage = section.speakLanguage
  const bodyText = primary.length > 0 ? primary : 'Translating…'
  const hasMeta = props.showLanguageLabel || props.showStreamingTag || props.showLiteralFlip
  const sourcePrompt = message.sourcePrompt ?? ''

  return h.div
    .class(
      'w-full min-w-0 p-[18px] bg-surface rounded-card shadow-card grid gap-3',
      message.incoming === true && 'border-s-[3px] border-s-live ps-[15px]',
    )
    .key(sectionKey)
    .children(
      hasMeta &&
        h.div.class('flex flex-wrap items-center justify-between gap-2').children(
          props.showLanguageLabel
            ? h.span
                .class('inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-muted')
                .children(
                  h.span.class(micDotClass(speakLanguage, options.activeLanguages)).attr('aria-hidden', 'true'),
                  LANGUAGE_LABELS[speakLanguage],
                )
            : h.span,
          props.showStreamingTag
            ? h.span.class('text-[13px] text-ink-muted tabular-nums').children('Translating…')
            : props.showLiteralFlip &&
                Button(h, {
                  onPress: options.onLiteralTranslate(sourcePrompt, options.activeLanguages[0] ?? 'en'),
                })
                  .class(
                    'px-2 py-1 rounded-full border-0 bg-transparent text-[12px] font-medium text-ink-muted cursor-pointer hover:bg-surface-muted hover:text-ink',
                  )
                  .children('Literal'),
        ),
      renderCardBody(h, message, bodyText, options),
      pronunciation.length > 0 &&
        h.p.class(ui.pronunciationStrip).attr('aria-label', 'Pronunciation guide').children(pronunciation),
      section.note.length > 0 &&
        h.p
          .class('pt-2.5 border-t border-border text-[14px] text-ink-muted whitespace-pre-wrap leading-normal')
          .children(section.note),
      message.status !== 'error' &&
        renderSectionActions(h, { sectionKey, primary, pronunciation, speakLanguage, options }),
    )
}

const renderMessage = <Msg>(
  h: Html.H<Msg>,
  message: ThreadMessageView,
  isLatest: boolean,
  options: MessageHandlers<Msg>,
) => {
  if (message.role === 'user') return renderUserTurn(h, message, options.activeLanguages)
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
          showLanguageLabel:
            sections.length > 1 || message.incoming === true || section.speakLanguage !== options.targetLanguage,
          showStreamingTag: index === 0 && message.status === 'streaming',
          showLiteralFlip:
            index === 0 &&
            message.status === 'done' &&
            message.intent === 'draft' &&
            (message.sourcePrompt?.length ?? 0) > 0,
          options,
        }),
      ),
      isLatest &&
        message.status === 'done' &&
        message.incoming !== true &&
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
  props: MessageHandlers<Msg> & {
    readonly errorBanner: string | null
    readonly messages: ReadonlyArray<ThreadMessageView>
    readonly onboarding: OnboardingCardProps<Msg> | null
    readonly onPickStarter: (prompt: string) => Msg
  },
) => {
  const lastMessage = props.messages.at(-1)
  const lastMessageId = lastMessage?.id
  const tailLength = lastMessage?.text.length ?? 0
  return h.main
    .onMount(StickToBottom({ messageCount: props.messages.length, tailLength }))
    .class('w-full min-w-0 min-h-0 overflow-y-auto overflow-x-clip overscroll-y-contain smooth-scroll pt-3 pb-7 px-3.5')
    .children(
      h.div
        .class('w-full min-h-full max-w-[680px] mx-auto flex flex-col gap-5 min-w-0')
        .children(
          props.errorBanner !== null &&
            h.div
              .class('py-2.5 px-3.5 rounded-inner bg-danger-bg text-danger text-[14px] font-medium')
              .attr('role', 'alert')
              .children(props.errorBanner),
          ...(props.messages.length === 0
            ? [
                props.onboarding !== null
                  ? renderOnboardingCard(h, props.onboarding)
                  : renderEmptyState(h, { onPickStarter: props.onPickStarter }),
              ]
            : props.messages.map((message) => renderMessage(h, message, message.id === lastMessageId, props))),
        ),
    )
}

export const renderShowCardModal = <Msg>(
  h: Html.H<Msg>,
  target: ShowCardTarget | null,
  options: {
    readonly isSpeaking: boolean
    readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
    readonly onStopSpeak: Msg
    readonly onClose: Msg
  },
) =>
  renderDrawerSheet(h, {
    key: 'show-card-drawer',
    open: target !== null,
    title: target !== null ? LANGUAGE_LABELS[target.language] : 'Translation card',
    wide: true,
    onClose: options.onClose,
    body: () =>
      target === null
        ? h.div
        : h.div.class('grid gap-5 pt-2').children(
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
                .children(
                  morphIcons(h, { active: options.isSpeaking, inactiveIcon: speakerIcon(h), activeIcon: stopIcon(h) }),
                  options.isSpeaking ? 'Stop audio' : 'Speak',
                ),
            ),
          ),
  })
