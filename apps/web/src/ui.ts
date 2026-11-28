import type { Component, View } from '@effect/ui'
import { Drawer } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import type { LanguageCode } from '@simple-ai-translate/protocol'

export type DrawerParts = Component.Headless.Parts<typeof Drawer>

const MIC_DOT_TONES = ['bg-cobalt', 'bg-live', 'bg-amber', 'bg-rose'] as const

export const micDotClass = (code: LanguageCode, activeLanguages: ReadonlyArray<LanguageCode>): string => {
  const index = activeLanguages.indexOf(code)
  const tone = MIC_DOT_TONES[(index >= 0 ? index : 0) % MIC_DOT_TONES.length] ?? 'bg-cobalt'
  return `inline-block size-[7px] rounded-full shrink-0 ${tone}`
}

export const ui = {
  touchControl:
    'touch-hit border-0 rounded-full text-ink cursor-pointer shrink-0 transition-[background-color,transform] duration-120 ease-standard active:scale-[0.96] hover:bg-surface-hover',
  modelsTrigger: 'glass-pill relative inline-flex items-center justify-center size-[38px] text-ink shadow-control',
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
  sheetHeader: 'flex items-start justify-between gap-3',
  sheetTitleGroup: 'grid gap-1',
  sheetTitle: 'text-[17px] font-bold tracking-[-0.02em]',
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

export const renderDrawerHeader = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  props: {
    readonly title: string
    readonly subtitle?: string
  },
) =>
  h.div
    .class('grid gap-2')
    .children(
      h.div.class('drawer-grabber').attr('aria-hidden', 'true'),
      h.div
        .class(ui.sheetHeader)
        .children(
          h.div
            .class(ui.sheetTitleGroup)
            .children(
              drawer.title(h.h2.class(ui.sheetTitle)).children(props.title),
              props.subtitle !== undefined && drawer.description(h.p.class(ui.sheetSubtitle)).children(props.subtitle),
            ),
        ),
    )

export const renderDrawerSheet = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly key: string
    readonly open: boolean
    readonly title: string
    readonly subtitle?: string
    readonly wide?: boolean
    readonly onClose: Msg
    readonly pinned?: (drawer: DrawerParts) => View.Content<Msg>
    readonly body: (drawer: DrawerParts) => View.Content<Msg>
  },
) =>
  Drawer(h, {
    key: props.key,
    props: { open: props.open, modal: 'trap-focus', swipeDirection: 'down', virtualKeyboard: true },
    onEmit: {
      RequestedClose: () => props.onClose,
      RequestedOpen: () => undefined,
      Settled: () => undefined,
      Snapped: () => undefined,
    },
    view: (drawer) =>
      h.div
        .class('contents')
        .children(
          drawer
            .portal(h.dialog.class('drawer-portal'))
            ?.children(
              drawer.backdrop(h.div.class('drawer-backdrop')),
              drawer
                .viewport(h.div.class('drawer-viewport'))
                .children(
                  drawer
                    .popup(
                      h.div.class(
                        'drawer-popup',
                        props.wide === true && 'drawer-popup-wide',
                        props.pinned !== undefined && 'drawer-popup-pinned',
                      ),
                    )
                    .children(
                      renderDrawerHeader(h, drawer, props),
                      props.pinned !== undefined && props.pinned(drawer),
                      drawer.content(h.div.class('drawer-scroll')).children(props.body(drawer)),
                    ),
                ),
            ),
        ),
  })
