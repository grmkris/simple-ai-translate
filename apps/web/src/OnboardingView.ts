import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import type { OnboardingPack, OnboardingStep } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { checkIcon, chevronLeftIcon, downloadIcon, morphIcons, swapIcon } from './Icons.ts'
import { micDotClass } from './ui.ts'

export interface OnboardingHandlers<Msg> {
  readonly onPickNative: Msg
  readonly onPickTarget: Msg
  readonly onSwapLanguages: Msg
  readonly onSetStep: (step: OnboardingStep) => Msg
  readonly onSelectPack: (pack: OnboardingPack) => Msg
  readonly onDownloadPack: (pack: OnboardingPack) => Msg
  readonly onEnableChromeAi: Msg
}

export interface OnboardingScreenProps<Msg> {
  readonly step: OnboardingStep
  readonly selectedPack: OnboardingPack
  readonly nativeLanguage: LanguageCode
  readonly targetLanguage: LanguageCode
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly swapFlipped: boolean
  readonly localStatus: LocalAiStatus
  readonly busyModelId: string | null
  readonly downloadPercent: number | null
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

const renderBrandMark = <Msg>(h: Html.H<Msg>) =>
  h.div
    .class('onboard-mark onboard-rise')
    .attr('aria-hidden', 'true')
    .children(h.span.class('onboard-dot bg-cobalt'), h.span.class('onboard-dot onboard-dot-b bg-live'))

const renderWelcomeStep = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) =>
  h.div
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
              .children('Translate, phrase replies, and speak — privately on your device.'),
          ),
        h.div
          .class(
            'w-full p-1.5 rounded-[20px] bg-surface shadow-card flex items-center gap-1 onboard-rise onboard-delay-2',
          )
          .children(
            Button(h, { onPress: props.handlers.onPickNative })
              .class(
                'flex-1 min-w-0 min-h-[46px] px-3 rounded-[14px] border-0 bg-transparent text-ink text-[15px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-[background-color,transform] duration-140 ease-standard hover:bg-surface-muted active:scale-[0.96]',
              )
              .attr('aria-label', `Change your language (${LANGUAGES[props.nativeLanguage].label})`)
              .children(
                h.span.class(micDotClass(props.nativeLanguage, props.activeLanguages)).attr('aria-hidden', 'true'),
                h.span.class('truncate').children(LANGUAGES[props.nativeLanguage].label),
              ),
            Button(h, { onPress: props.handlers.onSwapLanguages })
              .class(
                'touch-hit shrink-0 size-[38px] rounded-[12px] border-0 bg-surface-muted text-ink-muted inline-flex items-center justify-center cursor-pointer transition-[background-color,color,transform] duration-140 ease-standard hover:bg-surface-hover hover:text-ink active:scale-[0.96]',
              )
              .attr('aria-label', 'Swap onboarding languages')
              .children(
                h.span
                  .class('swap-spin')
                  .attr('data-flipped', props.swapFlipped ? 'true' : 'false')
                  .children(swapIcon(h)),
              ),
            Button(h, { onPress: props.handlers.onPickTarget })
              .class(
                'flex-1 min-w-0 min-h-[46px] px-3 rounded-[14px] border-0 bg-transparent text-ink text-[15px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-[background-color,transform] duration-140 ease-standard hover:bg-surface-muted active:scale-[0.96]',
              )
              .attr('aria-label', `Change target language (${LANGUAGES[props.targetLanguage].label})`)
              .children(
                h.span.class(micDotClass(props.targetLanguage, props.activeLanguages)).attr('aria-hidden', 'true'),
                h.span.class('truncate').children(LANGUAGES[props.targetLanguage].label),
              ),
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

const renderPackChoiceRow = <Msg>(
  h: Html.H<Msg>,
  choice: PackChoice,
  selected: boolean,
  disabled: boolean,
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
            h.span.class('text-[13px] text-ink-muted leading-[1.2]').children(choice.tag),
          ),
      ),
      h.span.class('text-[13px] font-medium text-ink-muted tabular-nums shrink-0').children(choice.size),
    )

