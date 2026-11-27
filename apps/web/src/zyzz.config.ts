import { defineConfig } from 'zyzz'

export const { style, vars } = defineConfig({
  id: 'sat',
  output: 'html',
  vars: {
    color: {
      canvas: { light: 'oklch(0.972 0.004 240)', dark: 'oklch(0.135 0.008 255)' },
      surface: { light: 'oklch(1 none none)', dark: 'oklch(0.185 0.010 255)' },
      surfaceMuted: { light: 'oklch(0.942 0.006 240)', dark: 'oklch(0.232 0.012 255)' },
      surfaceHover: { light: 'oklch(0.912 0.008 240)', dark: 'oklch(0.275 0.014 255)' },
      ink: { light: 'oklch(0.175 0.012 255)', dark: 'oklch(0.955 0.005 240)' },
      inkMuted: { light: 'oklch(0.47 0.012 250)', dark: 'oklch(0.68 0.012 250)' },
      border: { light: 'oklch(0.885 0.007 240)', dark: 'oklch(0.275 0.012 255)' },
      accent: { light: 'oklch(0.185 0.014 255)', dark: 'oklch(0.955 0.005 240)' },
      accentHover: { light: 'oklch(0.27 0.014 255)', dark: 'oklch(0.86 0.008 240)' },
      onAccent: { light: 'oklch(0.99 none none)', dark: 'oklch(0.145 0.010 255)' },
      live: { light: 'oklch(0.44 0.11 164)', dark: 'oklch(0.75 0.13 164)' },
      liveBg: { light: 'oklch(0.94 0.035 164)', dark: 'oklch(0.24 0.045 164)' },
      liveHover: { light: 'oklch(0.90 0.05 164)', dark: 'oklch(0.29 0.055 164)' },
      phoneticBg: { light: 'oklch(0.962 0.006 240)', dark: 'oklch(0.212 0.012 255)' },
      danger: { light: 'oklch(0.55 0.20 27)', dark: 'oklch(0.71 0.19 25)' },
      dangerBg: { light: 'oklch(0.94 0.045 27)', dark: 'oklch(0.26 0.075 25)' },
      backdrop: { light: 'oklch(0.14 none none / 0.52)', dark: 'oklch(0 none none / 0.76)' },
      imageOutline: { light: 'oklch(0 none none / 0.1)', dark: 'oklch(1 none none / 0.1)' },
      focus: { light: 'oklch(0.44 0.11 164)', dark: 'oklch(0.75 0.13 164)' },
    },
    fontFamily: {
      sans: "'SF Pro Display', 'SF Pro Text', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    },
    fontSize: {
      heading: 'clamp(24px, 21px + 1.2vw, 32px)',
      translation: 'clamp(24px, 21px + 0.9vw, 32px)',
      showCard: 'clamp(34px, 7vw, 56px)',
      body: '16px',
      control: '14px',
      small: '13px',
    },
    gap: {
      hairline: '4px',
      tight: '6px',
      snug: '8px',
      related: '12px',
      grid: '16px',
      section: '24px',
    },
    radius: {
      chip: '10px',
      inner: '14px',
      card: '20px',
      composer: '24px',
      pill: '999px',
    },
    transitionDuration: {
      press: '120ms',
      fast: '160ms',
    },
    ease: {
      standard: 'cubic-bezier(0.2, 0, 0, 1)',
    },
    shadow: {
      card: '0 1px 2px light-dark(oklch(0 none none / 0.05), oklch(0 none none / 0.45)), 0 12px 32px light-dark(oklch(0 none none / 0.05), oklch(0 none none / 0.30))',
      composer:
        '0 2px 8px light-dark(oklch(0 none none / 0.06), oklch(0 none none / 0.50)), 0 20px 44px light-dark(oklch(0 none none / 0.08), oklch(0 none none / 0.38))',
    },
  },
})
