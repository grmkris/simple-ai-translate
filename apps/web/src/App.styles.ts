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
  maxInlineSize: '860px',
  marginInline: 'auto',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'related',
})

export const brandRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 'snug',
})

export const brandTitle = style({
  fontSize: 'brand',
  fontWeight: 700,
  letterSpacing: '-0.015em',
})

export const controlsRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'snug',
})

export const langGroup = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'hairline',
})

export const select = style({
  minBlockSize: '40px',
  paddingInline: '10px',
  fontSize: 'control',
  fontWeight: 500,
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'inner',
  cursor: 'pointer',
})

export const ghostButton = style({
  minBlockSize: '40px',
  minInlineSize: '40px',
  paddingInline: '12px',
  fontSize: 'control',
  fontWeight: 600,
  color: 'ink',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'inner',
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
  '&[data-checked]': {
    backgroundColor: 'live',
  },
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
  '&[data-checked]': {
    transform: 'translateX(18px)',
  },
})

export const modeGroup = style({
  display: 'inline-grid',
  gridAutoFlow: 'column',
  gridAutoColumns: '1fr',
  padding: '3px',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
})

export const modeOption = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minBlockSize: '34px',
  paddingInline: '12px',
  borderWidth: '0',
  borderRadius: 'chip',
  backgroundColor: 'transparent !custom',
  fontSize: 'control',
  fontWeight: 600,
  color: 'inkMuted',
  cursor: 'pointer',
  transitionProperty: 'color, background-color',
  transitionDuration: 'fast',
  transitionTimingFunction: 'standard',
  '&[data-checked]': {
    backgroundColor: 'surface',
    color: 'ink',
    boxShadow: 'card',
  },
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
  maxInlineSize: '780px',
  marginInline: 'auto',
  display: 'grid',
  gap: 'grid',
})

export const emptyState = style({
  paddingBlockStart: '48px',
  display: 'grid',
  gap: 'section',
  justifyItems: 'start',
})

export const emptyHeading = style({
  fontSize: 'heading',
  fontWeight: 650,
  letterSpacing: '-0.02em',
  lineHeight: 1.2,
})

export const emptyBody = style({
  color: 'inkMuted',
  maxInlineSize: '54ch',
})

export const starterGrid = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'snug',
})

export const starterChip = style({
  minBlockSize: '44px',
  paddingInline: '14px',
  paddingBlock: '10px',
  fontSize: 'control',
  fontWeight: 500,
  backgroundColor: 'surface',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'chip',
  boxShadow: 'card',
  cursor: 'pointer',
  textAlign: 'start',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceMuted' },
  '&:active': { transform: 'scale(0.96)' },
})

export const userRow = style({
  display: 'flex',
  justifyContent: 'flex-end',
})

export const userBubble = style({
  maxInlineSize: '82%',
  paddingBlock: '12px',
  paddingInline: '16px',
  backgroundColor: 'accent',
  color: 'onAccent',
  borderRadius: 'card',
  display: 'grid',
  gap: 'snug',
})

export const assistantRow = style({
  display: 'flex',
  justifyContent: 'flex-start',
})

export const assistantCard = style({
  inlineSize: '100%',
  maxInlineSize: '92%',
  paddingBlock: '16px',
  paddingInline: '18px',
  backgroundColor: 'surface',
  borderRadius: 'card',
  boxShadow: 'card',
  display: 'grid',
  gap: 'related',
})

export const translationPrimary = style({
  fontSize: 'translation',
  fontWeight: 500,
  lineHeight: 1.45,
  whiteSpace: 'pre-wrap',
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
})

export const messageFooter = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
})

export const messageActions = style({
  display: 'flex',
  alignItems: 'center',
  gap: 'snug',
})

export const smallAction = style({
  minBlockSize: '38px',
  paddingInline: '12px',
  fontSize: 'small',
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

export const speakingBadge = style({
  display: 'inline-flex',
  alignItems: 'center',
  paddingBlock: '4px',
  paddingInline: '10px',
  borderRadius: 'pill',
  fontSize: 'small',
  fontWeight: 600,
  backgroundColor: 'liveBg',
  color: 'live',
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

export const composerDock = style({
  paddingBlock: '12px',
  paddingInline: '16px',
  backgroundColor: 'canvas',
})

export const composerBox = style({
  maxInlineSize: '780px',
  marginInline: 'auto',
  padding: '8px',
  borderRadius: 'composer',
  backgroundColor: 'surface',
  boxShadow: 'composer',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  display: 'grid',
  gap: 'snug',
})

export const composerInputRow = style({
  display: 'grid',
  gridTemplateColumns: 'auto 1fr auto',
  alignItems: 'end',
  gap: 'snug',
})

export const attachLabel = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minBlockSize: '44px',
  paddingInline: '14px',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
  fontSize: 'control',
  fontWeight: 600,
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const hiddenInput = style({
  position: 'absolute',
  inlineSize: '1px',
  blockSize: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
})

export const composerTextarea = style({
  inlineSize: '100%',
  minBlockSize: '44px',
  maxBlockSize: '160px',
  paddingBlock: '10px',
  paddingInline: '12px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'transparent !custom',
  resize: 'none',
  fontSize: 'body',
  lineHeight: 1.4,
})

export const sendButton = style({
  minBlockSize: '44px',
  paddingInline: '18px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'accent',
  color: 'onAccent',
  fontSize: 'control',
  fontWeight: 600,
  cursor: 'pointer',
  transitionProperty: 'background-color, opacity, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'accentHover' },
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.45, cursor: 'not-allowed' },
})
