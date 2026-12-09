import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        archive: {
          50: "#f8f7f4",
          100: "#efece5",
          200: "#ddd6c8",
          300: "#c7bba5",
          400: "#b19d84",
          500: "#a0896c",
          600: "#93755c",
          700: "#7a5f4d",
          800: "#654f42",
          900: "#544238",
          950: "#2c221c",
        },
        gold: {
          400: "#d4a853",
          500: "#b8892f",
          600: "#8f6a1f",
          700: "#6f5218",
        },
      },
      fontFamily: {
        serif: ["Georgia", "Cambria", "Times New Roman", "serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
