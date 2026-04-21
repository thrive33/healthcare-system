/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#2563eb", light: "#3b82f6", dark: "#1d4ed8" },
        medical: { DEFAULT: "#0ea5e9", light: "#38bdf8", dark: "#0284c7" },
      },
    },
  },
  plugins: [],
};
