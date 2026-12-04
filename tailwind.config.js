/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,html}"],
  theme: {
    extend: {
      colors: {
        // Warm Editorial Paper Palette (inspired by SineKüratör print desk)
        "bg-black": "#F6F4EF",
        "bg-base": "#FFFFFF",
        "bg-surface": "#F1EFE9",
        "bg-elevated": "#E5E1D8",
        "bg-muted": "#D6D1C6",
        "bg-warm": "#F5ECD7",
        // Ink & Editorial Accents
        "ink-primary": "#1A1917",
        "ink-secondary": "#6B675E",
        "accent-crimson": "#B65432",
        "accent-crimson-hover": "#984325",
        "accent-gold": "#8B6926",
        "accent-emerald": "#2E7D5B"
      },
      fontFamily: {
        serif: ['"Newsreader"', "Georgia", "serif"],
        sans: ['"Manrope"', "system-ui", "sans-serif"],
        mono: ['"Geist Mono"', "ui-monospace", "SFMono-Regular", "monospace"]
      },
      transitionTimingFunction: {
        editorial: "cubic-bezier(0.22, 1, 0.36, 1)"
      }
    }
  },
  plugins: []
};
