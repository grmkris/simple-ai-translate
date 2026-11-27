import { style } from './zyzz.config.ts'

export const modeGroup = style({
  display: 'inline-grid',
  gridAutoFlow: 'column',
  gridAutoColumns: '1fr',
  padding: '2px',
  borderRadius: 'pill',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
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

export const composerDock = style({
  paddingBlock: '12px',
  paddingInline: '16px',
  backgroundColor: 'canvas',
  display: 'grid',
  gap: 'snug',
})

export const composerBox = style({
  inlineSize: '100%',
  maxInlineSize: '740px',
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
  display: 'flex',
  alignItems: 'flex-end',
  gap: 'snug',
})

export const attachLabel = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minBlockSize: '44px',
  paddingInline: '13px',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
  fontSize: 'control',
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0,
  transitionProperty: 'background-color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.96)' },
})

export const voiceControlGroup = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'tight',
  flexShrink: 0,
})

export const micButton = style({
  minBlockSize: '44px',
  paddingInline: '13px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  fontSize: 'control',
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0,
  userSelect: 'none',
  touchAction: 'none',
  transitionProperty: 'background-color, color, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'surfaceHover' },
  '&:active': { transform: 'scale(0.97)' },
})

export const micButtonListening = style({
  minBlockSize: '44px',
  paddingInline: '14px',
  borderWidth: '0',
  borderRadius: 'inner',
  backgroundColor: 'dangerBg',
  color: 'danger',
  fontSize: 'control',
  fontWeight: 700,
  cursor: 'pointer',
  flexShrink: 0,
  userSelect: 'none',
  touchAction: 'none',
  transform: 'scale(1.03)',
})

export const hiddenInput = style({
  position: 'absolute',
  inlineSize: '1px',
  blockSize: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
})

export const composerTextarea = style({
  flex: '1 1 auto',
  minInlineSize: '0',
  minBlockSize: '44px',
  maxBlockSize: '160px',
  paddingBlock: '10px',
  paddingInline: '10px',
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
  flexShrink: 0,
  transitionProperty: 'background-color, opacity, transform',
  transitionDuration: 'press',
  transitionTimingFunction: 'standard',
  '&:hover': { backgroundColor: 'accentHover' },
  '&:active': { transform: 'scale(0.96)' },
  '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
})

export const dockFooter = style({
  inlineSize: '100%',
  maxInlineSize: '740px',
  marginInline: 'auto',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'snug',
  paddingInline: '4px',
})

export const showOverlay = style({
  position: 'fixed',
  inset: '0',
  backgroundColor: 'backdrop',
  display: 'grid',
  placeItems: 'center',
  padding: '20px',
  zIndex: 50,
})

export const showCard = style({
  inlineSize: '100%',
  maxInlineSize: '720px',
  padding: '32px',
  borderRadius: 'card',
  backgroundColor: 'surface',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  boxShadow: 'composer',
  display: 'grid',
  gap: 'section',
})

export const showCardText = style({
  fontSize: 'showCard',
  fontWeight: 700,
  letterSpacing: '-0.03em',
  lineHeight: 1.15,
  overflowWrap: 'anywhere',
})
