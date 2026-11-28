import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, SUPPORTED_LANGUAGES, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import type { OfflinePackKind } from './AppModel.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { LOCAL_LLM_IDS, LOCAL_LLM_SPECS, resolveActiveLocalLlm, type LocalLlmId } from './chat/LocalLlmCatalog.ts'
import { checkIcon, downloadIcon, trashIcon } from './Icons.ts'
import { ui } from './ui.ts'
import { formatDownloadTelemetry, type DownloadProgress } from './workers/webgpu.ts'

export interface ModelsPanelHandlers<Msg> {
  readonly onDownloadVoice: (language: LanguageCode) => Msg
  readonly onRemoveVoice: (language: LanguageCode) => Msg
  readonly onDownloadPack: (pack: OfflinePackKind) => Msg
  readonly onRemovePack: (pack: OfflinePackKind) => Msg
  readonly onSelectLocalLlm: (modelId: LocalLlmId) => Msg
  readonly onDownloadTripPack: Msg
  readonly onEnableLocalAi: Msg
}

const WHISPER_SIZE_MB = 75
const FAST_TRANSLATE_SIZE_MB = 106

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

const renderDownloadablePackRow = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly key?: string
    readonly title: string
    readonly badge?: string
    readonly nativeName?: string
    readonly subtitle: string
    readonly isCached: boolean
    readonly isActive?: boolean
    readonly isBusy: boolean
    readonly anyBusy: boolean
    readonly downloadProgress: DownloadProgress | null
    readonly downloadAriaLabel: string
    readonly removeAriaLabel: string
    readonly onSelect?: Msg
    readonly selectAriaLabel?: string
    readonly onDownload: Msg
    readonly onRemove: Msg
  },
) => {
  const base = h.div.class(ui.modelRow)
  const row = props.key !== undefined ? base.key(props.key) : base
  const showUseButton = props.isCached && props.onSelect !== undefined && props.isActive !== true
  return row.children(
    h.div
      .class(ui.modelInfo)
      .children(
        h.div
          .class('flex items-center flex-wrap gap-1.5 min-w-0')
          .children(
            h.span.class(props.isCached ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
            h.span.class(ui.modelName).children(props.title),
            props.badge !== undefined &&
              h.span
                .class('px-1.5 py-0.5 rounded-full bg-surface text-[11px] font-semibold text-ink-muted')
                .children(props.badge),
            props.nativeName !== undefined &&
              props.nativeName !== props.title &&
              h.span.class('text-[13px] text-ink-muted font-medium').children(props.nativeName),
          ),
        h.span.class(ui.modelMeta).children(props.subtitle),
      ),
    h.div.class('flex items-center gap-1.5 shrink-0').children(
      props.isCached
        ? [
            showUseButton && props.onSelect !== undefined
              ? Button(h, { props: { disabled: props.anyBusy }, onPress: props.onSelect })
                  .class(ui.statusPillButton)
                  .attr('aria-label', props.selectAriaLabel ?? `Use ${props.title}`)
                  .children('Use')
              : h.span.class(ui.statusPillLive).children(checkIcon(h), props.isActive === true ? 'Active' : 'Loaded'),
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
}

const renderVoiceRow = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly code: LanguageCode
    readonly isCached: boolean
    readonly busyModelId: string | null
    readonly onDownload: Msg
    readonly onRemove: Msg
  },
) => {
  const info = LANGUAGES[props.code]
  const pack = localVoicePackOf(props.code)
  if (pack !== undefined) {
    return renderDownloadablePackRow(h, {
      key: props.code,
      title: info.label,
      nativeName: info.nativeName,
      subtitle: `${pack.label}, ${String(pack.sizeMb)} MB`,
      isCached: props.isCached,
      isBusy: props.busyModelId === `voice:${props.code}` || props.busyModelId === 'pack:trip',
      anyBusy: props.busyModelId !== null,
      downloadProgress: null,
      downloadAriaLabel: `Download ${info.label} voice`,
      removeAriaLabel: `Remove ${info.label} voice`,
      onDownload: props.onDownload,
      onRemove: props.onRemove,
    })
  }
  return h.div
    .class(ui.modelRow)
    .key(props.code)
    .children(
      h.div
        .class(ui.modelInfo)
        .children(
          h.div
            .class('flex items-center flex-nowrap gap-1.5 min-w-0')
            .children(
              h.span.class(ui.dotMuted).attr('aria-hidden', 'true'),
              h.span.class(ui.modelName).children(info.label),
              info.nativeName !== info.label &&
                h.span.class('text-[13px] text-ink-muted font-medium').children(info.nativeName),
            ),
          h.span.class(ui.modelMeta).children('Device OS voice, 0 MB'),
        ),
      h.span.class(ui.statusPillMuted).children('OS voice'),
    )
}

const renderTranslatorRows = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly localStatus: LocalAiStatus
    readonly fastTranslateCached: boolean
    readonly busyModelId: string | null
    readonly downloadProgress: DownloadProgress | null
    readonly onEnableLocalAi: Msg
    readonly onDownloadPack: (pack: OfflinePackKind) => Msg
    readonly onRemovePack: (pack: OfflinePackKind) => Msg
  },
) =>
  h.div.class('grid gap-2').children(
    renderDownloadablePackRow(h, {
      title: 'Fast Translator (29 languages)',
      subtitle: `~${String(FAST_TRANSLATE_SIZE_MB)} MB, instant direct translation on iOS, Android & Desktop`,
      isCached: props.fastTranslateCached,
      isBusy: props.busyModelId === 'pack:fast-translate' || props.busyModelId === 'pack:trip',
      anyBusy: props.busyModelId !== null,
      downloadProgress: props.busyModelId === 'pack:fast-translate' ? props.downloadProgress : null,
      downloadAriaLabel: 'Download fast offline translator',
      removeAriaLabel: 'Remove fast offline translator',
      onDownload: props.onDownloadPack('fast-translate'),
      onRemove: props.onRemovePack('fast-translate'),
    }),
    props.localStatus !== 'unavailable' &&
      h.div
        .class(ui.modelRow)
        .children(
          h.div
            .class(ui.modelInfo)
            .children(
              h.div
                .class('flex items-center flex-nowrap gap-1.5 min-w-0')
                .children(
                  h.span.class(props.localStatus === 'ready' ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
                  h.span.class(ui.modelName).children('Chrome built-in AI'),
                ),
              h.span.class(ui.modelMeta).children('0 MB browser-native Gemini Nano & Translator'),
            ),
          h.div
            .class('flex items-center gap-1.5 shrink-0')
            .children(
              props.localStatus === 'ready'
                ? h.span.class(ui.statusPillLive).children(checkIcon(h), 'Ready')
                : props.localStatus === 'downloadable'
                  ? Button(h, { onPress: props.onEnableLocalAi }).class(ui.statusPillButton).children('Enable')
                  : h.span.class(ui.statusPillLive).children('Downloading…'),
            ),
        ),
  )

const renderLocalLlmRows = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly cachedLocalLlms: ReadonlyArray<LocalLlmId>
    readonly selectedLocalLlm: LocalLlmId
    readonly busyModelId: string | null
    readonly downloadProgress: DownloadProgress | null
    readonly onDownloadPack: (pack: OfflinePackKind) => Msg
    readonly onRemovePack: (pack: OfflinePackKind) => Msg
    readonly onSelectLocalLlm: (modelId: LocalLlmId) => Msg
  },
) => {
  const activeId = resolveActiveLocalLlm(props.selectedLocalLlm, props.cachedLocalLlms)
  return h.div.class('grid gap-2').children(
    ...LOCAL_LLM_IDS.map((modelId) => {
      const spec = LOCAL_LLM_SPECS[modelId]
      const busyKey = `pack:${modelId}`
      return renderDownloadablePackRow(h, {
        key: modelId,
        title: spec.label,
        badge: spec.tier,
        subtitle: spec.subtitle,
        isCached: props.cachedLocalLlms.includes(modelId),
        isActive: activeId === modelId,
        isBusy: props.busyModelId === busyKey,
        anyBusy: props.busyModelId !== null,
        downloadProgress: props.busyModelId === busyKey ? props.downloadProgress : null,
        downloadAriaLabel: `Download ${spec.label}`,
        removeAriaLabel: `Remove ${spec.label}`,
        selectAriaLabel: `Use ${spec.label}`,
        onSelect: props.onSelectLocalLlm(modelId),
        onDownload: props.onDownloadPack(modelId),
        onRemove: props.onRemovePack(modelId),
      })
    }),
  )
}

