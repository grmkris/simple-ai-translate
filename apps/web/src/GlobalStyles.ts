import { global } from 'zyzz/web'
import { vars } from './zyzz.config.ts'

global({
  ':root': {
    colorScheme: 'light dark',
    fontFamily: vars.fontFamily.sans,
    fontSize: vars.fontSize.body,
    backgroundColor: vars.color.canvas,
    color: vars.color.ink,
    lineHeight: 1.5,
    fontSynthesis: 'none',
    WebkitFontSmoothing: 'antialiased',
  },
  '*': { boxSizing: 'border-box' },
  body: { margin: '0' },
  'h1, h2, p': { margin: '0' },
  'button, select, textarea': {
    font: 'inherit',
    color: 'inherit',
    touchAction: 'manipulation',
  },
  ':focus-visible': {
    outlineWidth: '2px',
    outlineStyle: 'solid',
    outlineColor: vars.color.focus,
    outlineOffset: '2px',
  },
  '@media (prefers-reduced-motion: reduce)': {
    '*, ::before, ::after': {
      animationDuration: '0.01ms !important',
      animationIterationCount: '1 !important',
      transitionDuration: '0.01ms !important',
      scrollBehavior: 'auto !important',
    },
  },
})
