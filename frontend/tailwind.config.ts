import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        "tt-ramillas": ["TTRamillas", "serif"],
        ppmori: ["PPMori", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
