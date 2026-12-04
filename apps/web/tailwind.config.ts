import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0C1014',
        base: '#11161B',
        surface: '#191F25',
        panel: '#151B20',
        line: '#293139',
        'line-strong': '#39434C',
        ink: '#F8FAFC',
        muted: '#94A3B8',
        faint: '#64748B',
        brand: { DEFAULT: '#78AAA6', strong: '#5D918D', soft: '#294A48' },
        accent: '#91B7B2',
        primary: '#708B99',
        secondary: '#9889A5',
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      fontFamily: { sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'] },
      boxShadow: {
        glow: '0 0 0 1px rgba(120,170,166,0.25), 0 4px 14px rgba(0,0,0,0.2)',
        'glow-sm': '0 2px 8px rgba(0,0,0,0.18)',
        panel: '0 1px 2px rgba(0,0,0,0.18)',
      },
      borderRadius: { xl2: '1.125rem' },
    },
  },
  plugins: [],
} satisfies Config;
