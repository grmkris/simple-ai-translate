import { style } from './zyzz.config.ts'

export const sheetCard = style({
  inlineSize: '100%',
  maxInlineSize: '560px',
  maxBlockSize: '86dvh',
  overflowY: 'auto',
  padding: '22px',
  borderRadius: 'card',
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
  backgroundColor: 'liveBg',
})

export const tripPackText = style({
  display: 'grid',
  gap: 'hairline',
  minInlineSize: '0',
})

export const tripPackTitle = style({
  fontSize: 'control',
  fontWeight: 600,
  color: 'live',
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
  paddingBlock: '10px',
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
  gap: 'tight',
})

export const modelName = style({
  fontSize: 'control',
  fontWeight: 600,
  color: 'ink',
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
  transitionProperty: 'opacity, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.45, cursor: 'not-allowed' },
})

export const removePill = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'hairline',
  minBlockSize: '32px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  backgroundColor: 'surface',
  color: 'inkMuted',
  fontSize: 'small',
  fontWeight: 500,
  cursor: 'pointer',
  transitionProperty: 'transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.45, cursor: 'not-allowed' },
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
  backgroundColor: 'border',
  flexShrink: 0,
})
