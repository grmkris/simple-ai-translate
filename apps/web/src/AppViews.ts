import { Component, Mount } from '@effect/ui'
import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGE_LABELS, parseMultiTranslations } from '@simple-ai-translate/protocol'
import type { LanguageCode, TranslationSection } from '@simple-ai-translate/protocol'
import { Effect, Schema, Stream } from 'effect'
import type { ShowCardTarget, ThreadMessage } from './AppModel.ts'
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
import { micDotClass, renderDrawerSheet, ui } from './ui.ts'
import type { DownloadProgress } from './workers/webgpu.ts'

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

export interface HeaderHandlers<Msg> {
  readonly onOpenSettings: Msg
  readonly onClear: Msg
}

export interface MessageHandlers<Msg> {
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly targetLanguage: LanguageCode
  readonly speakingMessageId: string | null
  readonly copiedKey: string | null
  readonly canDownloadTranslator: boolean
  readonly downloadingTranslator: boolean
  readonly canDownloadWhisper: boolean
  readonly downloadingWhisper: boolean
  readonly downloadProgress: DownloadProgress | null
  readonly onSpeak: (messageId: string, text: string, language: LanguageCode) => Msg
  readonly onStopSpeak: Msg
  readonly onCopy: (key: string, text: string) => Msg
  readonly onShowCard: (target: ShowCardTarget) => Msg
  readonly onDownloadTranslator: Msg
  readonly onDownloadWhisper: Msg
}

