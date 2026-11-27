import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'

export const ui = {
  touchControl:
    'touch-hit border-0 rounded-full text-ink cursor-pointer shrink-0 transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover',
  modelsTrigger:
    'inline-flex items-center gap-1.5 min-h-[34px] px-3 bg-surface text-[13px] font-semibold tabular-nums whitespace-nowrap shadow-control',
  ghostButton:
    'inline-flex items-center justify-center min-h-[34px] px-3 text-[13px] font-semibold whitespace-nowrap bg-surface-muted',
  statusPillLive:
    'inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-full text-[13px] font-semibold bg-live-bg text-live border-0 whitespace-nowrap',
  statusPillMuted:
    'inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-full text-[13px] font-medium bg-surface-muted text-ink-muted border-0 whitespace-nowrap',
  statusPillButton:
    'touch-hit inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full text-[13px] font-semibold whitespace-nowrap bg-cobalt-bg text-cobalt border-0 cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-cobalt-hover',
  speakAction:
    'inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-[14px] font-semibold bg-cobalt-bg text-cobalt border-0 rounded-full cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-cobalt-hover',
  secondaryAction:
    'inline-flex items-center gap-1.5 min-h-[40px] px-3 text-[14px] font-medium bg-surface-muted text-ink border-0 rounded-full cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover',
  extraLangChip:
    'inline-flex items-center gap-1.5 min-h-[28px] px-2.5 rounded-full border-0 bg-surface shadow-control text-ink text-[13px] font-medium cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover',
  sheetOverlay:
    'fixed inset-0 bg-backdrop backdrop-blur-sm grid place-items-center max-[520px]:content-end p-4 max-[520px]:p-2.5 z-50',
  sheetCard:
    'w-full max-w-[540px] max-h-[86dvh] overflow-y-auto p-5 rounded-composer bg-surface shadow-composer grid gap-4',
  sheetHeader: 'flex items-start justify-between gap-3',
  sheetTitleGroup: 'grid gap-1',
  sheetTitle: 'text-[16px] font-bold tracking-[-0.02em]',
  sheetSubtitle: 'text-[13px] text-ink-muted leading-[1.4]',
  sheetSection: 'grid gap-2',
  sheetSectionLabel: 'text-[13px] font-semibold text-ink-muted',
  modelRow: 'flex flex-wrap items-center justify-between gap-2 py-[11px] px-3 rounded-inner bg-surface-muted',
  modelInfo: 'grid gap-1 min-w-0 flex-[1_1_150px]',
  modelName: 'text-[14px] font-semibold text-ink min-w-0',
  modelMeta: 'text-[13px] text-ink-muted tabular-nums',
  primaryPill:
    'inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border-0 bg-accent text-on-accent text-[13px] font-semibold cursor-pointer transition-[background-color,opacity,transform] duration-120 ease-standard active:scale-[0.96] disabled:opacity-45 disabled:cursor-not-allowed hover:not-disabled:bg-accent-hover',
  removePill:
    'inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-full border-0 bg-surface shadow-control text-ink-muted text-[13px] font-medium cursor-pointer transition-[background-color,color,transform] duration-120 ease-standard active:scale-[0.96] disabled:opacity-45 disabled:cursor-not-allowed hover:not-disabled:bg-surface-hover hover:not-disabled:text-ink',
  dotReady: 'inline-block size-[7px] rounded-full bg-live shrink-0',
  dotMuted: 'inline-block size-[7px] rounded-full bg-transparent border-[1.5px] border-ink-muted opacity-55 shrink-0',
  thumbGrid: 'flex flex-wrap gap-2',
  thumbWrap: 'relative size-[68px] rounded-inner overflow-clip outline-1 outline-image-outline -outline-offset-1',
  thumbImage: 'block size-full object-cover',
  pronunciationStrip:
    'py-[9px] px-3 rounded-chip bg-phonetic-bg text-[14px] text-ink-muted leading-[1.45] wrap-anywhere',
  sourceMeta: 'text-[13px] font-semibold text-ink-muted',
  actionGroup: 'flex flex-wrap items-center gap-2',
} as const

export const renderSheetHeader = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly title: string
    readonly subtitle: string
    readonly closeLabel: string
    readonly onClose: Msg
  },
) =>
  h.div
    .class(ui.sheetHeader)
    .children(
      h.div
        .class(ui.sheetTitleGroup)
        .children(
          h.h2.class(ui.sheetTitle).children(props.title),
          h.p.class(ui.sheetSubtitle).children(props.subtitle),
        ),
      Button(h, { onPress: props.onClose }).class(ui.touchControl, ui.ghostButton).children(props.closeLabel),
    )
