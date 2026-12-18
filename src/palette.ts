import { clampChroma, formatHex, oklch, parse, wcagContrast } from "culori";
import type { Oklch } from "culori";

export type Mode = "light" | "dark";

export const ACCENT_NAMES = [
  "red",
  "orange",
  "yellow",
  "olive",
  "green",
  "teal",
  "cyan",
  "blue",
  "violet",
  "purple",
  "pink",
  "brown",
] as const;
export type AccentName = (typeof ACCENT_NAMES)[number];

/** The primary accent. Change this one value to change the main color of the theme. */
export const PRIMARY: AccentName = "blue";

/** OKLCH hue of each accent, in degrees. */
const HUES: Record<AccentName, number> = {
  red: 25,
  orange: 50,
  yellow: 90,
  olive: 125,
  green: 150,
  teal: 180,
  cyan: 215,
  blue: 260,
  violet: 290,
  purple: 315,
  pink: 355,
  brown: 55,
};

/** Requested chroma before the gamut clamp. Brown is a low-chroma orange. */
const CHROMA: Record<AccentName, number> = {
  red: 0.3,
  orange: 0.3,
  yellow: 0.3,
  olive: 0.3,
  green: 0.3,
  teal: 0.3,
  cyan: 0.3,
  blue: 0.3,
  violet: 0.3,
  purple: 0.3,
  pink: 0.3,
  brown: 0.08,
};

/** Minimum contrast of a light-mode accent on white. */
export const LIGHT_MIN_CONTRAST = 4.6;
/** Fixed OKLCH lightness of dark-mode accents. */
export const DARK_LIGHTNESS = 0.72;

function lch(l: number, c: number, h: number): Oklch {
  return { mode: "oklch", l, c, h };
}

/** Reduce chroma until the color fits in sRGB (culori clampChroma, mode oklch). */
function toOklchGamut(color: Oklch): Oklch {
  return clampChroma(color, "oklch");
}

/** Round trip through hex, so the contrast is the one of the real output color. */
function inGamutHex(color: Oklch): string {
  return formatHex(toOklchGamut(color));
}

/** The highest lightness (in steps of 0.005) whose in-gamut color keeps the minimum contrast on white. */
function lightAccent(name: AccentName): Oklch {
  const h = HUES[name];
  for (let step = 190; step > 0; step--) {
    const l = step / 200;
    const color = toOklchGamut(lch(l, CHROMA[name], h));
    if (wcagContrast(formatHex(color), "#ffffff") >= LIGHT_MIN_CONTRAST) return color;
  }
  throw new Error(`No light accent for ${name}`);
}

function darkAccent(name: AccentName): Oklch {
  return toOklchGamut(lch(DARK_LIGHTNESS, CHROMA[name], HUES[name]));
}

/** A true gray (chroma 0) with the lightness of a hex gray. */
function gray(hex: string): Oklch {
  const { l } = oklch(parse(hex)!)!;
  return lch(l, 0, 0);
}

export type Neutrals = {
  /** Page background. */
  body: Oklch;
  /** Raised surface: box headers, code blocks. */
  raised: Oklch;
  hover: Oklch;
  active: Oklch;
  border: Oklch;
  text: Oklch;
  textLight: Oklch;
  textLight2: Oklch;
  textLight3: Oklch;
  /** Border of form fields. At least 3:1 on the page. */
  inputBorder: Oklch;
  inputBorderHover: Oklch;
};

const NEUTRALS: Record<Mode, Record<keyof Neutrals, string>> = {
  light: {
    body: "#ffffff",
    raised: "#f5f5f5",
    hover: "#efefef",
    active: "#e8e8e8",
    border: "#dedede",
    text: "#000000",
    textLight: "#3a3a3a",
    textLight2: "#555555",
    textLight3: "#666666",
    inputBorder: "#8c8c8c",
    inputBorderHover: "#6e6e6e",
  },
  dark: {
    body: "#000000",
    raised: "#121212",
    hover: "#1b1b1b",
    active: "#262626",
    border: "#2e2e2e",
    text: "#ffffff",
    textLight: "#cecece",
    textLight2: "#aeaeae",
    textLight3: "#8f8f8f",
    inputBorder: "#666666",
    inputBorderHover: "#8a8a8a",
  },
};

function buildNeutrals(mode: Mode): Neutrals {
  const out = {} as Neutrals;
  for (const key of Object.keys(NEUTRALS[mode]) as (keyof Neutrals)[]) {
    out[key] = gray(NEUTRALS[mode][key]);
  }
  return out;
}

export const neutrals: Record<Mode, Neutrals> = {
  light: buildNeutrals("light"),
  dark: buildNeutrals("dark"),
};

function buildAccents(make: (name: AccentName) => Oklch): Record<AccentName, Oklch> {
  const out = {} as Record<AccentName, Oklch>;
  for (const name of ACCENT_NAMES) out[name] = make(name);
  return out;
}

/** Accent colors (text values) for each mode. */
export const accents: Record<Mode, Record<AccentName, Oklch>> = {
  light: buildAccents(lightAccent),
  dark: buildAccents(darkAccent),
};

/** Hue in degrees of an accent. */
export function hueOf(name: AccentName): number {
  return HUES[name];
}

export { inGamutHex };