const renderTripPackBanner = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly missingCount: number
    readonly missingMb: number
    readonly busyModelId: string | null
    readonly onDownloadTripPack: Msg
  },
) =>
  props.missingCount > 0 &&
  h.div.class('flex flex-wrap items-center justify-between gap-3 py-3 px-3.5 rounded-inner bg-cobalt-bg').children(
    h.div
      .class('grid gap-1 min-w-0')
      .children(
        h.span.class('text-[14px] font-semibold text-cobalt').children('Pre-download active pack'),
        h.span
          .class(ui.modelMeta)
          .children(
            `${String(props.missingCount)} model${props.missingCount === 1 ? '' : 's'}, ~${String(props.missingMb)} MB total`,
          ),
      ),
    Button(h, { props: { disabled: props.busyModelId !== null }, onPress: props.onDownloadTripPack })
      .class(ui.primaryPill)
      .children(downloadIcon(h), props.busyModelId === 'pack:trip' ? 'Downloading…' : 'Download all'),
  )

const renderVoiceSections = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly whisperCached: boolean
    readonly busyModelId: string | null
    readonly downloadProgress: DownloadProgress | null
    readonly handlers: ModelsPanelHandlers<Msg>
  },
) => [
  h.div.class(ui.sheetSection).children(
    h.span.class(ui.sheetSectionLabel).children('Voice input (Speech-to-Text)'),
    renderDownloadablePackRow(h, {
      title: 'Whisper Base (Multilingual)',
      subtitle: `~${String(WHISPER_SIZE_MB)} MB, offline hold-to-talk for all ${String(SUPPORTED_LANGUAGES.length)} languages`,
      isCached: props.whisperCached,
      isBusy: props.busyModelId === 'pack:whisper' || props.busyModelId === 'pack:trip',
      anyBusy: props.busyModelId !== null,
      downloadProgress: props.busyModelId === 'pack:whisper' ? props.downloadProgress : null,
      downloadAriaLabel: 'Download Whisper voice input',
      removeAriaLabel: 'Remove Whisper voice input',
      onDownload: props.handlers.onDownloadPack('whisper'),
      onRemove: props.handlers.onRemovePack('whisper'),
    }),
  ),
  h.div.class(ui.sheetSection).children(
    h.span.class(ui.sheetSectionLabel).children('Voice output (Text-to-Speech)'),
    h.div.class('grid gap-2').children(
      ...props.activeLanguages.map((code) =>
        renderVoiceRow(h, {
          code,
          isCached: props.cachedVoices.includes(code),
          busyModelId: props.busyModelId,
          onDownload: props.handlers.onDownloadVoice(code),
          onRemove: props.handlers.onRemoveVoice(code),
        }),
      ),
    ),
  ),
]