const renderDownloadStep = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) => {
  const isDownloading = props.busyModelId === `pack:${props.selectedPack}`
  const isEnablingChrome = props.localStatus === 'downloading'
  const anyBusy = props.busyModelId !== null || isEnablingChrome
  const activeChoice = PACK_CHOICES.find((entry) => entry.id === props.selectedPack) ?? PACK_CHOICES[0]
  const progressRatio = isDownloading ? Math.max(0.06, Math.min(1, (props.downloadPercent ?? 0) / 100)) : 0
  const actionLabel = isDownloading
    ? props.downloadPercent !== null && props.downloadPercent > 0
      ? `Downloading ${String(props.downloadPercent)}%`
      : 'Downloading…'
    : `Download · ${activeChoice?.size ?? '106 MB'}`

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
      h.div
        .class('my-auto grid gap-6')
        .children(
          h.div
            .class('grid gap-1.5 text-center onboard-rise')
            .children(
              h.h1
                .class('text-[28px] sm:text-[32px] font-semibold tracking-[-0.035em] leading-[1.1] text-ink')
                .children('Download a local model.'),
              h.p
                .class('text-[15px] text-ink-muted leading-[1.4]')
                .children('Saved once on your phone. Works anywhere.'),
            ),
          h.div
            .class('w-full p-1.5 rounded-[20px] bg-surface shadow-card grid gap-1 onboard-rise onboard-delay-1')
            .children(
              ...PACK_CHOICES.map((choice) =>
                renderPackChoiceRow(
                  h,
                  choice,
                  choice.id === props.selectedPack,
                  anyBusy,
                  props.handlers.onSelectPack(choice.id),
                ),
              ),
            ),
          props.errorBanner !== null &&
            h.p
              .class('py-2.5 px-3.5 rounded-[14px] bg-danger-bg text-danger text-[13px] font-medium text-center')
              .attr('role', 'alert')
              .children(props.errorBanner),
        ),
      h.div.class('grid gap-2.5 onboard-rise onboard-delay-2').children(
        Button(h, { props: { disabled: anyBusy }, onPress: props.handlers.onDownloadPack(props.selectedPack) })
          .class(
            'relative overflow-clip w-full min-h-[52px] px-5 rounded-full border-0 bg-accent text-on-accent text-[15px] font-semibold cursor-pointer inline-flex items-center justify-center transition-[background-color,transform] duration-140 ease-standard hover:not-disabled:bg-accent-hover active:scale-[0.96] disabled:cursor-default',
          )
          .attr('aria-label', `Download ${activeChoice?.title ?? 'offline model'}`)
          .children(
            isDownloading &&
              h.span
                .class('onboard-progress-fill')
                .style({ transform: `scaleX(${String(progressRatio)})` })
                .attr('aria-hidden', 'true'),
            h.span
              .class('relative z-10 inline-flex items-center gap-2 tabular-nums')
              .children(!isDownloading && downloadIcon(h), actionLabel),
          ),
        props.localStatus === 'downloadable' &&
          Button(h, { props: { disabled: anyBusy }, onPress: props.handlers.onEnableChromeAi })
            .class(
              'w-full min-h-[44px] px-4 rounded-full border-0 bg-transparent text-ink-muted text-[14px] font-medium cursor-pointer inline-flex items-center justify-center transition-[background-color,color,transform] duration-140 ease-standard hover:bg-surface-muted hover:text-ink active:scale-[0.96] disabled:opacity-45',
            )
            .children('Use Chrome built-in AI · 0 MB'),
      ),
    )
}

export const renderOnboardingScreen = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) =>
  h.main
    .class(
      'w-full h-full flex flex-col px-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] bg-canvas overflow-y-auto smooth-scroll',
    )
    .attr('aria-label', 'Setup')
    .children(props.step === 'welcome' ? renderWelcomeStep(h, props) : renderDownloadStep(h, props))
