/** @type {import('tailwindcss').Config} */

// crm-* colors resolve to CSS variables defined in src/styles/crm-tokens.css.
// The -rgb variables hold "R G B" channels so the <alpha-value> placeholder
// lets utilities like bg-crm-primary/10 keep working while the active theme
// (data-crm-theme) drives the actual color.
// The -dim colors are pre-baked translucent tints consumed as-is.
const c = (name) => `rgb(var(--crm-${name}-rgb) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Base surfaces
        'crm-bg': c('bg'),
        'crm-bg-alt': c('bg-alt'),
        'crm-bg-card': c('bg-card'),
        'crm-bg-hover': c('bg-hover'),
        'crm-surface': c('surface'),
        'crm-surface-2': c('surface-2'),

        // Borders
        'crm-border': c('border'),
        'crm-border-subtle': c('border-subtle'),
        'crm-border-strong': c('border-strong'),

        // Text
        'crm-text': c('text'),
        'crm-text-dim': c('text-dim'),
        'crm-text-bright': c('text-bright'),
        'crm-text-muted': c('text-muted'),

        // Accents
        'crm-primary': c('primary'),
        'crm-primary-hover': c('primary-hover'),
        'crm-primary-dim': 'var(--crm-primary-dim)',

        'crm-success': c('success'),
        'crm-success-hover': c('success-hover'),
        'crm-success-dim': 'var(--crm-success-dim)',

        'crm-warning': c('warning'),
        'crm-warning-hover': c('warning-hover'),
        'crm-warning-dim': 'var(--crm-warning-dim)',

        'crm-danger': c('danger'),
        'crm-danger-hover': c('danger-hover'),
        'crm-danger-dim': 'var(--crm-danger-dim)',

        'crm-purple': c('purple'),
        'crm-purple-dim': 'var(--crm-purple-dim)',
        'crm-cyan': c('cyan'),
        'crm-cyan-dim': 'var(--crm-cyan-dim)',
        'crm-gold': c('gold'),
        'crm-gold-dim': 'var(--crm-gold-dim)',

        /* Aliases so pages written with storefront token names inherit the CRM palette. */
        border: c('border'),
        input: c('border-strong'),
        ring: c('primary'),
        background: c('bg'),
        foreground: c('text'),
        primary: {
          DEFAULT: c('primary'),
          foreground: '#ffffff',
        },
        muted: {
          DEFAULT: c('bg-hover'),
          foreground: c('text-dim'),
        },
        card: {
          DEFAULT: c('bg-card'),
          foreground: c('text-bright'),
        },
      },
      fontFamily: {
        sans: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        bengali: ['"Hind Siliguri"', 'Noto Sans Bengali', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '1.15rem',
        lg: '0.9rem',
        md: '0.7rem',
        sm: '0.45rem',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(75, 0, 75, 0.05)',
        md: '0 8px 24px rgba(75, 0, 75, 0.08)',
        lg: '0 18px 40px rgba(75, 0, 75, 0.12)',
        xl: '0 24px 48px rgba(75, 0, 75, 0.14)',
        '2xl': '0 28px 60px rgba(75, 0, 75, 0.16)',
      },
    },
  },
  plugins: [],
};
