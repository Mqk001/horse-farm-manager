import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        muted: 'rgb(var(--muted-rgb) / <alpha-value>)',
        faint: 'rgb(var(--faint-rgb) / <alpha-value>)',
        line: 'rgb(var(--line-rgb) / <alpha-value>)',
        control: 'rgb(var(--control-rgb) / <alpha-value>)',
        paper: 'rgb(var(--paper-rgb) / <alpha-value>)',
        canvas: 'rgb(var(--canvas-rgb) / <alpha-value>)',
        gold: 'rgb(var(--gold-rgb) / <alpha-value>)',
        'gold-ink': '#241c0d',
        'gold-soft': '#3d331c',
        success: '#add598',
        'success-soft': '#223a25',
        danger: '#f9ad98',
        'danger-soft': '#492821',
        info: '#afd0df',
        'info-soft': '#25383e',
      },
    },
  },
  plugins: [],
};
export default config;
