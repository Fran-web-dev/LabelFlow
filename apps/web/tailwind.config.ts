import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#070B16',
        base: '#0B1020',
        surface: '#111827',
        panel: '#0F1628',
        line: '#1E2A44',
        'line-strong': '#2B3A5C',
        ink: '#F8FAFC',
        muted: '#94A3B8',
        faint: '#64748B',
        brand: { DEFAULT: '#38BDF8', strong: '#0EA5E9', soft: '#0C4A6E' },
        accent: '#22D3EE',
        primary: '#6366F1',
        secondary: '#8B5CF6',
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      fontFamily: { sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'] },
      boxShadow: {
        glow: '0 0 0 1px rgba(56,189,248,0.55), 0 0 28px rgba(56,189,248,0.35)',
        'glow-sm': '0 0 14px rgba(56,189,248,0.45)',
        panel: '0 1px 0 rgba(255,255,255,0.03) inset, 0 12px 32px rgba(0,0,0,0.35)',
      },
      borderRadius: { xl2: '1.125rem' },
    },
  },
  plugins: [],
} satisfies Config;
