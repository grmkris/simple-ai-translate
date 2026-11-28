import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, MAX_EXTRA_TARGET_LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import type { OnboardingPack, OnboardingStep, ResumablePackInfo } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { checkIcon, chevronLeftIcon, closeIcon, downloadIcon, morphIcons, plusIcon } from './Icons.ts'
import { micDotClass } from './ui.ts'
import { formatDownloadTelemetry, type DownloadProgress } from './workers/webgpu.ts'

export interface OnboardingHandlers<Msg> {
  readonly onAddLanguage: Msg
  readonly onReplaceLanguage: (slot: 'native' | 'target') => Msg
  readonly onRemoveLanguage: (language: LanguageCode) => Msg
  readonly onSetStep: (step: OnboardingStep) => Msg
  readonly onSelectPack: (pack: OnboardingPack) => Msg
  readonly onDownloadPack: (pack: OnboardingPack) => Msg
  readonly onEnableChromeAi: Msg
}

export interface OnboardingScreenProps<Msg> {
  readonly step: OnboardingStep
  readonly selectedPack: OnboardingPack
  readonly resumablePack: ResumablePackInfo | null
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly localStatus: LocalAiStatus
  readonly busyModelId: string | null
  readonly downloadProgress: DownloadProgress | null
  readonly errorBanner: string | null
  readonly handlers: OnboardingHandlers<Msg>
}

interface PackChoice {
  readonly id: OnboardingPack
  readonly title: string
  readonly tag: string
  readonly size: string
}

const PACK_CHOICES: ReadonlyArray<PackChoice> = [
  { id: 'fast-translate', title: 'Fast Translator', tag: 'Quick translations · 29 languages', size: '106 MB' },
  { id: 'gemma-3-270m', title: 'Gemma 3 270M', tag: 'Translate & reply · Lite', size: '275 MB' },
  { id: 'qwen3-0.6b', title: 'Qwen3 0.6B', tag: 'Translate & reply · 31 languages', size: '550 MB' },
]

const MAX_ACTIVE_LANGUAGES = 2 + MAX_EXTRA_TARGET_LANGUAGES

const renderBrandMark = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class('onboard-mark onboard-rise')
    .attr('aria-hidden', 'true')
    .children(h.span.class('onboard-dot bg-cobalt'), h.span.class('onboard-dot onboard-dot-b bg-live'))

const renderSelectedLanguageRow = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly code: LanguageCode
    readonly index: number
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly handlers: OnboardingHandlers<Msg>
  },
) => {
  const info = LANGUAGES[props.code]
  const canRemove = props.activeLanguages.length > 2
  const replaceSlot: 'native' | 'target' | null = props.index === 0 ? 'native' : props.index === 1 ? 'target' : null

  return h.div
    .key(props.code)
    .class('min-h-[48px] px-3.5 rounded-[14px] flex items-center justify-between gap-2 bg-surface-muted/70')
    .children(
      Button(h, {
        onPress: replaceSlot !== null ? props.handlers.onReplaceLanguage(replaceSlot) : props.handlers.onAddLanguage,
      })
        .class(
          'flex-1 min-w-0 min-h-[44px] border-0 bg-transparent p-0 flex items-center gap-2.5 text-start cursor-pointer',
        )
        .attr('aria-label', `Change ${info.label}`)
        .children(
          h.span.class(micDotClass(props.code, props.activeLanguages)).attr('aria-hidden', 'true'),
          h.span.class('text-[15px] font-medium text-ink truncate').children(info.label),
          info.nativeName !== info.label &&
            h.span.class('text-[13px] text-ink-muted truncate').children(info.nativeName),
        ),
      canRemove &&
        Button(h, { onPress: props.handlers.onRemoveLanguage(props.code) })
          .class(
            'touch-hit shrink-0 size-[30px] rounded-full border-0 bg-transparent text-ink-muted inline-flex items-center justify-center cursor-pointer transition-[background-color,color,transform] duration-140 ease-standard hover:bg-surface-hover hover:text-ink active:scale-[0.96]',
          )
          .attr('aria-label', `Remove ${info.label}`)
          .children(closeIcon(h)),
    )
}

