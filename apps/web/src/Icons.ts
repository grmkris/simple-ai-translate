import type { Html } from '@effect/ui/html'

interface IconOptions {
  readonly size?: number
  readonly paths: ReadonlyArray<string>
}

const iconDataUrl = (paths: ReadonlyArray<string>): string => {
  const inner = paths.map((d) => `<path d='${d}'/>`).join('')
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' ` +
    `stroke='black' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'>${inner}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const iconGlyph = <Msg>(h: Html.H<Msg>, { size = 18, paths }: IconOptions) =>
  h.span.attr('aria-hidden', 'true').style({
    display: 'inline-block',
    inlineSize: `${String(size)}px`,
    blockSize: `${String(size)}px`,
    flexShrink: '0',
    backgroundColor: 'currentColor',
    maskImage: `url("${iconDataUrl(paths)}")`,
    maskRepeat: 'no-repeat',
    maskPosition: 'center',
    maskSize: 'contain',
  })

export const morphIcons = <Msg>(
  h: Html.H<Msg>,
  props: {
    readonly active: boolean
    readonly inactiveIcon: ReturnType<typeof iconGlyph<Msg>>
    readonly activeIcon: ReturnType<typeof iconGlyph<Msg>>
  },
) =>
  h.span
    .class('icon-morph')
    .attr('aria-hidden', 'true')
    .children(
      h.span
        .class('icon-morph-layer', props.active ? 'icon-morph-hidden' : 'icon-morph-shown')
        .children(props.inactiveIcon),
      h.span
        .class('icon-morph-layer icon-morph-overlay', props.active ? 'icon-morph-shown' : 'icon-morph-hidden')
        .children(props.activeIcon),
    )

export const voiceWaveGlyph = <Msg>(h: Html.H<Msg>) =>
  h.span.class('voice-wave').attr('aria-hidden', 'true').children(h.span, h.span, h.span, h.span)

export const micIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 18,
    paths: [
      'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z',
      'M19 10v2a7 7 0 0 1-14 0v-2',
      'M12 19v4',
      'M8 23h8',
    ],
  })

export const sendIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 18,
    paths: ['M12 19V5', 'M5 12l7-7 7 7'],
  })

export const stopIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M6 6h12v12H6z'],
  })

export const speakerIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 16,
    paths: ['M11 5L6 9H2v6h4l5 4V5z', 'M15.54 8.46a5 5 0 0 1 0 7.07', 'M19.07 4.93a10 10 0 0 1 0 14.14'],
  })

export const expandIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
  })

export const copyIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: [
      'M9 9h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z',
      'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    ],
  })

export const checkIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M20 6L9 17l-5-5'],
  })

export const downloadIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
  })

export const trashIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 14,
    paths: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
  })

export const slidersIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 16,
    paths: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
  })

export const paperclipIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 18,
    paths: [
      'M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48',
    ],
  })

export const chevronRightIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M9 18l6-6-6-6'],
  })

export const chevronLeftIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M15 18l-6-6 6-6'],
  })

export const searchIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 16,
    paths: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
  })

export const plusIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 18,
    paths: ['M12 5v14', 'M5 12h14'],
  })

export const keyboardIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 18,
    paths: [
      'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
      'M6 10h.01',
      'M10 10h.01',
      'M14 10h.01',
      'M18 10h.01',
      'M8 15h8',
    ],
  })

export const closeIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M18 6L6 18', 'M6 6l12 12'],
  })

export const swapIcon = <Msg>(h: Html.H<Msg>) =>
  iconGlyph(h, {
    size: 15,
    paths: ['M7 16V4m0 0L3 8m4-4l4 4', 'M17 8v12m0 0l4-4m-4 4l-4-4'],
  })
