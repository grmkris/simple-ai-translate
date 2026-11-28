import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { DEFAULT_LOCAL_LLM_ID, LOCAL_LLM_SPECS, isLocalLlmId, type LocalLlmId } from './chat/LocalLlmCatalog.ts'
import { checkIcon, copyIcon, downloadIcon, paperclipIcon, shareIcon } from './Icons.ts'
import type { SharePackId } from './share/ModelPacker.ts'
import type { NearbyRole, NearbySnapshot, QueuedShareFile, ReceivedShareFile } from './share/WebRtcShare.ts'
import { ui } from './ui.ts'

export interface NearbyPanelHandlers<Msg> {
  readonly onSelectMode: (mode: NearbyRole) => Msg
  readonly onTogglePack: (pack: SharePackId) => Msg
  readonly onPickShareFiles: (files: ReadonlyArray<File>) => Msg
  readonly onRemoveShareFile: (id: string) => Msg
  readonly onStartSend: Msg
  readonly onJoinCodeChange: (code: string) => Msg
  readonly onStartReceive: Msg
  readonly onCancel: Msg
  readonly onCopyCode: (code: string) => Msg
  readonly onTranslateReceivedFile: (id: string) => Msg
}

const formatBytes = (bytes: number): string => {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`
  if (bytes >= 1_024) return `${String(Math.round(bytes / 1_024))} KB`
  return `${String(bytes)} B`
}

const renderProgress = <Msg>(h: Html.H<Msg>, nearby: NearbySnapshot) =>
  h.div
    .class('grid gap-2 py-3 px-3.5 rounded-inner bg-surface-muted')
    .children(
      h.div
        .class('flex items-center justify-between gap-2 text-[13px]')
        .children(
          h.span
            .class('font-semibold text-ink truncate')
            .children(nearby.currentName.length > 0 ? nearby.currentName : 'Transferring over Wi-Fi…'),
          h.span
            .class('text-ink-muted tabular-nums shrink-0')
            .children(
              nearby.speedMbps > 0
                ? `${String(nearby.percent)}% · ${String(nearby.speedMbps)} MB/s`
                : `${String(nearby.percent)}%`,
            ),
        ),
      h.div
        .class('w-full h-1.5 rounded-full bg-surface overflow-clip')
        .children(
          h.div
            .class('h-full rounded-full bg-cobalt transition-[width] duration-150 ease-standard')
            .style({ width: `${String(Math.max(4, Math.min(100, nearby.percent)))}%` }),
        ),
      nearby.totalBytes > 0 &&
        h.span
          .class('text-[12px] text-ink-muted tabular-nums')
          .children(`${formatBytes(nearby.transferredBytes)} / ${formatBytes(nearby.totalBytes)}`),
    )

const renderPackOption = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly id: SharePackId
    readonly label: string
    readonly ready: boolean
    readonly selected: boolean
    readonly onToggle: Msg
  },
) =>
  Button(h, { props: { disabled: !props.ready }, onPress: props.onToggle })
    .key(props.id)
    .class(
      'inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border-0 text-[13px] font-medium cursor-pointer transition-[background-color,color,transform] duration-120 ease-standard active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed',
      props.selected && props.ready ? 'bg-cobalt-bg text-cobalt font-semibold' : 'bg-surface-muted text-ink',
    )
    .attr('aria-pressed', props.selected && props.ready ? 'true' : 'false')
    .children(
      props.selected && props.ready ? checkIcon(h) : h.span.class(props.ready ? ui.dotReady : ui.dotMuted),
      props.label,
    )

const renderQrCard = <Msg>(
  h: Html.H<Msg>,
  nearby: NearbySnapshot,
  copiedCode: boolean,
  onCopyCode: Msg,
  onCancel: Msg,
) =>
  h.div.class('grid gap-3 justify-items-center py-4 px-4 rounded-inner bg-surface-muted text-center').children(
    nearby.qrDataUrl.length > 0 &&
      h.img
        .class('size-[196px] rounded-[16px] bg-white p-2 shadow-control')
        .attr('src', nearby.qrDataUrl)
        .attr('alt', `QR code for share room ${nearby.code}`),
    h.div.class('grid gap-1').children(
      h.span.class('text-[12px] font-medium text-ink-muted').children('Scan with phone camera or enter code'),
      h.div.class('flex items-center justify-center gap-2').children(
        h.span.class('text-[24px] font-bold tracking-[0.18em] text-ink tabular-nums').children(nearby.code),
        Button(h, { onPress: onCopyCode })
          .class(ui.removePill)
          .attr('aria-label', 'Copy share code')
          .children(copiedCode ? checkIcon(h) : copyIcon(h), copiedCode ? 'Copied' : 'Copy'),
      ),
    ),
    h.span
      .class('text-[12px] text-ink-muted')
      .children(
        `${String(nearby.itemCount)} item${nearby.itemCount === 1 ? '' : 's'} · ${formatBytes(nearby.totalBytes)} · direct LAN Wi-Fi`,
      ),
    Button(h, { onPress: onCancel }).class(ui.removePill).children('Stop sharing'),
  )

const renderPackPickerSection = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly fastTranslateCached: boolean
    readonly cachedLocalLlms: ReadonlyArray<LocalLlmId>
    readonly whisperCached: boolean
    readonly hasVoices: boolean
    readonly selectedPacks: ReadonlyArray<SharePackId>
    readonly onTogglePack: (pack: SharePackId) => Msg
  },
) => {
  const llmOptions: ReadonlyArray<LocalLlmId> =
    props.cachedLocalLlms.length > 0 ? props.cachedLocalLlms : [DEFAULT_LOCAL_LLM_ID]
  return h.div.class(ui.sheetSection).children(
    h.span.class(ui.sheetSectionLabel).children('Offline models to beam'),
    h.div.class('flex flex-wrap gap-1.5').children(
      renderPackOption(h, {
        id: 'fast-translate',
        label: 'Fast Translator',
        ready: props.fastTranslateCached,
        selected: props.selectedPacks.includes('fast-translate'),
        onToggle: props.onTogglePack('fast-translate'),
      }),
      renderPackOption(h, {
        id: 'whisper',
        label: 'Whisper Base',
        ready: props.whisperCached,
        selected: props.selectedPacks.includes('whisper'),
        onToggle: props.onTogglePack('whisper'),
      }),
      renderPackOption(h, {
        id: 'voices',
        label: 'Voices',
        ready: props.hasVoices,
        selected: props.selectedPacks.includes('voices'),
        onToggle: props.onTogglePack('voices'),
      }),
      ...llmOptions.map((modelId) =>
        renderPackOption(h, {
          id: modelId,
          label: props.cachedLocalLlms.length > 0 ? LOCAL_LLM_SPECS[modelId].shortLabel : 'Smart AI',
          ready: props.cachedLocalLlms.includes(modelId),
          selected: props.selectedPacks.includes(modelId),
          onToggle: props.onTogglePack(modelId),
        }),
      ),
    ),
  )
}

const renderFilePickerSection = <Msg>(
  h: Html.H<Msg>,
  queuedFiles: ReadonlyArray<QueuedShareFile>,
  handlers: Pick<NearbyPanelHandlers<Msg>, 'onPickShareFiles' | 'onRemoveShareFile'>,
) =>
  h.div.class(ui.sheetSection).children(
    h.span.class(ui.sheetSectionLabel).children('Photos or files (AirDrop over Wi-Fi)'),
    h.div.class('flex flex-wrap items-center gap-1.5').children(
      h.label.class(ui.removePill).children(
        paperclipIcon(h),
        'Add photos / files',
        h.input
          .class('sr-only')
          .attr('type', 'file')
          .attr('multiple', '')
          .attr('aria-label', 'Pick photos or files to share')
          .on('change', ({ files }) =>
            files !== undefined && files.length > 0 ? handlers.onPickShareFiles([...files]) : undefined,
          ),
      ),
      ...queuedFiles.map((file) =>
        Button(h, { onPress: handlers.onRemoveShareFile(file.id) })
          .key(file.id)
          .class(ui.extraLangChip)
          .attr('aria-label', `Remove ${file.name}`)
          .children(`${file.name} (${formatBytes(file.size)}) ×`),
      ),
    ),
  )

const renderSendView = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nearby: NearbySnapshot
    readonly fastTranslateCached: boolean
    readonly cachedLocalLlms: ReadonlyArray<LocalLlmId>
    readonly whisperCached: boolean
    readonly hasVoices: boolean
    readonly selectedPacks: ReadonlyArray<SharePackId>
    readonly queuedFiles: ReadonlyArray<QueuedShareFile>
    readonly copiedCode: boolean
    readonly handlers: NearbyPanelHandlers<Msg>
  },
) => {
  const { nearby, handlers } = props
  if (nearby.role === 'send' && (nearby.phase === 'waiting' || nearby.phase === 'connecting')) {
    return renderQrCard(h, nearby, props.copiedCode, handlers.onCopyCode(nearby.code), handlers.onCancel)
  }
  if (nearby.role === 'send' && nearby.phase === 'transferring') {
    return h.div
      .class('grid gap-3')
      .children(
        renderProgress(h, nearby),
        Button(h, { onPress: handlers.onCancel }).class(ui.removePill).children('Cancel transfer'),
      )
  }

  const readySelectedPacks = props.selectedPacks.filter(
    (pack) =>
      (pack === 'fast-translate' && props.fastTranslateCached) ||
      (pack === 'whisper' && props.whisperCached) ||
      (pack === 'voices' && props.hasVoices) ||
      (isLocalLlmId(pack) && props.cachedLocalLlms.includes(pack)),
  )
  const canStart = readySelectedPacks.length > 0 || props.queuedFiles.length > 0

  return h.div.class('grid gap-3.5').children(
    renderPackPickerSection(h, {
      fastTranslateCached: props.fastTranslateCached,
      cachedLocalLlms: props.cachedLocalLlms,
      whisperCached: props.whisperCached,
      hasVoices: props.hasVoices,
      selectedPacks: props.selectedPacks,
      onTogglePack: handlers.onTogglePack,
    }),
    renderFilePickerSection(h, props.queuedFiles, handlers),
    nearby.role === 'send' &&
      nearby.phase === 'done' &&
      h.div
        .class('flex items-center gap-2 py-2.5 px-3 rounded-inner bg-live-bg text-live text-[13px] font-semibold')
        .children(checkIcon(h), 'Sent directly over Wi-Fi!'),
    Button(h, { props: { disabled: !canStart || nearby.phase === 'creating' }, onPress: handlers.onStartSend })
      .class(ui.primaryPill, 'justify-center min-h-[42px]')
      .children(shareIcon(h), nearby.phase === 'creating' ? 'Preparing QR…' : 'Create QR code'),
  )
}

const renderReceivedFileRow = <Msg>(h: Html.H<Msg>, file: ReceivedShareFile, onTranslate: Msg) =>
  h.div
    .key(file.id)
    .class(ui.modelRow)
    .children(
      h.div
        .class('flex items-center gap-2.5 min-w-0 flex-1')
        .children(
          file.isImage &&
            h.img
              .class('size-11 rounded-[10px] object-cover shrink-0 outline-1 outline-image-outline')
              .attr('src', file.objectUrl)
              .attr('alt', file.name),
          h.div
            .class('grid gap-0.5 min-w-0')
            .children(
              h.span.class('text-[14px] font-semibold text-ink truncate').children(file.name),
              h.span.class(ui.modelMeta).children(formatBytes(file.size)),
            ),
        ),
      h.div
        .class('flex items-center gap-1.5 shrink-0')
        .children(
          file.isImage &&
            Button(h, { onPress: onTranslate })
              .class(ui.statusPillButton)
              .attr('aria-label', `Translate ${file.name}`)
              .children('Translate'),
          h.a
            .class(ui.removePill, 'no-underline')
            .attr('href', file.objectUrl)
            .attr('download', file.name)
            .children(downloadIcon(h), 'Save'),
        ),
    )

const renderReceiveView = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly nearby: NearbySnapshot
    readonly joinCode: string
    readonly handlers: NearbyPanelHandlers<Msg>
  },
) => {
  const { nearby, handlers } = props
  const busy = nearby.role === 'receive' && (nearby.phase === 'connecting' || nearby.phase === 'transferring')
  return h.div.class('grid gap-3.5').children(
    h.div.class('flex items-center gap-2').children(
      h.input
        .class(
          'flex-1 min-w-0 min-h-[44px] px-3.5 rounded-inner border-0 bg-surface-muted text-[16px] font-semibold tracking-[0.14em] uppercase text-ink outline-none',
        )
        .attr('type', 'text')
        .attr('maxlength', '6')
        .attr('placeholder', '6-CHAR CODE')
        .attr('aria-label', 'Nearby share code')
        .value(props.joinCode)
        .on('input', ({ value }) => handlers.onJoinCodeChange(value.toUpperCase())),
      Button(h, { props: { disabled: busy || props.joinCode.trim().length < 6 }, onPress: handlers.onStartReceive })
        .class(ui.primaryPill, 'min-h-[44px] px-4')
        .children(busy ? 'Connecting…' : 'Receive'),
    ),
    nearby.role === 'receive' && nearby.phase === 'transferring' && renderProgress(h, nearby),
    nearby.installedModels &&
      h.div
        .class('flex items-center gap-2 py-2.5 px-3 rounded-inner bg-live-bg text-live text-[13px] font-semibold')
        .children(checkIcon(h), 'Offline models installed and ready!'),
    nearby.receivedFiles.length > 0 &&
      h.div
        .class(ui.sheetSection)
        .children(
          h.span.class(ui.sheetSectionLabel).children('Received files'),
          h.div
            .class('grid gap-2')
            .children(
              ...nearby.receivedFiles.map((file) =>
                renderReceivedFileRow(h, file, handlers.onTranslateReceivedFile(file.id)),
              ),
            ),
        ),
  )
}

const modePillClass = (active: boolean) =>
  `inline-flex items-center justify-center min-h-[32px] px-3 rounded-full border-0 text-[13px] font-semibold cursor-pointer transition-[background-color,color] duration-120 ease-standard ${
    active ? 'bg-surface text-ink shadow-control' : 'bg-transparent text-ink-muted hover:text-ink'
  }`

export const renderNearbyContent = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly mode: NearbyRole
    readonly nearby: NearbySnapshot
    readonly fastTranslateCached: boolean
    readonly cachedLocalLlms: ReadonlyArray<LocalLlmId>
    readonly whisperCached: boolean
    readonly hasVoices: boolean
    readonly selectedPacks: ReadonlyArray<SharePackId>
    readonly queuedFiles: ReadonlyArray<QueuedShareFile>
    readonly joinCode: string
    readonly copiedCode: boolean
    readonly handlers: NearbyPanelHandlers<Msg>
  },
) =>
  h.div.class('grid gap-4').children(
    h.div.class('grid grid-cols-2 p-1 rounded-full bg-surface-muted').children(
      Button(h, { onPress: props.handlers.onSelectMode('send') })
        .class(modePillClass(props.mode === 'send'))
        .children('Send'),
      Button(h, { onPress: props.handlers.onSelectMode('receive') })
        .class(modePillClass(props.mode === 'receive'))
        .children('Receive'),
    ),
    props.nearby.error !== null &&
      h.div
        .class('py-2.5 px-3 rounded-inner bg-danger-bg text-danger text-[13px] font-medium')
        .children(props.nearby.error),
    props.mode === 'send'
      ? renderSendView(h, props)
      : renderReceiveView(h, { nearby: props.nearby, joinCode: props.joinCode, handlers: props.handlers }),
  )
