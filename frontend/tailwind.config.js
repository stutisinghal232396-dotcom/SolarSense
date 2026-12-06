/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Space Grotesk", "Inter", "system-ui", "sans-serif"],
      },
      colors: {
        solar: {
          bg: "var(--bg-primary)",
          sidebar: "var(--bg-sidebar)",
          surface: "var(--bg-secondary)",
          card: "var(--bg-card)",
          border: "var(--border-subtle)",
          text: "var(--text-primary)",
          muted: "var(--text-secondary)",
          purple: "#6741D9",
          lavender: "#9F8FEF",
          sub: "var(--subtitle-blue)",
          emerald: "#22C57E",
          sky: "#7AA5E8",
          amber: "#F59E0B",
          red: "#D9383A",
        },
      },
      boxShadow: {
        glow: "0 8px 24px -6px rgba(103, 65, 217, 0.5)",
        panel: "0 14px 36px -12px rgba(8, 10, 22, 0.55)",
      },
      keyframes: {
        scanline: {
          "0%": { transform: "translateY(-10%)" },
          "50%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(-10%)" },
        },
      },
      animation: {
        scanline: "scanline 3.2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