const renderWelcomeStep = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) => {
  const canAddMore = props.activeLanguages.length < MAX_ACTIVE_LANGUAGES
  return h.div
    .key('step-welcome')
    .class('flex-1 flex flex-col justify-between gap-8 w-full max-w-[400px] mx-auto')
    .children(
      h.div.class('my-auto grid gap-7 justify-items-center text-center').children(
        renderBrandMark(h),
        h.div
          .class('grid gap-2 onboard-rise onboard-delay-1')
          .children(
            h.h1
              .class('text-[30px] sm:text-[34px] font-semibold tracking-[-0.035em] leading-[1.08] text-ink')
              .children('Your offline travel helper.'),
            h.p
              .class('text-[15px] text-ink-muted leading-[1.45]')
              .children('Pick the languages you need for your trip.'),
          ),
        h.div
          .class('w-full p-1.5 rounded-[20px] bg-surface shadow-card grid gap-1.5 onboard-rise onboard-delay-2')
          .children(
            ...props.activeLanguages.map((code, index) =>
              renderSelectedLanguageRow(h, {
                code,
                index,
                activeLanguages: props.activeLanguages,
                handlers: props.handlers,
              }),
            ),
            canAddMore &&
              Button(h, { onPress: props.handlers.onAddLanguage })
                .class(
                  'onboard-option w-full min-h-[48px] px-3.5 rounded-[14px] border-0 bg-transparent text-cobalt text-[15px] font-medium flex items-center gap-2.5 cursor-pointer transition-[background-color,transform] duration-140 ease-standard active:scale-[0.98]',
                )
                .children(plusIcon(h), 'Add language'),
          ),
      ),
      h.div.class('grid gap-2 onboard-rise onboard-delay-3').children(
        Button(h, { onPress: props.handlers.onSetStep('download') })
          .class(
            'w-full min-h-[52px] px-5 rounded-full border-0 bg-accent text-on-accent text-[15px] font-semibold cursor-pointer inline-flex items-center justify-center transition-[background-color,transform] duration-140 ease-standard hover:bg-accent-hover active:scale-[0.96]',
          )
          .children('Continue'),
      ),
    )
}

const renderPackChoiceRow = <Msg>(
  h: Html.H<Msg>,
  choice: PackChoice,
  selected: boolean,
  disabled: boolean,
  savedMb: number | null,
  onSelect: Msg,
) =>
  Button(h, { props: { disabled }, onPress: onSelect })
    .key(choice.id)
    .class(
      'onboard-option w-full min-h-[56px] px-3.5 py-2.5 rounded-[14px] border-0 flex items-center justify-between gap-3 text-start cursor-pointer transition-[background-color,transform] duration-140 ease-standard active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed',
      selected ? 'bg-surface-muted' : 'bg-transparent',
    )
    .attr('aria-pressed', selected ? 'true' : 'false')
    .children(
      h.div.class('flex items-center gap-3 min-w-0').children(
        h.span
          .class(
            'size-[20px] rounded-full flex items-center justify-center shrink-0 transition-[background-color,border-color] duration-160 ease-standard',
            selected ? 'bg-cobalt text-white' : 'border-[1.5px] border-border bg-transparent text-transparent',
          )
          .attr('aria-hidden', 'true')
          .children(
            morphIcons(h, {
              active: selected,
              inactiveIcon: h.span.class('size-2'),
              activeIcon: checkIcon(h),
            }),
          ),
        h.div
          .class('grid gap-0.5 min-w-0')
          .children(
            h.span.class('text-[15px] font-semibold text-ink leading-[1.2] truncate').children(choice.title),
            h.span
              .class('text-[13px] text-ink-muted leading-[1.2]')
              .children(savedMb !== null ? `${String(savedMb)} MB saved · ready to resume` : choice.tag),
          ),
      ),
      h.span.class('text-[13px] font-medium text-ink-muted tabular-nums shrink-0').children(choice.size),
    )

const downloadActionLabel = (
  isDownloading: boolean,
  size: string,
  savedMb: number | null,
  progress: DownloadProgress | null,
): string => {
  if (!isDownloading) {
    return savedMb !== null ? `Resume · ${String(savedMb)} MB saved` : `Download · ${size}`
  }
  if (progress !== null && progress.phase === 'preparing') return 'Preparing…'
  return progress !== null && progress.percent > 0 ? `Downloading ${String(progress.percent)}%` : 'Downloading…'
}

