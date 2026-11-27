import { defineConfig } from 'zyzz'

export const { style, vars } = defineConfig({
  id: 'sat',
  output: 'html',
  vars: {
    color: {
      canvas: { light: 'oklch(0.968 0.004 250)', dark: 'oklch(0.148 0.010 258)' },
      surface: { light: 'oklch(0.996 0.002 250)', dark: 'oklch(0.198 0.011 258)' },
      surfaceMuted: { light: 'oklch(0.940 0.006 250)', dark: 'oklch(0.242 0.012 258)' },
      surfaceHover: { light: 'oklch(0.908 0.008 250)', dark: 'oklch(0.282 0.014 258)' },
      ink: { light: 'oklch(0.175 0.014 258)', dark: 'oklch(0.955 0.005 248)' },
      inkMuted: { light: 'oklch(0.47 0.014 254)', dark: 'oklch(0.68 0.014 252)' },
      border: { light: 'oklch(0.885 0.008 250)', dark: 'oklch(0.295 0.014 258)' },
      accent: { light: 'oklch(0.19 0.016 258)', dark: 'oklch(0.955 0.005 248)' },
      accentHover: { light: 'oklch(0.28 0.016 258)', dark: 'oklch(0.87 0.008 248)' },
      onAccent: { light: 'oklch(0.99 none none)', dark: 'oklch(0.15 0.010 258)' },
      cobalt: { light: 'oklch(0.48 0.165 256)', dark: 'oklch(0.72 0.145 250)' },
      cobaltBg: { light: 'oklch(0.935 0.032 256)', dark: 'oklch(0.255 0.055 254)' },
      cobaltHover: { light: 'oklch(0.895 0.048 256)', dark: 'oklch(0.305 0.068 254)' },
      live: { light: 'oklch(0.48 0.115 156)', dark: 'oklch(0.73 0.125 156)' },
      liveBg: { light: 'oklch(0.945 0.032 156)', dark: 'oklch(0.238 0.042 156)' },
      phoneticBg: { light: 'oklch(0.958 0.006 250)', dark: 'oklch(0.222 0.012 258)' },
      danger: { light: 'oklch(0.55 0.20 27)', dark: 'oklch(0.71 0.19 25)' },
      dangerBg: { light: 'oklch(0.94 0.045 27)', dark: 'oklch(0.26 0.075 25)' },
      backdrop: { light: 'oklch(0.14 0.01 258 / 0.44)', dark: 'oklch(0.05 0.01 258 / 0.72)' },
      imageOutline: { light: 'oklch(0 none none / 0.1)', dark: 'oklch(1 none none / 0.1)' },
      focus: { light: 'oklch(0.48 0.165 256)', dark: 'oklch(0.72 0.145 250)' },
    },
    fontFamily: {
      sans: "'SF Pro Display', 'SF Pro Text', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    },
    fontSize: {
      heading: 'clamp(26px, 22px + 1.2vw, 34px)',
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
      chip: '12px',
      inner: '14px',
      card: '22px',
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
      card: '0 0 0 1px light-dark(oklch(0 none none / 0.06), oklch(1 none none / 0.07)), 0 2px 6px light-dark(oklch(0 none none / 0.04), oklch(0 none none / 0.32)), 0 14px 32px light-dark(oklch(0 none none / 0.04), oklch(0 none none / 0.24))',
      composer:
        '0 0 0 1px light-dark(oklch(0 none none / 0.08), oklch(1 none none / 0.09)), 0 4px 12px light-dark(oklch(0 none none / 0.06), oklch(0 none none / 0.42)), 0 20px 44px light-dark(oklch(0 none none / 0.07), oklch(0 none none / 0.36))',
      control:
        '0 0 0 1px light-dark(oklch(0 none none / 0.07), oklch(1 none none / 0.08)), 0 1px 2px light-dark(oklch(0 none none / 0.05), oklch(0 none none / 0.35))',
    },
  },
})
