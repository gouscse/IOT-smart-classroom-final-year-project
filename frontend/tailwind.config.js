/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Semantic design token mappings to CSS variables
        surface: 'var(--background)',
        background: 'var(--background)',
        card: 'var(--card)',
        line: 'var(--border)',
        border: 'var(--border)',
        content: 'var(--text)',
        text: 'var(--text)',
        muted: 'var(--muted)',
        primary: 'var(--primary)',
        accent: 'var(--accent)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        error: 'var(--error)',
        'chart-1': 'var(--chart-1)',
        'chart-2': 'var(--chart-2)',
        navy: 'var(--navy)',

        // Fallback / palette references from PROJECT_CONTEXT
        palette: {
          navy: '#0B1F3A',
          blue: '#2563EB',
          teal: '#0EA5A4',
          bgLight: '#F6F8FB',
          cardLight: '#FFFFFF',
          borderLight: '#E3E8EF',
          textLight: '#111827',
          mutedLight: '#6B7280',
          bgDark: '#0B1220',
          cardDark: '#111A2B',
          borderDark: '#1F2A3D',
          textDark: '#E5E7EB',
          mutedDark: '#94A3B8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      borderRadius: {
        card: '12px',
      },
      spacing: {
        page: '24px',
        'page-mobile': '16px',
      },
      transitionDuration: {
        subtle: '150ms',
      },
      fontVariantNumeric: {
        tabular: 'tabular-nums',
      },
    },
  },
  plugins: [],
};
