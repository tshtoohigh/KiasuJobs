import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg:"#f5f7f8", card:"#ffffff", "card-hover":"#edf4f3", surface:"#eef2f4",
        accent:"#087f73", "accent-dim":"rgba(8,127,115,.10)", "accent-mid":"rgba(8,127,115,.20)",
        green:"#13734e", "green-dim":"rgba(19,115,78,.10)",
        red:"#b42336", "red-dim":"rgba(180,35,54,.09)",
        amber:"#986407", "amber-dim":"rgba(152,100,7,.10)",
        purple:"#6746a9", "purple-dim":"rgba(103,70,169,.10)",
        muted:"#536374", "muted-dark":"#64748b", border:"#d8e1e5", "border-light":"#bacad0",
        ink:"#172a36", white:"#172a36",
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Inter",
          "Segoe UI",
          "sans-serif",
        ],
        mono: [
          "SF Mono",
          "Fira Code",
          "JetBrains Mono",
          "Cascadia Code",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
