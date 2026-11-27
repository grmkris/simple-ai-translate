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
    MozOsxFontSmoothing: 'grayscale',
    textSizeAdjust: '100%',
  },
  '*, *::before, *::after': { boxSizing: 'border-box' },
  'html, body, #root': {
    height: '100%',
    width: '100%',
    margin: '0',
    overflowX: 'clip',
  },
  'h1, h2, p': { margin: '0' },
  'h1, h2': { textWrap: 'balance' },
  p: { textWrap: 'pretty' },
  'button, select, textarea, input': {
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
