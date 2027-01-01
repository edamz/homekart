import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // The colours of people and reports.
    './src/lib/**/*.ts',
  ],
  theme: {
    extend: {
      colors: {
        // For the app themes in themes.ts.
        mint: { 50: '#effdf6', 100: '#d8faea', 200: '#b3f3d6', 300: '#87e8be', 400: '#6fe0b0', 500: '#4fcf9b', 600: '#25a877', 700: '#14795a', 800: '#125f48', 900: '#104e3c', 950: '#062c22' },
        coral: { 50: '#fff3f0', 100: '#ffe4de', 200: '#ffcdc2', 300: '#ffab9a', 400: '#ff8c76', 500: '#ff7a61', 600: '#ed5c40', 700: '#b83c23', 800: '#98341f', 900: '#7d3020', 950: '#44150b' },
        royal: { 50: '#f0f4fe', 100: '#dde6fc', 200: '#c3d3fa', 300: '#9ab6f6', 400: '#7b98f1', 500: '#5b7cea', 600: '#4169e1', 700: '#3353c4', 800: '#2e459f', 900: '#2b3d7e', 950: '#1e274d' },
        terracotta: { 50: '#fcf5f1', 100: '#f8e7de', 200: '#f0cdbc', 300: '#e5ab90', 400: '#d98a68', 500: '#cc6b45', 600: '#b8532f', 700: '#9a4326', 800: '#7d3823', 900: '#673121', 950: '#37170e' },
        // The open theme's own colour, for buttons and links. See globals.css.
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          ink: 'rgb(var(--accent-ink) / <alpha-value>)',
          text: 'rgb(var(--accent-text) / <alpha-value>)',
          edge: 'rgb(var(--accent-edge) / <alpha-value>)',
        },
        // The slate greys, flipped in dark mode. See globals.css.
        ui: Object.fromEntries(
          [0, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((shade) => [
            shade,
            `rgb(var(--ui-${shade}) / <alpha-value>)`,
          ])
        ),
      },
    },
  },
  plugins: [
    // The PC layout: wide screens, unless switched to the phone layout. See use-wide.ts.
    plugin(({ addVariant }) =>
      addVariant('pc', '@media (min-width: 1024px) { html:not([data-layout="phone"]) & }')
    ),
  ],
};
export default config;
