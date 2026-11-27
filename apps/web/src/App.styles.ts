import { style } from './zyzz.config.ts'

export const shell = style({
  display: 'grid',
  gridTemplateRows: 'auto 1fr auto',
  blockSize: '100dvh',
  backgroundColor: 'canvas',
})

export const topBar = style({
  borderBlockEndWidth: '1px',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'border',
  backgroundColor: 'surface',
  paddingBlock: '10px',
  paddingInline: '16px',
})

export const topBarInner = style({
  maxInlineSize: '820px',
  marginInline: 'auto',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'related',
})

export const langCluster = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'snug',
})

export const extraLangRow = style({
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'tight',
})

export const extraLangChip = style({
  minBlockSize: '34px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  fontSize: 'small',
  fontWeight: 600,
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const addLangSelect = style({
  minBlockSize: '34px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'dashed',
  borderColor: 'border',
  backgroundColor: 'surface',
  color: 'inkMuted',
  fontSize: 'small',
  fontWeight: 600,
  cursor: 'pointer',
})

export const langPill = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'hairline',
  padding: '4px',
  backgroundColor: 'surfaceMuted',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
})

export const langSelect = style({
  minBlockSize: '36px',
  paddingInline: '12px',
  fontSize: 'control',
  fontWeight: 600,
  backgroundColor: 'transparent !custom',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
})

export const swapButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  inlineSize: '34px',
  blockSize: '34px',
  borderWidth: '0',
  borderRadius: 'pill',
  backgroundColor: 'surface',
  color: 'ink',
  fontSize: 'control',
  fontWeight: 700,
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.94)' },
})

export const utilityRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'related',
})

export const statusPillLive = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '32px',
  paddingInline: '11px',
  borderRadius: 'pill',
  fontSize: 'small',
  fontWeight: 600,
  backgroundColor: 'liveBg',
  color: 'live',
  borderWidth: '0',
})

export const statusPillMuted = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '32px',
  paddingInline: '11px',
  borderRadius: 'pill',
  fontSize: 'small',
  fontWeight: 600,
  backgroundColor: 'surfaceMuted',
  color: 'inkMuted',
  borderWidth: '0',
})

export const statusPillButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '34px',
  paddingInline: '12px',
  borderRadius: 'pill',
  fontSize: 'small',
  fontWeight: 600,
  backgroundColor: 'liveBg',
  color: 'live',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'live',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'liveHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const ghostButton = style({
  minBlockSize: '36px',
  paddingInline: '12px',
  fontSize: 'control',
  fontWeight: 600,
  color: 'ink',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const switchField = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'snug',
  fontSize: 'control',
  fontWeight: 500,
  color: 'ink',
  cursor: 'pointer',
})

export const switchTrack = style({
  display: 'inline-flex',
  alignItems: 'center',
  inlineSize: '42px',
  blockSize: '24px',
  padding: '2px',
  borderWidth: '0',
  borderRadius: 'pill',
  backgroundColor: 'border',
  cursor: 'pointer',
  transitionProperty: 'background-color',
  transitionDuration: 'fast',
  transitionTimingFunction: 'standard',
  '&[data-checked]': { backgroundColor: 'live' },
})

export const switchThumb = style({
  display: 'block',
  inlineSize: '20px',
  blockSize: '20px',
  borderRadius: 'pill',
  backgroundColor: 'surface',
  transitionProperty: 'transform',
  transitionDuration: 'fast',
  transitionTimingFunction: 'standard',
  '&[data-checked]': { transform: 'translateX(18px)' },
})

export const srOnly = style({
  position: 'absolute',
  inlineSize: '1px',
  blockSize: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
})

export const threadScroll = style({
  overflowY: 'auto',
  paddingBlock: '24px',
  paddingInline: '16px',
})

export const threadInner = style({
  maxInlineSize: '740px',
  marginInline: 'auto',
  display: 'grid',
  gap: 'section',
})

export const emptyState = style({
  paddingBlockStart: '36px',
  display: 'grid',
  gap: 'section',
  justifyItems: 'start',
})

export const emptyHeading = style({
  fontSize: 'heading',
  fontWeight: 700,
  letterSpacing: '-0.025em',
  lineHeight: 1.15,
})

export const emptyBody = style({
  color: 'inkMuted',
  maxInlineSize: '52ch',
})

