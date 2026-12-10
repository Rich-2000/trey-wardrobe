import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/** Colours are RGB triples in CSS variables (see globals.css), so every utility supports /alpha
 *  and the whole store follows the Light / Dark / System theme. `ink` and `bone` keep their old
 *  names but now resolve to theme tokens; `deep` is the always-dark brand surface. */
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      screens: { "3xl": "1760px" },
      colors: {
        ink: { DEFAULT: v("fg"), 900: v("deep"), 800: v("deep-2"), 700: v("fg-soft"), 500: v("fg-muted"), 300: v("fg-subtle"), 100: v("line") },
        bone: v("canvas"),
        canvas: v("canvas"),
        surface: { DEFAULT: v("surface"), 2: v("surface-2"), 3: v("surface-3") },
        line: { DEFAULT: v("line"), strong: v("line-strong") },
        fg: { DEFAULT: v("fg"), muted: v("fg-muted"), subtle: v("fg-subtle") },
        deep: { DEFAULT: v("deep"), 2: v("deep-2") },
        inverse: { DEFAULT: v("inverse"), fg: v("inverse-fg") },
        ember: { DEFAULT: "#ff5a1f", 50: v("ember-50"), 100: v("ember-100"), 400: "#ff7a45", 500: "#ff5a1f", 600: "#e8460d", 700: v("ember-700") },
        teal: { DEFAULT: "#159a9c" },
        gold: "#e3a21a",
      },
      fontFamily: {
        sans: ["'Onest Variable'", "Onest", "system-ui", "-apple-system", "'Segoe UI'", "sans-serif"],
        display: ["'Space Grotesk Variable'", "'Onest Variable'", "system-ui", "sans-serif"],
      },
      fontSize: {
        // type scale: one step tighter and calmer than the defaults
        xs: ["0.6875rem", "1rem"],
        sm: ["0.8125rem", "1.25rem"],
        base: ["0.9375rem", "1.5rem"],
      },
      borderRadius: { "4xl": "2rem", "5xl": "2.5rem" },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / .05), 0 1px 1px rgb(var(--shadow) / .03)",
        pop: "0 16px 40px -12px rgb(var(--shadow) / .24), 0 4px 12px -4px rgb(var(--shadow) / .12)",
        glass: "inset 0 1px 0 0 rgb(var(--glass-edge-hi)), 0 10px 40px -12px rgb(var(--shadow) / .25)",
        lift: "0 20px 50px -20px rgb(var(--shadow) / .35)",
        ember: "0 10px 30px -10px rgba(255,90,31,.6)",
      },
      transitionTimingFunction: { sv: "cubic-bezier(.22,1,.36,1)" },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        marquee: { "0%": { transform: "translateX(0)" }, "100%": { transform: "translateX(-50%)" } },
        ping2: { "0%": { transform: "scale(1)", opacity: "0.7" }, "100%": { transform: "scale(2.2)", opacity: "0" } },
        rise: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        pop: { from: { opacity: "0", transform: "scale(.97)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        marquee: "marquee 28s linear infinite",
        ping2: "ping2 1.4s cubic-bezier(0,0,.2,1) infinite",
        rise: "rise .28s cubic-bezier(.22,1,.36,1)",
        pop: "pop .16s cubic-bezier(.2,.8,.2,1)",
      },
    },
  },
  // the page container is defined in globals.css (fluid, capped at 1760px)
  corePlugins: { container: false },
  plugins: [
    // `can-hover:` only applies on devices with a real mouse/trackpad, so hover-revealed controls
    // stay visible on phones and tablets (where there is no hover).
    plugin(({ addVariant }) => {
      addVariant("can-hover", "@media (hover: hover) and (pointer: fine)");
    }),
  ],
};
export default config;
