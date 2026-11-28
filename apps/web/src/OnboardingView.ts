import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import type { OnboardingPack, OnboardingStep } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { checkIcon, chevronRightIcon, downloadIcon, swapIcon } from './Icons.ts'
import { micDotClass, ui } from './ui.ts'

export interface OnboardingHandlers<Msg> {
  readonly onPickNative: Msg
  readonly onPickTarget: Msg
  readonly onSwapLanguages: Msg
  readonly onNextStep: (step: OnboardingStep) => Msg
  readonly onSelectPack: (pack: OnboardingPack) => Msg
  readonly onDownloadPack: (pack: OnboardingPack) => Msg
  readonly onDownloadWhisper: Msg
  readonly onEnableChromeAi: Msg
  readonly onDismiss: Msg
}

const ONBOARDING_PACKS: ReadonlyArray<{
  readonly id: OnboardingPack
  readonly title: string
  readonly badge: string
  readonly subtitle: string
}> = [
  {
    id: 'fast-translate',
    title: 'Fast Translator',
    badge: 'Recommended · ~106 MB',
    subtitle: 'Instant direct translation across 29 languages. Lightest & fastest on phones.',
  },
  {
    id: 'gemma-3-270m',
    title: 'Gemma 3 270M',
    badge: 'Lite AI · ~275 MB',
    subtitle: 'Compact Google Gemma for translation + situational reply drafting on iOS.',
  },
  {
    id: 'qwen3-0.6b',
    title: 'Qwen3 0.6B',
    badge: 'Balanced AI · ~550 MB',
    subtitle: 'Full 31-language translation, natural tone rewrites, and drafting.',
  },
]

const stepNumber = (step: OnboardingStep): number => (step === 'welcome' ? 1 : step === 'download' ? 2 : 3)

const renderStepDots = <Msg>(h: Html.H<Msg>, step: OnboardingStep, onDismiss: Msg) => {
  const current = stepNumber(step)
  return h.div.class('flex items-center justify-between gap-2').children(
    h.div
      .class('flex items-center gap-1.5')
      .attr('aria-label', `Step ${String(current)} of 3`)
      .children(
        ...[1, 2, 3].map((num) =>
          h.span
            .key(String(num))
            .class(
              'h-1.5 rounded-full transition-[width,background-color] duration-200 ease-standard',
              num === current ? 'w-5 bg-ink' : num < current ? 'w-2 bg-live' : 'w-2 bg-border',
            ),
        ),
        h.span.class('ms-1 text-[12px] font-medium text-ink-muted tabular-nums').children(`${String(current)} of 3`),
      ),
    step !== 'ready' &&
      Button(h, { onPress: onDismiss })
        .class(
          'px-2 py-1 border-0 rounded-full bg-transparent text-[13px] font-medium text-ink-muted cursor-pointer hover:text-ink',
        )
        .children('Skip'),
  )
}

const renderWelcomeStep = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nativeLanguage: LanguageCode
    readonly targetLanguage: LanguageCode
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly handlers: OnboardingHandlers<Msg>
  },
) =>
  h.div.class('grid gap-4').children(
    h.div
      .class('grid gap-1.5')
      .children(
        h.span
          .class(
            'justify-self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-live-bg text-live text-[12px] font-semibold',
          )
          .children(h.span.class(ui.dotReady).attr('aria-hidden', 'true'), '100% on-device · Private & offline'),
        h.h1
          .class('text-[22px] font-bold tracking-[-0.025em] leading-[1.2] text-ink')
          .children('Pocket Translate runs right on your device'),
        h.p
          .class('text-[14px] text-ink-muted leading-[1.45]')
          .children(
            'Nothing is sent to the cloud. Pick your two languages, download a small offline model once, and translate anywhere — even in airplane mode.',
          ),
      ),
    h.div.class('flex items-center gap-2').children(
      Button(h, { onPress: props.handlers.onPickNative })
        .class(
          'flex-1 min-w-0 min-h-[44px] px-3 rounded-inner border-0 bg-surface-muted text-ink text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-[background-color,transform] duration-120 ease-standard hover:bg-surface-hover active:scale-[0.98]',
        )
        .attr('aria-label', `Change your language (${LANGUAGES[props.nativeLanguage].label})`)
        .children(
          h.span.class(micDotClass(props.nativeLanguage, props.activeLanguages)).attr('aria-hidden', 'true'),
          h.span.class('truncate').children(LANGUAGES[props.nativeLanguage].label),
        ),
      Button(h, { onPress: props.handlers.onSwapLanguages })
        .class(ui.touchControl, 'size-[38px] bg-surface-muted inline-flex items-center justify-center text-ink-muted')
        .attr('aria-label', 'Swap onboarding languages')
        .children(swapIcon(h)),
      Button(h, { onPress: props.handlers.onPickTarget })
        .class(
          'flex-1 min-w-0 min-h-[44px] px-3 rounded-inner border-0 bg-surface-muted text-ink text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-[background-color,transform] duration-120 ease-standard hover:bg-surface-hover active:scale-[0.98]',
        )
        .attr('aria-label', `Change target language (${LANGUAGES[props.targetLanguage].label})`)
        .children(
          h.span.class(micDotClass(props.targetLanguage, props.activeLanguages)).attr('aria-hidden', 'true'),
          h.span.class('truncate').children(LANGUAGES[props.targetLanguage].label),
        ),
    ),
    Button(h, { onPress: props.handlers.onNextStep('download') })
      .class(ui.primaryPill, 'justify-center min-h-[44px] text-[14px]')
      .children('Next: Choose offline model', chevronRightIcon(h)),
  )

