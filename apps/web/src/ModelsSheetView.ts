import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import { cx } from 'zyzz'
import * as styles from './App.styles.ts'
import type { LocalAiStatus } from './chat/ChatClient.ts'
import * as modalStyles from './Composer.styles.ts'
import { checkIcon, downloadIcon, trashIcon } from './Icons.ts'
import * as sheetStyles from './ModelsSheet.styles.ts'
import { styled } from './Styled.ts'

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

  return styled(h.div, sheetStyles.modelRow())
    .key(props.code)
    .children(
      styled(h.div, sheetStyles.modelInfo()).children(
        styled(h.div, sheetStyles.modelNameRow()).children(
          styled(h.span, props.isCached ? sheetStyles.dotReady() : sheetStyles.dotMuted()).attr('aria-hidden', 'true'),
          styled(h.span, sheetStyles.modelName()).children(info.label),
          info.nativeName !== info.label && styled(h.span, sheetStyles.modelNative()).children(info.nativeName),
        ),
        styled(h.span, sheetStyles.modelMeta()).children(
          pack !== undefined ? `${pack.label}, ${String(pack.sizeMb)} MB` : 'Device OS voice, 0 MB',
        ),
      ),
      styled(h.div, sheetStyles.modelActions()).children(
        pack === undefined
          ? styled(h.span, styles.statusPillMuted()).children('OS voice')
          : props.isCached
            ? [
                styled(h.span, styles.statusPillLive()).children(checkIcon(h), 'Loaded'),
                styled(Button(h, { props: { disabled: anyBusy }, onPress: props.onRemove }), sheetStyles.removePill())
                  .attr('aria-label', `Remove ${info.label} voice`)
                  .children(trashIcon(h), 'Remove'),
              ]
            : styled(Button(h, { props: { disabled: anyBusy }, onPress: props.onDownload }), sheetStyles.primaryPill())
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
  return styled(h.div, sheetStyles.modelRow()).children(
    styled(h.div, sheetStyles.modelInfo()).children(
      styled(h.div, sheetStyles.modelNameRow()).children(
        styled(h.span, props.whisperCached ? sheetStyles.dotReady() : sheetStyles.dotMuted()).attr(
          'aria-hidden',
          'true',
        ),
        styled(h.span, sheetStyles.modelName()).children('Whisper Small (Multilingual)'),
      ),
      styled(h.span, sheetStyles.modelMeta()).children(
        `~${String(WHISPER_SIZE_MB)} MB, offline hold-to-talk for all 18 languages`,
      ),
    ),
    styled(h.div, sheetStyles.modelActions()).children(
      props.whisperCached
        ? [
            styled(h.span, styles.statusPillLive()).children(checkIcon(h), 'Loaded'),
            styled(Button(h, { props: { disabled: anyBusy }, onPress: props.onRemove }), sheetStyles.removePill())
              .attr('aria-label', 'Remove Whisper voice input')
              .children(trashIcon(h), 'Remove'),
          ]
        : styled(Button(h, { props: { disabled: anyBusy }, onPress: props.onDownload }), sheetStyles.primaryPill())
            .attr('aria-label', 'Download Whisper voice input')
            .children(downloadIcon(h), isBusy ? 'Downloading…' : 'Download'),
    ),
  )
}

const renderLlmRows = <Msg>(h: Html.H<Msg>, localStatus: LocalAiStatus, onEnableLocalAi: Msg) =>
  styled(h.div, sheetStyles.modelList()).children(
    styled(h.div, sheetStyles.modelRow()).children(
      styled(h.div, sheetStyles.modelInfo()).children(
        styled(h.div, sheetStyles.modelNameRow()).children(
          styled(h.span, localStatus === 'ready' ? sheetStyles.dotReady() : sheetStyles.dotMuted()).attr(
            'aria-hidden',
            'true',
          ),
          styled(h.span, sheetStyles.modelName()).children('Chrome On-device AI'),
        ),
        styled(h.span, sheetStyles.modelMeta()).children('Built-in browser Gemini Nano translator'),
      ),
      styled(h.div, sheetStyles.modelActions()).children(
        localStatus === 'ready'
          ? styled(h.span, styles.statusPillLive()).children(checkIcon(h), 'Ready')
          : localStatus === 'downloadable'
            ? styled(Button(h, { onPress: onEnableLocalAi }), styles.statusPillButton()).children('Enable')
            : localStatus === 'downloading'
              ? styled(h.span, styles.statusPillLive()).children('Downloading…')
              : styled(h.span, styles.statusPillMuted()).children('Unavailable'),
      ),
    ),
    styled(h.div, sheetStyles.modelRow()).children(
      styled(h.div, sheetStyles.modelInfo()).children(
        styled(h.div, sheetStyles.modelNameRow()).children(
          styled(h.span, sheetStyles.dotReady()).attr('aria-hidden', 'true'),
          styled(h.span, sheetStyles.modelName()).children('Alibaba Cloud backup'),
        ),
        styled(h.span, sheetStyles.modelMeta()).children('Used for photo translation, Cloud deep, or fallback'),
      ),
      styled(h.span, styles.statusPillMuted()).children('Active'),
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
  styled(h.div, sheetStyles.tripPackBanner()).children(
    styled(h.div, sheetStyles.tripPackText()).children(
      styled(h.span, sheetStyles.tripPackTitle()).children('Pre-download active pack'),
      styled(h.span, sheetStyles.tripPackMeta()).children(
        `${String(props.missingCount)} model${props.missingCount === 1 ? '' : 's'}, ~${String(props.missingMb)} MB total`,
      ),
    ),
    styled(
      Button(h, { props: { disabled: props.busyModelId !== null }, onPress: props.onDownloadTripPack }),
      sheetStyles.primaryPill(),
    ).children(downloadIcon(h), props.busyModelId === 'pack:trip' ? 'Downloading…' : 'Download all'),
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

  return styled(h.div, modalStyles.showOverlay())
    .attr('role', 'dialog')
    .attr('aria-modal', 'true')
    .attr('aria-label', 'Offline models')
    .children(
      styled(h.div, sheetStyles.sheetCard()).children(
        styled(h.div, sheetStyles.sheetHeader()).children(
          styled(h.div, sheetStyles.sheetTitleGroup()).children(
            styled(h.h2, sheetStyles.sheetTitle()).children('Offline models'),
            styled(h.p, sheetStyles.sheetSubtitle()).children(
              'Stored locally in your browser so voices and hold-to-talk work on-device.',
            ),
          ),
          styled(
            Button(h, { onPress: props.handlers.onClose }),
            cx(styles.touchControl(), styles.ghostButton()),
          ).children('Close'),
        ),
        renderTripPackBanner(h, {
          missingCount,
          missingMb,
          busyModelId: props.busyModelId,
          onDownloadTripPack: props.handlers.onDownloadTripPack,
        }),
        styled(h.div, sheetStyles.section()).children(
          styled(h.span, sheetStyles.sectionLabel()).children('Voice output (Text-to-Speech)'),
          styled(h.div, sheetStyles.modelList()).children(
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
        styled(h.div, sheetStyles.section()).children(
          styled(h.span, sheetStyles.sectionLabel()).children('Voice input (Speech-to-Text)'),
          renderWhisperRow(h, {
            whisperCached: props.whisperCached,
            busyModelId: props.busyModelId,
            onDownload: props.handlers.onDownloadWhisper,
            onRemove: props.handlers.onRemoveWhisper,
          }),
        ),
        styled(h.div, sheetStyles.section()).children(
          styled(h.span, sheetStyles.sectionLabel()).children('Translator AI'),
          renderLlmRows(h, props.localStatus, props.handlers.onEnableLocalAi),
        ),
      ),
    )
}
