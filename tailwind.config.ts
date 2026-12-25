import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    './src/lib/themes.ts',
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
  plugins: [],
};
export default config;
