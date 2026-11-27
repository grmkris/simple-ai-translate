import { defineConfig } from 'zyzz'

export const { style, vars } = defineConfig({
  id: 'sat',
  output: 'html',
  vars: {
    color: {
      canvas: { light: '#f5f3ee', dark: '#101113' },
      surface: { light: '#ffffff', dark: '#17191d' },
      surfaceMuted: { light: '#ebe7df', dark: '#21242a' },
      surfaceHover: { light: '#e1dcd1', dark: '#2a2e36' },
      ink: { light: '#171614', dark: '#f3f2ee' },
      inkMuted: { light: '#645f57', dark: '#9a9e9f' },
      border: { light: '#ddd7cc', dark: '#2c3038' },
      accent: { light: '#171614', dark: '#f3f2ee' },
      accentHover: { light: '#2f2d29', dark: '#dedbd2' },
      onAccent: { light: '#ffffff', dark: '#101113' },
      live: { light: '#0d6e5b', dark: '#34d399' },
      liveBg: { light: '#dcf5ee', dark: '#112e27' },
      liveHover: { light: '#c7ecdf', dark: '#184036' },
      phoneticBg: { light: '#f3efe6', dark: '#1d2026' },
      danger: { light: '#b42318', dark: '#f87171' },
      dangerBg: { light: '#fee4e2', dark: '#3a1a1d' },
      backdrop: { light: 'oklch(0.14 0 0 / 0.56)', dark: 'oklch(0 0 0 / 0.72)' },
      imageOutline: { light: 'oklch(0 0 0 / 0.1)', dark: 'oklch(1 0 0 / 0.12)' },
      focus: { light: '#0d6e5b', dark: '#34d399' },
    },
    fontFamily: {
      sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    fontSize: {
      brand: '15px',
      heading: 'clamp(22px, 20px + 0.9vw, 30px)',
      translation: 'clamp(22px, 20px + 0.65vw, 28px)',
      showCard: 'clamp(34px, 6vw, 56px)',
      body: '16px',
      control: '14px',
      small: '12px',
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
      inner: '12px',
      card: '20px',
      composer: '22px',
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
      card: '0 1px 2px light-dark(oklch(0 0 0 / 0.04), oklch(0 0 0 / 0.4)), 0 10px 28px light-dark(oklch(0 0 0 / 0.05), oklch(0 0 0 / 0.28))',
      composer:
        '0 2px 8px light-dark(oklch(0 0 0 / 0.06), oklch(0 0 0 / 0.45)), 0 18px 40px light-dark(oklch(0 0 0 / 0.07), oklch(0 0 0 / 0.35))',
    },
  },
})
