import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, SUPPORTED_LANGUAGES, localVoicePackOf } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import type { LanguagePickerSlot } from './AppModel.ts'
import { checkIcon, searchIcon } from './Icons.ts'
import { renderDrawerSheet, ui } from './ui.ts'

export interface LanguagePickerHandlers<Msg> {
  readonly onClose: Msg
  readonly onQueryChange: (query: string) => Msg
  readonly onSelect: (language: LanguageCode) => Msg
}

export interface LanguagePickerProps<Msg> {
  readonly slot: LanguagePickerSlot | null
  readonly nativeLanguage: LanguageCode
  readonly targetLanguage: LanguageCode
  readonly extraTargetLanguages: ReadonlyArray<LanguageCode>
  readonly cachedVoices: ReadonlyArray<LanguageCode>
  readonly query: string
  readonly handlers: LanguagePickerHandlers<Msg>
}

const titleForSlot = (slot: LanguagePickerSlot): string =>
  slot === 'native' ? 'Your language' : slot === 'target' ? 'Destination language' : 'Add target language'

const matchesLanguage = (code: LanguageCode, normalizedQuery: string): boolean => {
  if (normalizedQuery.length === 0) return true
  const info = LANGUAGES[code]
  return (
    info.label.toLowerCase().includes(normalizedQuery) ||
    info.nativeName.toLowerCase().includes(normalizedQuery) ||
    code.includes(normalizedQuery)
  )
}

const renderVoiceHint = <Msg>(h: Html.H<Msg>, code: LanguageCode, isCached: boolean) => {
  const pack = localVoicePackOf(code)
  if (pack === undefined) return h.span.class('text-[12px] text-ink-muted').children('OS voice')
  if (isCached) return h.span.class(ui.statusPillLive).children('Offline')
  return h.span.class('text-[12px] text-ink-muted tabular-nums').children(`${String(pack.sizeMb)} MB`)
}

const renderLanguageOption = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly code: LanguageCode
    readonly isSelected: boolean
    readonly isCached: boolean
    readonly onSelect: Msg
  },
) => {
  const info = LANGUAGES[props.code]
  return Button(h, { onPress: props.onSelect })
    .key(props.code)
    .class(
      'w-full min-w-0 min-h-[48px] px-3 py-2 flex items-center justify-between gap-3 rounded-inner border-0 text-start cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.98]',
      props.isSelected ? 'bg-cobalt-bg text-cobalt' : 'bg-transparent text-ink hover:bg-surface-muted',
    )
    .attr('aria-pressed', props.isSelected ? 'true' : 'false')
    .children(
      h.div
        .class('flex items-center gap-2.5 min-w-0')
        .children(
          h.span.class(props.isCached ? ui.dotReady : ui.dotMuted).attr('aria-hidden', 'true'),
          h.div
            .class('flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0')
            .children(
              h.span.class('text-[15px] font-semibold').children(info.label),
              info.nativeName !== info.label &&
                h.span.class('text-[13px] text-ink-muted font-normal').children(info.nativeName),
            ),
        ),
      h.div
        .class('flex items-center gap-2 shrink-0')
        .children(renderVoiceHint(h, props.code, props.isCached), props.isSelected && checkIcon(h)),
    )
}

export const renderLanguagePickerSheet = <Msg>(h: Html.H<Msg>, props: LanguagePickerProps<Msg>) => {
  const activeSlot: LanguagePickerSlot = props.slot ?? 'target'
  const normalized = props.query.trim().toLowerCase()
  const selectedCode =
    activeSlot === 'native' ? props.nativeLanguage : activeSlot === 'target' ? props.targetLanguage : null
  const excluded =
    activeSlot === 'extra'
      ? new Set<LanguageCode>([props.nativeLanguage, props.targetLanguage, ...props.extraTargetLanguages])
      : new Set<LanguageCode>()
  const languages = SUPPORTED_LANGUAGES.filter((code) => !excluded.has(code) && matchesLanguage(code, normalized))

  return renderDrawerSheet(h, {
    key: 'language-picker-drawer',
    open: props.slot !== null,
    title: titleForSlot(activeSlot),
    closeLabel: 'Close',
    onClose: props.handlers.onClose,
    body: (drawer) =>
      h.div.class('grid gap-3').children(
        h.div.class('flex items-center gap-2 px-3 min-h-[42px] rounded-inner bg-surface-muted').children(
          h.span.class('text-ink-muted inline-flex shrink-0').children(searchIcon(h)),
          drawer
            .initialFocus(
              h.input.class('flex-1 w-full min-w-0 bg-transparent border-0 text-[15px] text-ink outline-none'),
            )
            .attr('type', 'search')
            .attr('aria-label', 'Search languages')
            .attr('placeholder', `Search ${String(SUPPORTED_LANGUAGES.length)} languages…`)
            .value(props.query)
            .on('input', ({ value }) => props.handlers.onQueryChange(value))
            .on(
              'keydown',
              ({ key, composing }) => {
                const first = languages[0]
                return key === 'Enter' && !composing && first !== undefined ? props.handlers.onSelect(first) : undefined
              },
              { preventDefault: true },
            ),
        ),
        h.div.class('grid gap-1 max-h-[50dvh] overflow-y-auto -mx-1 px-1').children(
          ...(languages.length > 0
            ? languages.map((code) =>
                renderLanguageOption(h, {
                  code,
                  isSelected: code === selectedCode,
                  isCached: props.cachedVoices.includes(code),
                  onSelect: props.handlers.onSelect(code),
                }),
              )
            : [
                h.p
                  .class('py-6 text-center text-[14px] text-ink-muted')
                  .children(`No languages match "${props.query.trim()}".`),
              ]),
        ),
      ),
  })
}