const renderDownloadStep = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly selectedPack: OnboardingPack
    readonly localStatus: LocalAiStatus
    readonly busyModelId: string | null
    readonly downloadPercent: number | null
    readonly handlers: OnboardingHandlers<Msg>
  },
) => {
  const isDownloading = props.busyModelId === `pack:${props.selectedPack}`
  const anyBusy = props.busyModelId !== null
  const activeOption = ONBOARDING_PACKS.find((entry) => entry.id === props.selectedPack) ?? ONBOARDING_PACKS[0]
  const buttonLabel = isDownloading
    ? props.downloadPercent !== null && props.downloadPercent > 0
      ? `Downloading… ${String(props.downloadPercent)}%`
      : 'Downloading…'
    : `Download ${activeOption?.title ?? 'model'}`

  return h.div.class('grid gap-3.5').children(
    h.div
      .class('grid gap-1')
      .children(
        h.h1
          .class('text-[20px] font-bold tracking-[-0.025em] leading-[1.2] text-ink')
          .children('Download your offline model'),
        h.p
          .class('text-[14px] text-ink-muted leading-[1.4]')
          .children('Cached once in your browser. You can switch or add Gemma / Qwen models anytime in Settings.'),
      ),
    h.div.class('grid gap-2').children(
      ...ONBOARDING_PACKS.map((option) => {
        const selected = option.id === props.selectedPack
        return Button(h, { props: { disabled: anyBusy }, onPress: props.handlers.onSelectPack(option.id) })
          .key(option.id)
          .class(
            'w-full text-start p-3 rounded-inner border cursor-pointer grid gap-1 transition-[background-color,border-color,transform] duration-120 ease-standard active:scale-[0.99] disabled:opacity-60',
            selected ? 'bg-cobalt-bg border-cobalt' : 'bg-surface-muted border-transparent hover:bg-surface-hover',
          )
          .attr('aria-pressed', selected ? 'true' : 'false')
          .children(
            h.div
              .class('flex items-center justify-between gap-2')
              .children(
                h.span.class('text-[14px] font-semibold text-ink').children(option.title),
                h.span
                  .class(
                    'px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums',
                    selected ? 'bg-surface text-cobalt' : 'bg-surface text-ink-muted',
                  )
                  .children(option.badge),
              ),
            h.span.class('text-[13px] text-ink-muted leading-[1.35]').children(option.subtitle),
          )
      }),
    ),
    isDownloading &&
      props.downloadPercent !== null &&
      h.div
        .class('w-full h-1.5 rounded-full bg-surface-muted overflow-clip')
        .children(
          h.div
            .class('h-full rounded-full bg-cobalt transition-[width] duration-200 ease-standard')
            .style({ width: `${String(Math.max(4, Math.min(100, props.downloadPercent)))}%` }),
        ),
    h.div.class('grid gap-2').children(
      Button(h, { props: { disabled: anyBusy }, onPress: props.handlers.onDownloadPack(props.selectedPack) })
        .class(ui.primaryPill, 'justify-center min-h-[44px] text-[14px]')
        .children(downloadIcon(h), buttonLabel),
      props.localStatus === 'downloadable' &&
        Button(h, { props: { disabled: anyBusy }, onPress: props.handlers.onEnableChromeAi })
          .class(ui.statusPillButton, 'justify-center min-h-[40px]')
          .children('Or enable Chrome built-in AI (0 MB)'),
    ),
  )
}

