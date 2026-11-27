import { style } from './zyzz.config.ts'

export const sheetCard = style({
  inlineSize: '100%',
  maxInlineSize: '540px',
  maxBlockSize: '86dvh',
  overflowY: 'auto',
  padding: '20px',
  borderRadius: 'composer',
  backgroundColor: 'surface',
  boxShadow: 'composer',
  display: 'grid',
  gap: 'grid',
})

export const sheetHeader = style({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 'related',
})

export const sheetTitleGroup = style({
  display: 'grid',
  gap: 'hairline',
})

export const sheetTitle = style({
  fontSize: 'body',
  fontWeight: 700,
  letterSpacing: '-0.02em',
})

export const sheetSubtitle = style({
  fontSize: 'small',
  color: 'inkMuted',
  lineHeight: 1.4,
})

export const tripPackBanner = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'related',
  paddingBlock: '12px',
  paddingInline: '14px',
  borderRadius: 'inner',
  backgroundColor: 'cobaltBg',
})

export const tripPackText = style({
  display: 'grid',
  gap: 'hairline',
  minInlineSize: '0',
})

export const tripPackTitle = style({
  fontSize: 'control',
  fontWeight: 600,
  color: 'cobalt',
})

export const tripPackMeta = style({
  fontSize: 'small',
  color: 'inkMuted',
  fontVariantNumeric: 'tabular-nums',
})

export const section = style({
  display: 'grid',
  gap: 'snug',
})

export const sectionLabel = style({
  fontSize: 'small',
  fontWeight: 600,
  color: 'inkMuted',
})

export const modelList = style({
  display: 'grid',
  gap: 'snug',
})

export const modelRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
  paddingBlock: '11px',
  paddingInline: '12px',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
})

export const modelInfo = style({
  display: 'grid',
  gap: 'hairline',
  minInlineSize: '0',
  flex: '1 1 150px',
})

export const modelNameRow = style({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'nowrap',
  gap: 'tight',
  minInlineSize: '0',
})

export const modelName = style({
  fontSize: 'control',
  fontWeight: 600,
  color: 'ink',
  minInlineSize: '0',
})

export const modelNative = style({
  fontSize: 'small',
  color: 'inkMuted',
  fontWeight: 500,
})

export const modelMeta = style({
  fontSize: 'small',
  color: 'inkMuted',
  fontVariantNumeric: 'tabular-nums',
})

export const modelActions = style({
  display: 'flex',
  alignItems: 'center',
  gap: 'tight',
  flexShrink: 0,
})

export const primaryPill = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '34px',
  paddingInline: '12px',
  borderRadius: 'pill',
  borderWidth: '0',
  backgroundColor: 'accent',
  color: 'onAccent',
  fontSize: 'small',
  fontWeight: 600,
  cursor: 'pointer',
  transitionProperty: 'background-color, opacity, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.45, cursor: 'not-allowed' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover:not(:disabled)': { backgroundColor: 'accentHover' },
  },
})

export const removePill = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'hairline',
  minBlockSize: '32px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '0',
  backgroundColor: 'surface',
  boxShadow: 'control',
  color: 'inkMuted',
  fontSize: 'small',
  fontWeight: 500,
  cursor: 'pointer',
  transitionProperty: 'background-color, color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.45, cursor: 'not-allowed' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover:not(:disabled)': { backgroundColor: 'surfaceHover', color: 'ink' },
  },
})

export const dotReady = style({
  display: 'inline-block',
  inlineSize: '7px',
  blockSize: '7px',
  borderRadius: 'pill',
  backgroundColor: 'live',
  flexShrink: 0,
})

export const dotMuted = style({
  display: 'inline-block',
  inlineSize: '7px',
  blockSize: '7px',
  borderRadius: 'pill',
  backgroundColor: 'transparent !custom',
  borderWidth: '1.5px',
  borderStyle: 'solid',
  borderColor: 'inkMuted',
  opacity: 0.55,
  flexShrink: 0,
})
