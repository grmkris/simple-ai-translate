import { defineConfig } from 'zyzz'

export const { style, vars } = defineConfig({
  id: 'sat',
  output: 'html',
  vars: {
    color: {
      canvas: { light: '#f7f8fa', dark: '#0e1117' },
      surface: { light: '#ffffff', dark: '#161b24' },
      surfaceMuted: { light: '#eff2f7', dark: '#1e2532' },
      surfaceHover: { light: '#e4e9f2', dark: '#273041' },
      ink: { light: '#0f172a', dark: '#f1f5f9' },
      inkMuted: { light: '#526074', dark: '#94a3b8' },
      border: { light: '#dce2ec', dark: '#283142' },
      accent: { light: '#1d4ed8', dark: '#60a5fa' },
      accentHover: { light: '#1e40af', dark: '#93c5fd' },
      onAccent: { light: '#ffffff', dark: '#0b1220' },
      live: { light: '#0f766e', dark: '#2dd4bf' },
      liveBg: { light: '#ccfbf1', dark: '#13312f' },
      danger: { light: '#b91c1c', dark: '#f87171' },
      dangerBg: { light: '#fee2e2', dark: '#3b181b' },
      imageOutline: { light: 'oklch(0 0 0 / 0.1)', dark: 'oklch(1 0 0 / 0.1)' },
      focus: { light: '#1d4ed8', dark: '#93c5fd' },
    },
    fontFamily: {
      sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    },
    fontSize: {
      brand: '16px',
      heading: 'clamp(22px, 20px + 0.8vw, 28px)',
      translation: 'clamp(18px, 17px + 0.35vw, 21px)',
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
      section: '20px',
    },
    radius: {
      chip: '10px',
      inner: '12px',
      card: '18px',
      composer: '20px',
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
      card: '0 1px 2px light-dark(oklch(0 0 0 / 0.05), oklch(0 0 0 / 0.35)), 0 8px 24px light-dark(oklch(0 0 0 / 0.04), oklch(0 0 0 / 0.25))',
      composer:
        '0 2px 6px light-dark(oklch(0 0 0 / 0.06), oklch(0 0 0 / 0.4)), 0 16px 36px light-dark(oklch(0 0 0 / 0.06), oklch(0 0 0 / 0.3))',
    },
  },
})