export const renderModelsContent = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly whisperCached: boolean
    readonly fastTranslateCached: boolean
    readonly cachedLocalLlms: ReadonlyArray<LocalLlmId>
    readonly selectedLocalLlm: LocalLlmId
    readonly localStatus: LocalAiStatus
    readonly busyModelId: string | null
    readonly downloadProgress: DownloadProgress | null
    readonly handlers: ModelsPanelHandlers<Msg>
  },
) => {
  const missingVoicePacks = props.activeLanguages.filter(
    (code) => localVoicePackOf(code) !== undefined && !props.cachedVoices.includes(code),
  )
  const missingMb =
    missingVoicePacks.reduce((sum, code) => sum + (localVoicePackOf(code)?.sizeMb ?? 0), 0) +
    (props.whisperCached ? 0 : WHISPER_SIZE_MB) +
    (props.fastTranslateCached ? 0 : FAST_TRANSLATE_SIZE_MB)
  const missingCount = missingVoicePacks.length + (props.whisperCached ? 0 : 1) + (props.fastTranslateCached ? 0 : 1)

  return h.div.class('grid gap-4').children(
    renderTripPackBanner(h, {
      missingCount,
      missingMb,
      busyModelId: props.busyModelId,
      onDownloadTripPack: props.handlers.onDownloadTripPack,
    }),
    h.div.class(ui.sheetSection).children(
      h.span.class(ui.sheetSectionLabel).children('Offline translator'),
      renderTranslatorRows(h, {
        localStatus: props.localStatus,
        fastTranslateCached: props.fastTranslateCached,
        busyModelId: props.busyModelId,
        downloadProgress: props.downloadProgress,
        onEnableLocalAi: props.handlers.onEnableLocalAi,
        onDownloadPack: props.handlers.onDownloadPack,
        onRemovePack: props.handlers.onRemovePack,
      }),
    ),
    h.div.class(ui.sheetSection).children(
      h.span.class(ui.sheetSectionLabel).children('Smart Drafting AI (Gemma & Qwen)'),
      renderLocalLlmRows(h, {
        cachedLocalLlms: props.cachedLocalLlms,
        selectedLocalLlm: props.selectedLocalLlm,
        busyModelId: props.busyModelId,
        downloadProgress: props.downloadProgress,
        onDownloadPack: props.handlers.onDownloadPack,
        onRemovePack: props.handlers.onRemovePack,
        onSelectLocalLlm: props.handlers.onSelectLocalLlm,
      }),
    ),
    ...renderVoiceSections(h, props),
  )
}
