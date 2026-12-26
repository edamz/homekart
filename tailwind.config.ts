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
