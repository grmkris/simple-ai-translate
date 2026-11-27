import { style } from './zyzz.config.ts'

export const shell = style({
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr) auto',
  inlineSize: '100%',
  blockSize: '100dvh',
  backgroundColor: 'canvas',
  overflow: 'clip',
})

export const topBar = style({
  borderBlockEndWidth: '1px',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'border',
  backgroundColor: 'surface',
  paddingBlock: '10px',
  paddingInline: '14px',
})

export const topBarInner = style({
  inlineSize: '100%',
  maxInlineSize: '680px',
  marginInline: 'auto',
  display: 'grid',
  gap: 'snug',
  minInlineSize: '0',
})

export const langPill = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
  alignItems: 'center',
  gap: 'hairline',
  inlineSize: '100%',
  padding: '4px',
  backgroundColor: 'surfaceMuted',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
})

export const langSelect = style({
  inlineSize: '100%',
  minInlineSize: '0',
  minBlockSize: '38px',
  paddingInline: '12px',
  fontSize: 'control',
  fontWeight: 600,
  backgroundColor: 'transparent !custom',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
  overflow: 'clip',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

export const swapButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  inlineSize: '36px',
  blockSize: '36px',
  borderWidth: '0',
  borderRadius: 'pill',
  backgroundColor: 'surface',
  color: 'ink',
  cursor: 'pointer',
  flexShrink: 0,
  boxShadow: 'card',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
})

export const topSubRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
  minInlineSize: '0',
})

export const extraLangRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'tight',
  minInlineSize: '0',
})

export const extraLangChip = style({
  display: 'inline-flex',
  alignItems: 'center',
  minBlockSize: '32px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  fontSize: 'small',
  fontWeight: 500,
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
})

export const addLangSelect = style({
  minBlockSize: '32px',
  paddingInlineStart: '12px',
  paddingInlineEnd: '8px',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'dashed',
  borderColor: 'border',
  backgroundColor: 'transparent !custom',
  color: 'inkMuted',
  fontSize: 'small',
  fontWeight: 500,
  cursor: 'pointer',
})

export const utilityRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'tight',
})

export const statusPillLive = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '30px',
  paddingInline: '10px',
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
  minBlockSize: '30px',
  paddingInline: '10px',
  borderRadius: 'pill',
  fontSize: 'small',
  fontWeight: 500,
  backgroundColor: 'surfaceMuted',
  color: 'inkMuted',
  borderWidth: '0',
})

export const statusPillButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '32px',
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
  '&:active': { transform: 'scale(0.96)' },
})

export const ghostButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minBlockSize: '32px',
  paddingInline: '12px',
  fontSize: 'small',
  fontWeight: 600,
  color: 'ink',
  backgroundColor: 'surfaceMuted',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
})

export const srOnly = style({
  position: 'absolute',
  inlineSize: '1px',
  blockSize: '1px',
  overflow: 'clip',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
})

export const threadScroll = style({
  overflowY: 'auto',
  overflowX: 'clip',
  overscrollBehaviorY: 'contain',
  paddingBlock: '20px',
  paddingInline: '14px',
})

export const threadInner = style({
  inlineSize: '100%',
  maxInlineSize: '680px',
  marginInline: 'auto',
  display: 'grid',
  gap: 'section',
  minInlineSize: '0',
})

export const emptyState = style({
  paddingBlockStart: 'clamp(16px, 5vh, 52px)',
  display: 'grid',
  gap: 'grid',
  justifyItems: 'start',
  minInlineSize: '0',
})

export const emptyHeading = style({
  fontSize: 'heading',
  fontWeight: 700,
  letterSpacing: '-0.03em',
  lineHeight: 1.15,
})

export const emptyBody = style({
  color: 'inkMuted',
  maxInlineSize: '44ch',
  fontSize: 'body',
})

export const starterGrid = style({
  display: 'grid',
  inlineSize: '100%',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
  gap: 'related',
  paddingBlockStart: '4px',
})

export const starterChip = style({
  inlineSize: '100%',
  minInlineSize: '0',
  minBlockSize: '48px',
  paddingInline: '16px',
  paddingBlock: '12px',
  fontSize: 'control',
  fontWeight: 500,
  lineHeight: 1.35,
  backgroundColor: 'surface',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'inner',
  boxShadow: 'card',
  cursor: 'pointer',
  textAlign: 'start',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.97)' },
})

export const exchangeGroup = style({
  display: 'grid',
  gap: 'related',
  minInlineSize: '0',
})

export const sourceUtterance = style({
  display: 'grid',
  gap: 'tight',
  paddingInline: '4px',
  minInlineSize: '0',
})

export const sourceMeta = style({
  fontSize: 'small',
  fontWeight: 600,
  color: 'inkMuted',
})

export const sourceText = style({
  fontSize: 'body',
  color: 'ink',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
})

export const translationCard = style({
  inlineSize: '100%',
  minInlineSize: '0',
  paddingBlock: '18px',
  paddingInline: '18px',
  backgroundColor: 'surface',
  borderRadius: 'card',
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
  fontWeight: 600,
  letterSpacing: '-0.025em',
  lineHeight: 1.24,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
})

export const pronunciationStrip = style({
  paddingBlock: '9px',
  paddingInline: '12px',
  borderRadius: 'chip',
  backgroundColor: 'phoneticBg',
  fontSize: 'control',
  color: 'inkMuted',
  lineHeight: 1.45,
  overflowWrap: 'anywhere',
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
  paddingBlockStart: '2px',
})

export const actionGroup = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'snug',
})

export const speakAction = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '40px',
  paddingInline: '14px',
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
  '&:active': { transform: 'scale(0.96)' },
})

export const secondaryAction = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '40px',
  paddingInline: '12px',
  fontSize: 'control',
  fontWeight: 500,
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
})

export const refineRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'snug',
})

export const refineChip = style({
  minBlockSize: '36px',
  paddingInline: '12px',
  fontSize: 'small',
  fontWeight: 500,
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
  inlineSize: '68px',
  blockSize: '68px',
  borderRadius: 'inner',
  overflow: 'clip',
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
  inlineSize: '22px',
  blockSize: '22px',
  borderRadius: 'pill',
  borderWidth: '0',
  backgroundColor: 'ink',
  color: 'surface',
  fontSize: 'small',
  fontWeight: 700,
  cursor: 'pointer',
})