const renderReadyStep = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly whisperCached: boolean
    readonly busyModelId: string | null
    readonly downloadPercent: number | null
    readonly handlers: OnboardingHandlers<Msg>
  },
) => {
  const downloadingWhisper = props.busyModelId === 'pack:whisper'
  return h.div.class('grid gap-4').children(
    h.div
      .class('grid gap-1.5')
      .children(
        h.span
          .class(
            'justify-self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-live-bg text-live text-[12px] font-semibold',
          )
          .children(checkIcon(h), 'Offline model ready'),
        h.h1
          .class('text-[21px] font-bold tracking-[-0.025em] leading-[1.2] text-ink')
          .children('You are ready to translate'),
        h.p
          .class('text-[14px] text-ink-muted leading-[1.4]')
          .children('Hold any language button below to speak, or tap the keyboard icon to type.'),
      ),
    h.div
      .class('grid gap-1.5 p-3 rounded-inner bg-surface-muted text-[13px] text-ink-muted')
      .children(
        h.div
          .class('flex items-center justify-between gap-2')
          .children(
            h.span.class('font-semibold text-ink').children('Hold & release'),
            h.span.children('Direct translation'),
          ),
        h.div
          .class('flex items-center justify-between gap-2')
          .children(
            h.span.class('font-semibold text-ink').children('Slide up ↑'),
            h.span.children('Draft a natural reply'),
          ),
        h.div
          .class('flex items-center justify-between gap-2')
          .children(
            h.span.class('font-semibold text-ink').children('Slide left ←'),
            h.span.children('Cancel recording'),
          ),
      ),
    !props.whisperCached &&
      h.div.class('flex items-center justify-between gap-2 py-2.5 px-3 rounded-inner bg-surface-muted').children(
        h.div
          .class('grid gap-0.5 min-w-0')
          .children(
            h.span.class('text-[13px] font-semibold text-ink').children('Offline voice input (optional)'),
            h.span.class('text-[12px] text-ink-muted').children('Whisper Base (~75 MB) for offline speech'),
          ),
        Button(h, { props: { disabled: props.busyModelId !== null }, onPress: props.handlers.onDownloadWhisper })
          .class(ui.statusPillButton)
          .children(
            downloadIcon(h),
            downloadingWhisper
              ? props.downloadPercent !== null && props.downloadPercent > 0
                ? `${String(props.downloadPercent)}%`
                : 'Downloading…'
              : 'Add',
          ),
      ),
    Button(h, { onPress: props.handlers.onDismiss })
      .class(ui.primaryPill, 'justify-center min-h-[44px] text-[14px]')
      .children('Start translating'),
  )
}

export interface OnboardingCardProps<Msg> {
  readonly step: OnboardingStep
  readonly selectedPack: OnboardingPack
  readonly nativeLanguage: LanguageCode
  readonly targetLanguage: LanguageCode
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly localStatus: LocalAiStatus
  readonly whisperCached: boolean
  readonly busyModelId: string | null
  readonly downloadPercent: number | null
  readonly handlers: OnboardingHandlers<Msg>
}

export const renderOnboardingCard = <Msg>(h: Html.H<Msg>, props: OnboardingCardProps<Msg>) =>
  h.section
    .class('mt-auto pt-4 pb-2 w-full min-w-0')
    .attr('aria-label', 'First-time setup')
    .children(
      h.div
        .class('w-full p-4 sm:p-5 bg-surface rounded-card shadow-card grid gap-4')
        .children(
          renderStepDots(h, props.step, props.handlers.onDismiss),
          props.step === 'welcome'
            ? renderWelcomeStep(h, props)
            : props.step === 'download'
              ? renderDownloadStep(h, props)
              : renderReadyStep(h, props),
        ),
    )
