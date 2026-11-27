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
  paddingBlockStart: '12px',
  paddingBlockEnd: '6px',
  paddingInline: '14px',
  backgroundColor: 'canvas',
})

export const topBarInner = style({
  inlineSize: '100%',
  maxInlineSize: '680px',
  marginInline: 'auto',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
  minInlineSize: '0',
})

export const touchControl = style({
  position: 'relative',
  borderWidth: '0',
  borderRadius: 'pill',
  color: 'ink',
  cursor: 'pointer',
  flexShrink: 0,
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&::after': { content: '""', position: 'absolute', inset: 'min(0px, (100% - 44px) / 2)' },
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceHover' },
  },
})

export const modelsTrigger = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '34px',
  paddingInline: '12px',
  backgroundColor: 'surface',
  fontSize: 'small',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  boxShadow: 'control',
})

export const iconPillButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  inlineSize: '34px',
  blockSize: '34px',
  backgroundColor: 'surface',
  boxShadow: 'control',
})

export const iconPillDot = style({
  position: 'absolute',
  insetBlockStart: '5px',
  insetInlineEnd: '5px',
  inlineSize: '6px',
  blockSize: '6px',
  borderRadius: 'pill',
  backgroundColor: 'cobalt',
})

export const utilityRow = style({
  display: 'flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  gap: 'tight',
  flexShrink: 0,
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
  whiteSpace: 'nowrap',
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
  whiteSpace: 'nowrap',
})

export const statusPillButton = style({
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '34px',
  paddingInline: '12px',
  borderRadius: 'pill',
  fontSize: 'small',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  backgroundColor: 'cobaltBg',
  color: 'cobalt',
  borderWidth: '0',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&::after': { content: '""', position: 'absolute', inset: 'min(0px, (100% - 44px) / 2)' },
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'cobaltHover' },
  },
})

export const ghostButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minBlockSize: '34px',
  paddingInline: '12px',
  fontSize: 'small',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  backgroundColor: 'surfaceMuted',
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
  paddingBlockStart: '12px',
  paddingBlockEnd: '28px',
  paddingInline: '14px',
  maskImage: 'linear-gradient(to bottom, black calc(100% - 26px), transparent 100%)',
})

export const threadInner = style({
  inlineSize: '100%',
  minBlockSize: '100%',
  maxInlineSize: '680px',
  marginInline: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 'section',
  minInlineSize: '0',
})

export const emptyState = style({
  marginBlockStart: 'auto',
  paddingBlockStart: '16px',
  paddingBlockEnd: '8px',
  display: 'grid',
  gap: 'grid',
  justifyItems: 'start',
  inlineSize: '100%',
  minInlineSize: '0',
})

export const emptyHeading = style({
  fontSize: 'heading',
  fontWeight: 700,
  letterSpacing: '-0.03em',
  lineHeight: 1.12,
})

export const emptyBody = style({
  color: 'inkMuted',
  maxInlineSize: '42ch',
  fontSize: 'body',
  lineHeight: 1.45,
})

export const starterList = style({
  display: 'grid',
  inlineSize: '100%',
  backgroundColor: 'surface',
  borderRadius: 'card',
  boxShadow: 'card',
  overflow: 'clip',
})

export const starterRow = style({
  inlineSize: '100%',
  minInlineSize: '0',
  minBlockSize: '50px',
  paddingInline: '16px',
  paddingBlock: '13px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'related',
  fontSize: 'control',
  fontWeight: 500,
  lineHeight: 1.35,
  backgroundColor: 'transparent !custom',
  borderWidth: '0',
  borderBlockEndWidth: '1px',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'border',
  cursor: 'pointer',
  textAlign: 'start',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:last-child': { borderBlockEndWidth: '0' },
  '&:active': { backgroundColor: 'surfaceMuted', transform: 'scale(0.99)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceMuted' },
  },
})

export const starterChevron = style({
  color: 'inkMuted',
  flexShrink: 0,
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
  backgroundColor: 'cobaltBg',
  color: 'cobalt',
  borderWidth: '0',
  borderRadius: 'pill',
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'cobaltHover' },
  },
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
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceHover' },
  },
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
  borderWidth: '0',
  borderRadius: 'pill',
  boxShadow: 'control',
  cursor: 'pointer',
  transitionProperty: 'background-color, color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceMuted', color: 'ink' },
  },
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
