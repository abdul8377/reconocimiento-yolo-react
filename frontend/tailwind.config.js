/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        void: "#0A0E14",
        surface: "#121821",
        inset: "#0F141C",
        line: "#1E2A38",
        muted: "#6B7B8C",
        signal: "#FFB23E",   // ámbar: alertas / capturas
        live: "#2DD4BF",     // teal: en vivo / ok / conectado
        danger: "#F2555A",   // rojo: rec / errores
      },
      fontFamily: {
        display: ["Space Grotesk", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
