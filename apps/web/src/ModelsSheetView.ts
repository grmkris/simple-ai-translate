import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import type { OfflinePackKind } from './AppModel.ts'
import { checkIcon, downloadIcon, trashIcon } from './Icons.ts'
import { ui } from './ui.ts'
import { formatDownloadTelemetry, type DownloadProgress } from './workers/webgpu.ts'

export interface ModelsPanelHandlers<Msg> {
  readonly onDownloadPack: (pack: OfflinePackKind) => Msg
  readonly onRemovePack: (pack: OfflinePackKind) => Msg
}

const progressLabel = (isBusy: boolean, progress: DownloadProgress | null): string => {
  if (!isBusy) return 'Download'
  if (progress !== null && progress.phase === 'preparing') return 'Preparing…'
  return progress !== null && progress.percent > 0 ? `${String(progress.percent)}%` : 'Downloading…'
}

const renderProgressBar = <Msg>(h: Html.H<Msg>, isBusy: boolean, progress: DownloadProgress | null) =>
  isBusy &&
  progress !== null &&
  h.div
    .class('w-full grid gap-1.5 pt-1')
    .children(
      h.div
        .class('w-full h-1.5 rounded-full bg-surface overflow-clip')
        .children(
          h.div
            .class('h-full w-full origin-left rounded-full bg-cobalt transition-transform duration-180 linear')
            .style({ transform: `scaleX(${String(Math.max(0.04, Math.min(1, progress.percent / 100)))})` }),
        ),
      h.span.class('text-[12px] text-ink-muted tabular-nums').children(formatDownloadTelemetry(progress)),
    )

const renderPackRow = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly title: string
    readonly subtitle: string
    readonly isCached: boolean
    readonly isBusy: boolean
    readonly anyBusy: boolean
    readonly downloadProgress: DownloadProgress | null
    readonly downloadAriaLabel: string
    readonly removeAriaLabel: string
    readonly onDownload: Msg
    readonly onRemove: Msg
  },
) =>
  h.div.class(ui.modelRow).children(
    h.div
      .class(ui.modelInfo)
      .children(
        h.div
          .class('flex items-center flex-wrap gap-1.5 min-w-0')
          .children(
            h.span.class(props.isCached ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
            h.span.class(ui.modelName).children(props.title),
          ),
        h.span.class(ui.modelMeta).children(props.subtitle),
      ),
    h.div.class('flex items-center gap-1.5 shrink-0').children(
      props.isCached
        ? [
            h.span.class(ui.statusPillLive).children(checkIcon(h), 'Loaded'),
            Button(h, { props: { disabled: props.anyBusy }, onPress: props.onRemove })
              .class(ui.removePill)
              .attr('aria-label', props.removeAriaLabel)
              .children(trashIcon(h), 'Remove'),
          ]
        : Button(h, { props: { disabled: props.anyBusy }, onPress: props.onDownload })
            .class(ui.primaryPill)
            .attr('aria-label', props.downloadAriaLabel)
            .children(downloadIcon(h), progressLabel(props.isBusy, props.downloadProgress)),
    ),
    renderProgressBar(h, props.isBusy, props.downloadProgress),
  )

export const renderModelsContent = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly translatorCached: boolean
    readonly whisperCached: boolean
    readonly busyModelId: string | null
    readonly downloadProgress: DownloadProgress | null
    readonly handlers: ModelsPanelHandlers<Msg>
  },
) => {
  const anyBusy = props.busyModelId !== null
  return h.div.class('grid gap-4').children(
    h.div.class(ui.sheetSection).children(
      h.span.class(ui.sheetSectionLabel).children('Offline translation'),
      renderPackRow(h, {
        title: 'Offline Translator (30 languages)',
        subtitle: '~225 MB · Two-way Opus-MT, runs locally on CPU',
        isCached: props.translatorCached,
        isBusy: props.busyModelId === 'pack:translator',
        anyBusy,
        downloadProgress: props.busyModelId === 'pack:translator' ? props.downloadProgress : null,
        downloadAriaLabel: 'Download offline translator',
        removeAriaLabel: 'Remove offline translator',
        onDownload: props.handlers.onDownloadPack('translator'),
        onRemove: props.handlers.onRemovePack('translator'),
      }),
    ),
    h.div.class(ui.sheetSection).children(
      h.span.class(ui.sheetSectionLabel).children('Offline voice input'),
      renderPackRow(h, {
        title: 'Whisper Base (Multilingual)',
        subtitle: '~78 MB · Reliable offline speech-to-text across 99 languages',
        isCached: props.whisperCached,
        isBusy: props.busyModelId === 'pack:whisper',
        anyBusy,
        downloadProgress: props.busyModelId === 'pack:whisper' ? props.downloadProgress : null,
        downloadAriaLabel: 'Download Whisper Base',
        removeAriaLabel: 'Remove Whisper Base',
        onDownload: props.handlers.onDownloadPack('whisper'),
        onRemove: props.handlers.onRemovePack('whisper'),
      }),
    ),
    h.p
      .class('text-[12.5px] text-ink-muted leading-[1.45] px-0.5')
      .children('Spoken replies use your device’s built-in voices (0 MB).'),
  )
}