export const localOfferCard = style({
  inlineSize: '100%',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'related',
  paddingBlock: '14px',
  paddingInline: '16px',
  borderRadius: 'card',
  backgroundColor: 'surface',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
})

export const localOfferText = style({
  fontSize: 'control',
  color: 'inkMuted',
})

export const starterGrid = style({
  display: 'grid',
  inlineSize: '100%',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: 'related',
})

export const starterChip = style({
  minBlockSize: '52px',
  paddingInline: '16px',
  paddingBlock: '12px',
  fontSize: 'control',
  fontWeight: 500,
  backgroundColor: 'surface',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'card',
  boxShadow: 'card',
  cursor: 'pointer',
  textAlign: 'start',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceMuted' },
  '&:active': { transform: 'scale(0.98)' },
})

export const exchangeGroup = style({
  display: 'grid',
  gap: 'snug',
})

export const sourceUtterance = style({
  display: 'grid',
  gap: 'tight',
  paddingInline: '6px',
})

export const sourceMeta = style({
  fontSize: 'small',
  fontWeight: 600,
  color: 'inkMuted',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
})

export const sourceText = style({
  fontSize: 'body',
  color: 'ink',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
})

export const translationCard = style({
  inlineSize: '100%',
  paddingBlock: '18px',
  paddingInline: '20px',
  backgroundColor: 'surface',
  borderRadius: 'card',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  boxShadow: 'card',
  display: 'grid',
  gap: 'related',
})

export const cardHeader = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
})

export const translationPrimary = style({
  fontSize: 'translation',
  fontWeight: 620,
  letterSpacing: '-0.02em',
  lineHeight: 1.32,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
})

export const pronunciationStrip = style({
  paddingBlock: '8px',
  paddingInline: '12px',
  borderRadius: 'inner',
  backgroundColor: 'phoneticBg',
  fontFamily: 'mono',
  fontSize: 'control',
  color: 'inkMuted',
  lineHeight: 1.45,
})

export const translationNote = style({
  paddingBlockStart: '10px',
  borderBlockStartWidth: '1px',
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'border',
  fontSize: 'control',
  color: 'inkMuted',
  whiteSpace: 'pre-wrap',
  lineHeight: 1.5,
})

export const cardFooter = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
  paddingBlockStart: '4px',
})

export const actionGroup = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'snug',
})

export const speakAction = style({
  minBlockSize: '40px',
  paddingInline: '16px',
  fontSize: 'control',
  fontWeight: 600,
  backgroundColor: 'liveBg',
  color: 'live',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'liveHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const secondaryAction = style({
  minBlockSize: '40px',
  paddingInline: '14px',
  fontSize: 'control',
  fontWeight: 600,
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const refineRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'snug',
  paddingInlineStart: '4px',
})

export const refineChip = style({
  minBlockSize: '34px',
  paddingInline: '12px',
  fontSize: 'small',
  fontWeight: 600,
  backgroundColor: 'surface',
  color: 'inkMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceMuted', color: 'ink' },
  '&:active': { transform: 'scale(0.96)' },
})

export const metaText = style({
  fontSize: 'small',
  color: 'inkMuted',
  fontVariantNumeric: 'tabular-nums',
})

export const errorBanner = style({
  paddingBlock: '10px',
  paddingInline: '14px',
  borderRadius: 'inner',
  backgroundColor: 'dangerBg',
  color: 'danger',
  fontSize: 'control',
  fontWeight: 500,
})

export const thumbGrid = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'snug',
})

export const thumbWrap = style({
  position: 'relative',
  inlineSize: '72px',
  blockSize: '72px',
  borderRadius: 'inner',
  overflow: 'hidden',
  outlineWidth: '1px',
  outlineStyle: 'solid',
  outlineColor: 'imageOutline',
  outlineOffset: '-1px',
})

export const thumbImage = style({
  display: 'block',
  inlineSize: '100%',
  blockSize: '100%',
  objectFit: 'cover',
})

export const thumbRemove = style({
  position: 'absolute',
  insetBlockStart: '4px',
  insetInlineEnd: '4px',
  inlineSize: '24px',
  blockSize: '24px',
  borderRadius: 'pill',
  borderWidth: '0',
  backgroundColor: 'ink',
  color: 'surface',
  fontSize: 'small',
  fontWeight: 700,
  cursor: 'pointer',
})
