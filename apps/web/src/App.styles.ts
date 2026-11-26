import { style } from './zyzz.config.ts'

export const page = style({
  maxInlineSize: '960px',
  marginInline: 'auto',
  paddingBlock: '48px',
  paddingInline: '20px',
  display: 'grid',
  gap: 'page',
})

export const header = style({
  display: 'grid',
  gap: 'tight',
})

export const title = style({
  fontSize: 'title',
  lineHeight: 1.1,
  letterSpacing: '-0.02em',
  fontWeight: 650,
})

export const subtitle = style({
  color: 'inkMuted',
  fontSize: 'body',
})

export const card = style({
  backgroundColor: 'surface',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'panel',
  boxShadow: 'card',
  padding: '24px',
  display: 'grid',
  gap: 'section',
})

export const controls = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'end',
  gap: 'related',
})

export const fieldGroup = style({
  display: 'grid',
  gap: 'tight',
})

export const label = style({
  fontSize: 'label',
  fontWeight: 600,
  color: 'inkMuted',
})

export const select = style({
  minBlockSize: '42px',
  paddingInline: '12px',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'field',
})

export const panes = style({
  display: 'grid',
  gap: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
})

export const textarea = style({
  inlineSize: '100%',
  minBlockSize: '160px',
  padding: '14px',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'field',
  resize: 'vertical',
})

export const output = style({
  display: 'block',
  minBlockSize: '160px',
  padding: '14px',
  backgroundColor: 'surfaceMuted',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'field',
  whiteSpace: 'pre-wrap',
})

export const actions = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'related',
})

export const primaryButton = style({
  minBlockSize: '42px',
  paddingInline: '20px',
  backgroundColor: 'accent',
  color: 'onAccent',
  borderWidth: '0',
  borderRadius: 'pill',
  fontWeight: 600,
  cursor: 'pointer',
  transitionProperty: 'opacity, transform',
  transitionDuration: 'fast',
  transitionTimingFunction: 'standard',
  '&:disabled': {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
})

export const secondaryButton = style({
  minBlockSize: '42px',
  paddingInline: '14px',
  backgroundColor: 'surfaceMuted',
  color: 'ink',
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'border',
  borderRadius: 'field',
  fontWeight: 600,
  cursor: 'pointer',
})

export const meta = style({
  fontSize: 'small',
  color: 'inkMuted',
})
