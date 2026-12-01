import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, MAX_EXTRA_TARGET_LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import type { OnboardingStep } from './AppModel.ts'
import { chevronLeftIcon, closeIcon, downloadIcon, plusIcon } from './Icons.ts'
import { micDotClass } from './ui.ts'
import { formatDownloadTelemetry, type DownloadProgress } from './workers/webgpu.ts'

export interface OnboardingHandlers<Msg> {
  readonly onAddLanguage: Msg
  readonly onReplaceLanguage: (slot: 'native' | 'target') => Msg
  readonly onRemoveLanguage: (language: LanguageCode) => Msg
  readonly onSetStep: (step: OnboardingStep) => Msg
  readonly onDownloadTranslator: Msg
}

export interface OnboardingScreenProps<Msg> {
  readonly step: OnboardingStep
  readonly resumableTranslatorBytes: number
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly busyModelId: string | null
  readonly downloadProgress: DownloadProgress | null
  readonly errorBanner: string | null
  readonly handlers: OnboardingHandlers<Msg>
}

const MAX_ACTIVE_LANGUAGES = 2 + MAX_EXTRA_TARGET_LANGUAGES
const TRANSLATOR_SIZE_LABEL = '225 MB'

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
              .children('Your offline translator.'),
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

const downloadActionLabel = (
  isDownloading: boolean,
  savedMb: number | null,
  progress: DownloadProgress | null,
): string => {
  if (!isDownloading) {
    return savedMb !== null ? `Resume · ${String(savedMb)} MB saved` : `Download · ${TRANSLATOR_SIZE_LABEL}`
  }
  if (progress !== null && progress.phase === 'preparing') return 'Preparing…'
  return progress !== null && progress.percent > 0 ? `Downloading ${String(progress.percent)}%` : 'Downloading…'
}

const renderDownloadButton = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly isDownloading: boolean
    readonly anyBusy: boolean
    readonly savedMb: number | null
    readonly progress: DownloadProgress | null
    readonly onDownload: Msg
  },
) => {
  const ratio = props.progress !== null ? Math.max(0.04, Math.min(1, props.progress.percent / 100)) : 0
  const label = downloadActionLabel(props.isDownloading, props.savedMb, props.progress)
  return h.div.class('grid gap-2.5 onboard-rise onboard-delay-2').children(
    Button(h, { props: { disabled: props.anyBusy }, onPress: props.onDownload })
      .class(
        'relative overflow-clip w-full min-h-[52px] px-5 rounded-full border-0 bg-accent text-on-accent text-[15px] font-semibold cursor-pointer inline-flex items-center justify-center transition-[background-color,transform] duration-140 ease-standard hover:not-disabled:bg-accent-hover active:scale-[0.96] disabled:cursor-default',
      )
      .attr('aria-label', 'Download offline translator')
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
  )
}

const renderDownloadStep = <Msg>(h: Html.H<Msg>, props: OnboardingScreenProps<Msg>) => {
  const isDownloading = props.busyModelId === 'pack:translator'
  const anyBusy = props.busyModelId !== null
  const progress = isDownloading ? props.downloadProgress : null
  const savedMb =
    props.resumableTranslatorBytes >= 1_000_000
      ? Math.max(1, Math.round(props.resumableTranslatorBytes / 1_000_000))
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
      h.div
        .class('my-auto grid gap-6')
        .children(
          h.div
            .class('grid gap-1.5 text-center onboard-rise')
            .children(
              h.h1
                .class('text-[28px] sm:text-[32px] font-semibold tracking-[-0.035em] leading-[1.1] text-ink')
                .children('Download offline translator.'),
              h.p
                .class('text-[15px] text-ink-muted leading-[1.4]')
                .children('Saved once on your phone. Works in airplane mode.'),
            ),
          h.div
            .class(
              'w-full p-4 rounded-[20px] bg-surface shadow-card flex items-center justify-between gap-3 onboard-rise onboard-delay-1',
            )
            .children(
              h.div
                .class('grid gap-0.5 min-w-0')
                .children(
                  h.span.class('text-[15px] font-semibold text-ink leading-[1.2]').children('Offline Translator'),
                  h.span
                    .class('text-[13px] text-ink-muted leading-[1.3]')
                    .children(
                      savedMb !== null
                        ? `${String(savedMb)} MB saved · ready to resume`
                        : '30 languages · Two-way Opus-MT · Instant on CPU',
                    ),
                ),
              h.span
                .class('text-[13px] font-medium text-ink-muted tabular-nums shrink-0')
                .children(TRANSLATOR_SIZE_LABEL),
            ),
          props.errorBanner !== null &&
            h.p
              .class('py-2.5 px-3.5 rounded-[14px] bg-danger-bg text-danger text-[13px] font-medium text-center')
              .attr('role', 'alert')
              .children(props.errorBanner),
        ),
      renderDownloadButton(h, {
        isDownloading,
        anyBusy,
        savedMb,
        progress,
        onDownload: props.handlers.onDownloadTranslator,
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
