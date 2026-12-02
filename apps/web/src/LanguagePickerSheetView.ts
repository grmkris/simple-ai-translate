import { Button } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { LANGUAGES, MAX_EXTRA_TARGET_LANGUAGES, SUPPORTED_LANGUAGES } from '@simple-ai-translate/protocol'
import type { LanguageCode } from '@simple-ai-translate/protocol'
import type { LanguagePickerSlot } from './AppModel.ts'
import { checkIcon, searchIcon } from './Icons.ts'
import { micDotClass, renderDrawerSheet, ui } from './ui.ts'

export interface LanguagePickerHandlers<Msg> {
  readonly onClose: Msg
  readonly onQueryChange: (query: string) => Msg
  readonly onSelect: (language: LanguageCode) => Msg
  readonly onToggleMic: (language: LanguageCode) => Msg
  readonly onStartReplace: (slot: 'native' | 'target') => Msg
}

export interface LanguagePickerProps<Msg> {
  readonly slot: LanguagePickerSlot | null
  readonly activeLanguages: ReadonlyArray<LanguageCode>
  readonly nativeLanguage: LanguageCode
  readonly targetLanguage: LanguageCode
  readonly query: string
  readonly handlers: LanguagePickerHandlers<Msg>
}

const titleForSlot = (slot: LanguagePickerSlot, nativeLanguage: LanguageCode, targetLanguage: LanguageCode): string => {
  if (slot === 'mics') return 'Languages'
  if (slot === 'native') return `Replace ${LANGUAGES[nativeLanguage].label}`
  if (slot === 'target') return `Replace ${LANGUAGES[targetLanguage].label}`
  return 'Add target language'
}

const matchesLanguage = (code: LanguageCode, normalizedQuery: string): boolean => {
  if (normalizedQuery.length === 0) return true
  const info = LANGUAGES[code]
  return (
    info.label.toLowerCase().includes(normalizedQuery) ||
    info.nativeName.toLowerCase().includes(normalizedQuery) ||
    code.includes(normalizedQuery)
  )
}

const renderLanguageOption = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly code: LanguageCode
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly isMicsMode: boolean
    readonly isSelected: boolean
    readonly canAddMore: boolean
    readonly onSelect: Msg
  },
) => {
  const info = LANGUAGES[props.code]
  const dotClass = props.isSelected ? micDotClass(props.code, props.activeLanguages) : ui.dotMuted
  return Button(h, { onPress: props.onSelect })
    .key(props.code)
    .class(
      'w-full min-w-0 min-h-[46px] px-3 py-2 flex items-center justify-between gap-3 rounded-inner border-0 text-start cursor-pointer transition-[background-color,transform] duration-120 ease-standard active:scale-[0.98]',
      props.isSelected ? 'bg-cobalt-bg text-cobalt' : 'bg-transparent text-ink hover:bg-surface-muted',
    )
    .attr('aria-pressed', props.isSelected ? 'true' : 'false')
    .children(
      h.div
        .class('flex items-center gap-2.5 min-w-0')
        .children(
          h.span.class(dotClass).attr('aria-hidden', 'true'),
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
        .children(
          props.isMicsMode
            ? props.isSelected
              ? checkIcon(h)
              : h.span.class('text-[12px] text-ink-muted font-medium').children(props.canAddMore ? '+ Add' : 'Max 4')
            : props.isSelected && checkIcon(h),
        ),
    )
}

const renderBottomSelectedChips = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly activeSlot: LanguagePickerSlot
    readonly activeLanguages: ReadonlyArray<LanguageCode>
    readonly handlers: LanguagePickerHandlers<Msg>
  },
) => {
  const canRemove = props.activeLanguages.length > 2
  return h.div.class('grid gap-1.5').children(
    h.div.class('flex flex-wrap items-center gap-1.5').children(
      ...props.activeLanguages.map((code, index) => {
        const replaceSlot: 'native' | 'target' = index === 0 ? 'native' : 'target'
        const isReplacingThis =
          (props.activeSlot === 'native' && index === 0) || (props.activeSlot === 'target' && index === 1)
        const onPress = canRemove ? props.handlers.onToggleMic(code) : props.handlers.onStartReplace(replaceSlot)
        return Button(h, { onPress })
          .key(`active-${code}`)
          .class(ui.extraLangChip, isReplacingThis && 'bg-cobalt-bg text-cobalt')
          .attr('aria-label', canRemove ? `Remove ${LANGUAGES[code].label} mic` : `Replace ${LANGUAGES[code].label}`)
          .children(
            h.span.class(micDotClass(code, props.activeLanguages)).attr('aria-hidden', 'true'),
            canRemove ? `${LANGUAGES[code].label} ×` : `${LANGUAGES[code].label} ⇄`,
          )
      }),
    ),
    !canRemove &&
      h.span
        .class('text-[12px] text-ink-muted px-0.5')
        .children('Tap a selected language below to swap it, or pick another to add.'),
  )
}

export const renderLanguagePickerSheet = <Msg>(h: Html.H<Msg>, props: LanguagePickerProps<Msg>) => {
  const activeSlot: LanguagePickerSlot = props.slot ?? 'mics'
  const isMicsMode = activeSlot === 'mics'
  const normalized = props.query.trim().toLowerCase()
  const maxMics = 2 + MAX_EXTRA_TARGET_LANGUAGES
  const canAddMore = props.activeLanguages.length < maxMics
  const selectedCode =
    activeSlot === 'native' ? props.nativeLanguage : activeSlot === 'target' ? props.targetLanguage : null
  const excluded = activeSlot === 'extra' ? new Set<LanguageCode>(props.activeLanguages) : new Set<LanguageCode>()
  const languages = SUPPORTED_LANGUAGES.filter((code) => !excluded.has(code) && matchesLanguage(code, normalized))

  return renderDrawerSheet(h, {
    key: 'language-picker-drawer',
    open: props.slot !== null,
    title: titleForSlot(activeSlot, props.nativeLanguage, props.targetLanguage),
    onClose: props.handlers.onClose,
    body: () =>
      h.div.class('grid gap-1 -mx-1 px-1').children(
        ...(languages.length > 0
          ? languages.map((code) =>
              renderLanguageOption(h, {
                code,
                activeLanguages: props.activeLanguages,
                isMicsMode,
                isSelected: isMicsMode ? props.activeLanguages.includes(code) : code === selectedCode,
                canAddMore,
                onSelect: props.handlers.onSelect(code),
              }),
            )
          : [
              h.p
                .class('py-6 text-center text-[14px] text-ink-muted')
                .children(`No languages match "${props.query.trim()}".`),
            ]),
      ),
    footer: (drawer) =>
      h.div.class('grid gap-2.5 pt-2.5 border-t border-border').children(
        h.div.class('flex items-center gap-2 px-3 min-h-[44px] rounded-inner bg-surface-muted').children(
          h.span.class('text-ink-muted inline-flex shrink-0').children(searchIcon(h)),
          drawer
            .initialFocus(
              h.input.class('flex-1 w-full min-w-0 bg-transparent border-0 text-[16px] text-ink outline-none'),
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
        renderBottomSelectedChips(h, {
          activeSlot,
          activeLanguages: props.activeLanguages,
          handlers: props.handlers,
        }),
      ),
  })
}