const STARTER_PROMPTS = [
  'Two espressos and still water, please.',
  'Where is the nearest pharmacy?',
  'Does this dish contain nuts or dairy?',
  'Which platform does the next train leave from?',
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

const renderUserTurn = <Msg>(h: Html.H<Msg>, message: ThreadMessage, activeLanguages: ReadonlyArray<LanguageCode>) => {
  const showDot = activeLanguages.length > 2 || message.incoming === true
  return h.div
    .class('grid gap-1.5 px-1 min-w-0')
    .key(message.id)
    .children(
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
    readonly text: string
    readonly speakLanguage: LanguageCode
    readonly options: MessageHandlers<Msg>
  },
) => {
  const { sectionKey, text, speakLanguage, options } = props
  if (text.length === 0) return false
  const isSpeaking = options.speakingMessageId === sectionKey
  const isCopied = options.copiedKey === sectionKey
  return h.div.class('flex flex-wrap items-center justify-between gap-2 pt-0.5').children(
    h.div.class(ui.actionGroup).children(
      Button(h, {
        onPress: isSpeaking ? options.onStopSpeak : options.onSpeak(sectionKey, text, speakLanguage),
      })
        .class(ui.speakAction)
        .attr('aria-label', isSpeaking ? 'Stop audio' : `Speak ${LANGUAGE_LABELS[speakLanguage]}`)
        .children(
          morphIcons(h, { active: isSpeaking, inactiveIcon: speakerIcon(h), activeIcon: stopIcon(h) }),
          isSpeaking ? 'Stop' : 'Speak',
        ),
      Button(h, {
        onPress: options.onShowCard({ messageId: sectionKey, text, language: speakLanguage }),
      })
        .class(ui.secondaryAction)
        .attr('aria-label', `Show ${LANGUAGE_LABELS[speakLanguage]} big`)
        .children(expandIcon(h), 'Show'),
      Button(h, { onPress: options.onCopy(sectionKey, text) })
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
  message: ThreadMessage,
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
  const dlLabel = options.downloadingTranslator
    ? options.downloadProgress !== null && options.downloadProgress.phase === 'preparing'
      ? 'Preparing…'
      : options.downloadProgress !== null && options.downloadProgress.percent > 0
        ? `Downloading ${String(options.downloadProgress.percent)}%`
        : 'Downloading…'
    : 'Download offline translator (~225 MB)'
  return h.div.class('grid gap-2.5 justify-items-start').children(
    h.p
      .class('w-full py-2.5 px-3.5 rounded-inner bg-danger-bg text-danger text-[14px] font-medium')
      .children(message.text),
    options.canDownloadTranslator &&
      Button(h, { props: { disabled: options.downloadingTranslator }, onPress: options.onDownloadTranslator })
        .class(ui.primaryPill)
        .children(downloadIcon(h), dlLabel),
  )
}

const renderTranslationSection = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly message: ThreadMessage
    readonly section: TranslationSection
    readonly sectionKey: string
    readonly showLanguageLabel: boolean
    readonly showStreamingTag: boolean
    readonly options: MessageHandlers<Msg>
  },
) => {
  const { message, section, sectionKey, options } = props
  const bodyText = section.text.length > 0 ? section.text : 'Translating…'
  const hasMeta = props.showLanguageLabel || props.showStreamingTag

  return h.div
    .class(
      'w-full min-w-0 p-[18px] bg-surface rounded-card shadow-card grid gap-3',
      message.incoming === true && 'border-s-[3px] border-s-live ps-[15px]',
    )
    .key(sectionKey)
    .children(
      hasMeta &&
        h.div
          .class('flex flex-wrap items-center justify-between gap-2')
          .children(
            props.showLanguageLabel
              ? h.span
                  .class('inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-muted')
                  .children(
                    h.span
                      .class(micDotClass(section.speakLanguage, options.activeLanguages))
                      .attr('aria-hidden', 'true'),
                    LANGUAGE_LABELS[section.speakLanguage],
                  )
              : h.span,
            props.showStreamingTag && h.span.class('text-[13px] text-ink-muted tabular-nums').children('Translating…'),
          ),
      renderCardBody(h, message, bodyText, options),
      message.status !== 'error' &&
        renderSectionActions(h, { sectionKey, text: section.text, speakLanguage: section.speakLanguage, options }),
    )
}

const renderMessage = <Msg>(h: Html.H<Msg>, message: ThreadMessage, options: MessageHandlers<Msg>) => {
  if (message.role === 'user') return renderUserTurn(h, message, options.activeLanguages)
  const sections = parseMultiTranslations(message.text, message.speakLanguage)
  return h.article
    .class('grid gap-3 min-w-0')
    .key(message.id)
    .children(
      ...sections.map((section, index) =>
        renderTranslationSection(h, {
          message,
          section,
          sectionKey: sections.length === 1 ? message.id : `${message.id}-${section.speakLanguage}-${String(index)}`,
          showLanguageLabel:
            sections.length > 1 || message.incoming === true || section.speakLanguage !== options.targetLanguage,
          showStreamingTag: index === 0 && message.status === 'streaming',
          options,
        }),
      ),
    )
}

export const renderThread = <Msg>(
  h: Html.H<Msg>,
  props: MessageHandlers<Msg> & {
    readonly errorBanner: string | null
    readonly messages: ReadonlyArray<ThreadMessage>
    readonly onPickStarter: (prompt: string) => Msg
  },
) => {
  const tailLength = props.messages.at(-1)?.text.length ?? 0
  return h.main
    .onMount(StickToBottom({ messageCount: props.messages.length, tailLength }))
    .class('w-full min-w-0 min-h-0 overflow-y-auto overflow-x-clip overscroll-y-contain smooth-scroll pt-3 pb-7 px-3.5')
    .children(
      h.div.class('w-full min-h-full max-w-[680px] mx-auto flex flex-col gap-5 min-w-0').children(
        props.errorBanner !== null &&
          h.div
            .class(
              'py-2.5 px-3.5 rounded-inner bg-danger-bg text-danger text-[14px] font-medium grid gap-2 justify-items-start',
            )
            .attr('role', 'alert')
            .children(
              h.span.children(props.errorBanner),
              props.canDownloadWhisper &&
                props.errorBanner.includes('Whisper Base') &&
                Button(h, { props: { disabled: props.downloadingWhisper }, onPress: props.onDownloadWhisper })
                  .class(ui.primaryPill)
                  .children(
                    downloadIcon(h),
                    props.downloadingWhisper
                      ? props.downloadProgress !== null && props.downloadProgress.percent > 0
                        ? `Downloading Whisper ${String(props.downloadProgress.percent)}%`
                        : 'Downloading Whisper…'
                      : 'Download Whisper Base (~78 MB)',
                  ),
            ),
        ...(props.messages.length === 0
          ? [renderEmptyState(h, { onPickStarter: props.onPickStarter })]
          : props.messages.map((message) => renderMessage(h, message, props))),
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