const renderDownloadAction = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly choice: PackChoice
    readonly savedMb: number | null
    readonly isDownloading: boolean
    readonly anyBusy: boolean
    readonly progress: DownloadProgress | null
    readonly localStatus: LocalAiStatus
    readonly onDownload: Msg
    readonly onEnableChromeAi: Msg
  },
) => {
  const ratio = props.progress !== null ? Math.max(0.04, Math.min(1, props.progress.percent / 100)) : 0
  const label = downloadActionLabel(props.isDownloading, props.choice.size, props.savedMb, props.progress)
  return h.div.class('grid gap-2.5 onboard-rise onboard-delay-2').children(
    Button(h, { props: { disabled: props.anyBusy }, onPress: props.onDownload })
      .class(
        'relative overflow-clip w-full min-h-[52px] px-5 rounded-full border-0 bg-accent text-on-accent text-[15px] font-semibold cursor-pointer inline-flex items-center justify-center transition-[background-color,transform] duration-140 ease-standard hover:not-disabled:bg-accent-hover active:scale-[0.96] disabled:cursor-default',
      )
      .attr('aria-label', `Download ${props.choice.title}`)
      .children(
        props.isDownloading &&
          h.span
            .class('onboard-progress-fill')
            .style({ transform: `scaleX(${String(ratio)})` })
            .attr('aria-hidden', 'true'),
        h.span
          .class('relative z-10 inline-flex items-center gap-2 tabular-nums')
          .children(!props.isDownloading && downloadIcon(h), label),
      ),
    props.progress !== null &&
      h.p
        .class('text-[13px] text-ink-muted tabular-nums text-center onboard-rise')
        .children(formatDownloadTelemetry(props.progress)),
    props.localStatus === 'downloadable' &&
      Button(h, { props: { disabled: props.anyBusy }, onPress: props.onEnableChromeAi })
        .class(
          'w-full min-h-[44px] px-4 rounded-full border-0 bg-transparent text-ink-muted text-[14px] font-medium cursor-pointer inline-flex items-center justify-center transition-[background-color,color,transform] duration-140 ease-standard hover:bg-surface-muted hover:text-ink active:scale-[0.96] disabled:opacity-45',
        )
        .children('Use Chrome built-in AI · 0 MB'),
  )
}

const renderDownloadStep = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) => {
  const isDownloading = props.busyModelId === `pack:${props.selectedPack}`
  const anyBusy = props.busyModelId !== null || props.localStatus === 'downloading'
  const activeChoice = PACK_CHOICES.find((entry) => entry.id === props.selectedPack) ?? PACK_CHOICES[0]
  if (activeChoice === undefined) return h.div
  const progress = isDownloading ? props.downloadProgress : null

  const activeSavedMb =
    props.resumablePack !== null && props.resumablePack.pack === props.selectedPack
      ? Math.max(1, Math.round(props.resumablePack.savedBytes / 1_000_000))
      : null

  return h.div
    .key('step-download')
    .class('flex-1 flex flex-col justify-between gap-6 w-full max-w-[400px] mx-auto')
    .children(
      h.div.class('flex items-center min-h-[40px]').children(
        !anyBusy &&
          Button(h, { onPress: props.handlers.onSetStep('welcome') })
            .class(
              'touch-hit -ms-2 px-2.5 min-h-[38px] rounded-full border-0 bg-transparent text-ink-muted text-[14px] font-medium inline-flex items-center gap-1 cursor-pointer transition-[background-color,color,transform] duration-140 ease-standard hover:bg-surface-muted hover:text-ink active:scale-[0.96]',
            )
            .children(chevronLeftIcon(h), 'Back'),
      ),
      h.div.class('my-auto grid gap-6').children(
        h.div
          .class('grid gap-1.5 text-center onboard-rise')
          .children(
            h.h1
              .class('text-[28px] sm:text-[32px] font-semibold tracking-[-0.035em] leading-[1.1] text-ink')
              .children('Download a local model.'),
            h.p.class('text-[15px] text-ink-muted leading-[1.4]').children('Saved once on your phone. Works anywhere.'),
          ),
        h.div
          .class('w-full p-1.5 rounded-[20px] bg-surface shadow-card grid gap-1 onboard-rise onboard-delay-1')
          .children(
            ...PACK_CHOICES.map((choice) => {
              const choiceSavedMb =
                props.resumablePack !== null && props.resumablePack.pack === choice.id
                  ? Math.max(1, Math.round(props.resumablePack.savedBytes / 1_000_000))
                  : null
              return renderPackChoiceRow(
                h,
                choice,
                choice.id === props.selectedPack,
                anyBusy,
                choiceSavedMb,
                props.handlers.onSelectPack(choice.id),
              )
            }),
          ),
        props.errorBanner !== null &&
          h.p
            .class('py-2.5 px-3.5 rounded-[14px] bg-danger-bg text-danger text-[13px] font-medium text-center')
            .attr('role', 'alert')
            .children(props.errorBanner),
      ),
      renderDownloadAction(h, {
        choice: activeChoice,
        savedMb: activeSavedMb,
        isDownloading,
        anyBusy,
        progress,
        localStatus: props.localStatus,
        onDownload: props.handlers.onDownloadPack(props.selectedPack),
        onEnableChromeAi: props.handlers.onEnableChromeAi,
      }),
    )
}

export const renderOnboardingScreen = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) =>
  h.main
    .class(
      'w-full h-full flex flex-col px-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] bg-canvas overflow-y-auto smooth-scroll',
    )
    .attr('aria-label', 'Setup')
    .children(props.step === 'welcome' ? renderWelcomeStep(h, props) : renderDownloadStep(h, props))
