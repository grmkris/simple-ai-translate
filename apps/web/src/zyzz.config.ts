import { defineConfig } from 'zyzz'

export const { style, vars } = defineConfig({
  id: 'sat',
  output: 'html',
  vars: {
    color: {
      canvas: { light: '#f6f4ef', dark: '#141311' },
      surface: { light: '#ffffff', dark: '#1d1b18' },
      surfaceMuted: { light: '#ece8df', dark: '#272420' },
      ink: { light: '#191714', dark: '#f2efe9' },
      inkMuted: { light: '#5c564e', dark: '#b3aba0' },
      border: { light: '#dcd5c9', dark: '#36312b' },
      accent: { light: '#1e4ed8', dark: '#7aa2ff' },
      onAccent: { light: '#ffffff', dark: '#111318' },
      focus: { light: '#1e4ed8', dark: '#8fb2ff' },
    },
    fontFamily: {
      sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    fontSize: {
      title: 'clamp(28px, 24px + 1.2vw, 38px)',
      heading: '18px',
      body: '16px',
      label: '14px',
      small: '13px',
    },
    gap: {
      tight: '6px',
      related: '12px',
      grid: '16px',
      section: '24px',
      page: '32px',
    },
    radius: {
      field: '10px',
      panel: '16px',
      pill: '999px',
    },
    transitionDuration: {
      fast: '140ms',
      normal: '200ms',
    },
    ease: {
      standard: 'cubic-bezier(0.2, 0, 0, 1)',
    },
    shadow: {
      card: '0 1px 2px light-dark(oklch(0 0 0 / 0.05), oklch(0 0 0 / 0.3)), 0 12px 28px light-dark(oklch(0 0 0 / 0.06), oklch(0 0 0 / 0.35))',
    },
  },
})
