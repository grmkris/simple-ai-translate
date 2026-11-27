import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import { checkIcon, downloadIcon, trashIcon } from './Icons.ts'
import { renderSheetHeader, ui } from './ui.ts'

export interface ModelsSheetHandlers<Msg> {
  readonly onClose: Msg
  readonly onDownloadVoice: (language: LanguageCode) => Msg
  readonly onRemoveVoice: (language: LanguageCode) => Msg
  readonly onDownloadWhisper: Msg
  readonly onRemoveWhisper: Msg
  readonly onDownloadTripPack: Msg
  readonly onEnableLocalAi: Msg
}

const WHISPER_SIZE_MB = 200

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
  const isBusy = props.busyModelId === `voice:${props.code}` || props.busyModelId === 'pack:trip'
  const anyBusy = props.busyModelId !== null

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
              h.span.class(props.isCached ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
              h.span.class(ui.modelName).children(info.label),
              info.nativeName !== info.label &&
                h.span.class('text-[13px] text-ink-muted font-medium').children(info.nativeName),
            ),
          h.span
            .class(ui.modelMeta)
            .children(pack !== undefined ? `${pack.label}, ${String(pack.sizeMb)} MB` : 'Device OS voice, 0 MB'),
        ),
      h.div.class('flex items-center gap-1.5 shrink-0').children(
        pack === undefined
          ? h.span.class(ui.statusPillMuted).children('OS voice')
          : props.isCached
            ? [
                h.span.class(ui.statusPillLive).children(checkIcon(h), 'Loaded'),
                Button(h, { props: { disabled: anyBusy }, onPress: props.onRemove })
                  .class(ui.removePill)
                  .attr('aria-label', `Remove ${info.label} voice`)
                  .children(trashIcon(h), 'Remove'),
              ]
            : Button(h, { props: { disabled: anyBusy }, onPress: props.onDownload })
                .class(ui.primaryPill)
                .attr('aria-label', `Download ${info.label} voice`)
                .children(downloadIcon(h), isBusy ? 'Downloading…' : 'Download'),
      ),
    )
}

const renderWhisperRow = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly whisperCached: boolean
    readonly busyModelId: string | null
    readonly onDownload: Msg
    readonly onRemove: Msg
  },
) => {
  const isBusy = props.busyModelId === 'stt:whisper' || props.busyModelId === 'pack:trip'
  const anyBusy = props.busyModelId !== null
  return h.div.class(ui.modelRow).children(
    h.div
      .class(ui.modelInfo)
      .children(
        h.div
          .class('flex items-center flex-nowrap gap-1.5 min-w-0')
          .children(
            h.span.class(props.whisperCached ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
            h.span.class(ui.modelName).children('Whisper Small (Multilingual)'),
          ),
        h.span
          .class(ui.modelMeta)
          .children(`~${String(WHISPER_SIZE_MB)} MB, offline hold-to-talk for all 18 languages`),
      ),
    h.div.class('flex items-center gap-1.5 shrink-0').children(
      props.whisperCached
        ? [
            h.span.class(ui.statusPillLive).children(checkIcon(h), 'Loaded'),
            Button(h, { props: { disabled: anyBusy }, onPress: props.onRemove })
              .class(ui.removePill)
              .attr('aria-label', 'Remove Whisper voice input')
              .children(trashIcon(h), 'Remove'),
          ]
        : Button(h, { props: { disabled: anyBusy }, onPress: props.onDownload })
            .class(ui.primaryPill)
            .attr('aria-label', 'Download Whisper voice input')
            .children(downloadIcon(h), isBusy ? 'Downloading…' : 'Download'),
    ),
  )
}

const renderLlmRows = <Msg>(h: Html.H<Msg>, localStatus: LocalAiStatus, onEnableLocalAi: Msg) =>
  h.div
    .class('grid gap-2')
    .children(
      h.div
        .class(ui.modelRow)
        .children(
          h.div
            .class(ui.modelInfo)
            .children(
              h.div
                .class('flex items-center flex-nowrap gap-1.5 min-w-0')
                .children(
                  h.span.class(localStatus === 'ready' ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
                  h.span.class(ui.modelName).children('Chrome On-device AI'),
                ),
              h.span.class(ui.modelMeta).children('Built-in browser Gemini Nano translator'),
            ),
          h.div
            .class('flex items-center gap-1.5 shrink-0')
            .children(
              localStatus === 'ready'
                ? h.span.class(ui.statusPillLive).children(checkIcon(h), 'Ready')
                : localStatus === 'downloadable'
                  ? Button(h, { onPress: onEnableLocalAi }).class(ui.statusPillButton).children('Enable')
                  : localStatus === 'downloading'
                    ? h.span.class(ui.statusPillLive).children('Downloading…')
                    : h.span.class(ui.statusPillMuted).children('Unavailable'),
            ),
        ),
      h.div
        .class(ui.modelRow)
        .children(
          h.div
            .class(ui.modelInfo)
            .children(
              h.div
                .class('flex items-center flex-nowrap gap-1.5 min-w-0')
                .children(
                  h.span.class(ui.dotReady).attr('aria-hidden', 'true'),
                  h.span.class(ui.modelName).children('Alibaba Cloud backup'),
                ),
              h.span.class(ui.modelMeta).children('Used for photo translation, Cloud deep, or fallback'),
            ),
          h.span.class(ui.statusPillMuted).children('Active'),
        ),
    )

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

export const renderModelsSheet = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly cachedVoices: ReadonlyArray<LanguageCode>
    readonly whisperCached: boolean
    readonly localStatus: LocalAiStatus
    readonly busyModelId: string | null
    readonly handlers: ModelsSheetHandlers<Msg>
  },
) => {
  const missingVoicePacks = props.activeLanguages.filter(
    (code) => localVoicePackOf(code) !== undefined && !props.cachedVoices.includes(code),
  )
  const missingMb =
    missingVoicePacks.reduce((sum, code) => sum + (localVoicePackOf(code)?.sizeMb ?? 0), 0) +
    (props.whisperCached ? 0 : WHISPER_SIZE_MB)
  const missingCount = missingVoicePacks.length + (props.whisperCached ? 0 : 1)

  return h.div
    .class(ui.sheetOverlay)
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Offline models')
    .children(
      h.div.class(ui.sheetCard).children(
        renderSheetHeader(h, {
          title: 'Offline models',
          subtitle: 'Stored locally in your browser so voices and hold-to-talk work on-device.',
          closeLabel: 'Close',
          onClose: props.handlers.onClose,
        }),
        renderTripPackBanner(h, {
          missingCount,
          missingMb,
          busyModelId: props.busyModelId,
          onDownloadTripPack: props.handlers.onDownloadTripPack,
        }),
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
        h.div.class(ui.sheetSection).children(
          h.span.class(ui.sheetSectionLabel).children('Voice input (Speech-to-Text)'),
          renderWhisperRow(h, {
            whisperCached: props.whisperCached,
            busyModelId: props.busyModelId,
            onDownload: props.handlers.onDownloadWhisper,
            onRemove: props.handlers.onRemoveWhisper,
          }),
        ),
        h.div
          .class(ui.sheetSection)
          .children(
            h.span.class(ui.sheetSectionLabel).children('Translator AI'),
            renderLlmRows(h, props.localStatus, props.handlers.onEnableLocalAi),
          ),
      ),
    )
}
