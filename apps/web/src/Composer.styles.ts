import { style } from './zyzz.config.ts'

export const langDock = style({
  inlineSize: '100%',
  maxInlineSize: '680px',
  marginInline: 'auto',
  display: 'grid',
  gap: 'tight',
  minInlineSize: '0',
})

export const langPill = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
  alignItems: 'center',
  gap: 'hairline',
  inlineSize: '100%',
  padding: '3px',
  backgroundColor: 'surfaceMuted',
  borderRadius: 'pill',
  boxShadow: 'control',
})

export const langField = style({
  display: 'flex',
  alignItems: 'center',
  gap: 'snug',
  minInlineSize: '0',
  paddingInlineStart: '12px',
})

export const langSelect = style({
  flex: '1 1 0',
  inlineSize: '100%',
  minInlineSize: '0',
  minBlockSize: '34px',
  paddingInlineEnd: '6px',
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
  inlineSize: '32px',
  blockSize: '32px',
  backgroundColor: 'surface',
  boxShadow: 'control',
})

export const activeChipsRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'tight',
  paddingInline: '2px',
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
  gap: 'tight',
  minBlockSize: '28px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '0',
  backgroundColor: 'surface',
  boxShadow: 'control',
  color: 'ink',
  fontSize: 'small',
  fontWeight: 500,
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceHover' },
  },
})

export const activeChipLive = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  minBlockSize: '28px',
  paddingInline: '10px',
  borderRadius: 'pill',
  borderWidth: '0',
  backgroundColor: 'cobaltBg',
  color: 'cobalt',
  fontSize: 'small',
  fontWeight: 600,
  cursor: 'pointer',
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'cobaltHover' },
  },
})

export const addLangSelect = style({
  minBlockSize: '32px',
  paddingInlineStart: '12px',
  paddingInlineEnd: '8px',
  borderRadius: 'pill',
  borderWidth: '1px',
  borderStyle: 'dashed',
  borderColor: 'border',
  backgroundColor: 'surface',
  color: 'ink',
  fontSize: 'small',
  fontWeight: 500,
  cursor: 'pointer',
})

export const switchTrack = style({
  display: 'inline-flex',
  alignItems: 'center',
  inlineSize: '40px',
  blockSize: '24px',
  padding: '2px',
  borderWidth: '0',
  borderRadius: 'pill',
  backgroundColor: 'border',
  cursor: 'pointer',
  flexShrink: 0,
  transitionProperty: 'background-color',
  transitionDuration: 'fast',
  transitionTimingFunction: 'standard',
  '&[data-checked]': { backgroundColor: 'cobalt' },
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
  '&[data-checked]': { transform: 'translateX(16px)' },
})

export const modeGroup = style({
  display: 'inline-grid',
  gridAutoFlow: 'column',
  gridAutoColumns: '1fr',
  padding: '2px',
  borderRadius: 'pill',
  backgroundColor: 'surface',
  boxShadow: 'control',
  flexShrink: 0,
})

export const modeOption = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minBlockSize: '30px',
  paddingInline: '12px',
  borderWidth: '0',
  borderRadius: 'pill',
  backgroundColor: 'transparent !custom',
  fontSize: 'small',
  fontWeight: 600,
  color: 'inkMuted',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  transitionProperty: 'color, background-color',
  transitionDuration: 'fast',
  transitionTimingFunction: 'standard',
  '&[data-checked]': {
    backgroundColor: 'accent',
    color: 'onAccent',
  },
})

export const composerDock = style({
  inlineSize: '100%',
  paddingBlockStart: '4px',
  paddingBlockEnd: '14px',
  paddingInline: '14px',
  backgroundColor: 'canvas',
  display: 'grid',
  gap: 'snug',
})

export const composerBox = style({
  inlineSize: '100%',
  maxInlineSize: '680px',
  marginInline: 'auto',
  padding: '10px',
  borderRadius: 'composer',
  backgroundColor: 'surface',
  boxShadow: 'composer',
  display: 'grid',
  gap: 'snug',
  minInlineSize: '0',
})

export const composerTextarea = style({
  inlineSize: '100%',
  minInlineSize: '0',
  fieldSizing: 'content',
  minBlockSize: '40px',
  maxBlockSize: '140px',
  paddingBlock: '6px',
  paddingInline: '6px',
  borderWidth: '0',
  borderRadius: 'chip',
  backgroundColor: 'transparent !custom',
  resize: 'none',
  fontSize: 'body',
  lineHeight: 1.4,
})

export const composerActionRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 'snug',
  minInlineSize: '0',
})

export const attachLabel = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  inlineSize: '44px',
  blockSize: '44px',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  cursor: 'pointer',
  flexShrink: 0,
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceHover' },
  },
})

export const voiceControlGroup = style({
  flex: '1 1 0',
  minInlineSize: '0',
  display: 'flex',
  alignItems: 'center',
  gap: 'tight',
})

export const micButton = style({
  flex: '1 1 0',
  minInlineSize: '0',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'snug',
  minBlockSize: '44px',
  paddingInline: '14px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  fontSize: 'control',
  fontWeight: 600,
  cursor: 'pointer',
  userSelect: 'none',
  touchAction: 'none',
  whiteSpace: 'nowrap',
  overflow: 'clip',
  transitionProperty: 'background-color, color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover': { backgroundColor: 'surfaceHover' },
  },
})

export const micButtonListening = style({
  flex: '1 1 0',
  minInlineSize: '0',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'snug',
  minBlockSize: '44px',
  paddingInline: '14px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'dangerBg',
  color: 'danger',
  fontSize: 'control',
  fontWeight: 700,
  cursor: 'pointer',
  userSelect: 'none',
  touchAction: 'none',
  whiteSpace: 'nowrap',
  overflow: 'clip',
  transform: 'scale(0.98)',
})

export const spacer = style({
  flex: '1 1 0',
})

export const hiddenInput = style({
  position: 'absolute',
  inlineSize: '1px',
  blockSize: '1px',
  overflow: 'clip',
  clipPath: 'inset(50%)',
})

export const sendButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  inlineSize: '44px',
  blockSize: '44px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'accent',
  color: 'onAccent',
  cursor: 'pointer',
  flexShrink: 0,
  transitionProperty: 'background-color, opacity, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.35, cursor: 'not-allowed' },
  '@media (hover: hover) and (pointer: fine)': {
    '&:hover:not(:disabled)': { backgroundColor: 'accentHover' },
  },
})

export const showOverlay = style({
  position: 'fixed',
  inset: '0',
  backgroundColor: 'backdrop',
  backdropFilter: 'blur(8px)',
  display: 'grid',
  placeItems: 'center',
  padding: '16px',
  zIndex: 50,
  '@media (max-width: 520px)': {
    alignContent: 'end',
    padding: '10px',
  },
})

export const showCard = style({
  inlineSize: '100%',
  maxInlineSize: '680px',
  padding: '28px',
  borderRadius: 'composer',
  backgroundColor: 'surface',
  boxShadow: 'composer',
  display: 'grid',
  gap: 'section',
})

export const showCardText = style({
  fontSize: 'showCard',
  fontWeight: 700,
  letterSpacing: '-0.03em',
  lineHeight: 1.12,
  overflowWrap: 'anywhere',
})
