import { clampChroma, formatHex, interpolate, oklch, parse, wcagContrast } from "culori";
import type { Color, Oklch } from "culori";
import type { Mode } from "./palette.ts";

/** A color as an OKLCH object, a hex string or any other CSS color string. */
export type ColorInput = Color | string;

function toColor(color: ColorInput): Color {
  const parsed = typeof color === "string" ? parse(color) : color;
  if (!parsed) throw new Error(`Invalid color: ${String(color)}`);
  return parsed;
}

function toOklch(color: ColorInput): Oklch {
  const result = oklch(toColor(color));
  return { ...result, c: result.c ?? 0, h: result.h ?? 0 };
}

/** Lowercase `#rrggbb`. OKLCH colors are clamped to the sRGB gamut (chroma is reduced). */
export function toHex(color: ColorInput): string {
  const parsed = toColor(color);
  if (parsed.mode === "oklch") return formatHex(clampChroma(parsed, "oklch"));
  return formatHex(parsed);
}

/** Lowercase `#rrggbbaa`. `byte` is the alpha value from 0 to 255. */
export function withAlpha(hex: string, byte: number): string {
  const base = toHex(hex);
  const alpha = Math.max(0, Math.min(255, Math.round(byte)));
  return base + alpha.toString(16).padStart(2, "0");
}

/**
 * `fg` mixed into `bg` in gamma-encoded sRGB (like a CSS opacity). OKLab mixing was tested:
 * it is linear in lightness, so a 20 % tint on black is almost invisible (L 0.14).
 * `pct` is the share of `fg`, from 0 to 100.
 */
export function mix(fg: ColorInput, bg: ColorInput, pct: number): string {
  return formatHex(interpolate([toColor(bg), toColor(fg)], "rgb")(pct / 100));
}

/** Shift the OKLCH lightness by `dl`. Chroma is clamped to the sRGB gamut. Hex output. */
export function shiftL(color: ColorInput, dl: number): string {
  const c = toOklch(color);
  return toHex({ ...c, l: Math.max(0, Math.min(1, c.l + dl)) });
}

/** Alpha bytes used by upstream for `-alpha-10` to `-alpha-90`. */
export const ALPHA_BYTES = [0x19, 0x33, 0x4b, 0x66, 0x80, 0x99, 0xb3, 0xcc, 0xe1] as const;

/** `{10: "#rrggbb19", ..., 90: "#rrggbbe1"}` */
export function alphaVariants(color: ColorInput): Record<number, string> {
  const hex = toHex(color);
  const out: Record<number, string> = {};
  ALPHA_BYTES.forEach((byte, i) => {
    out[(i + 1) * 10] = withAlpha(hex, byte);
  });
  return out;
}

/**
 * OKLCH lightness steps of the upstream primary ramp, measured against upstream
 * `--color-primary` (light #c2410c, L 0.553; dark #fb923c, L 0.758).
 * Source: theme-forgejo-{light,dark}.css, v17.0.4 and v15.0.14.
 * In dark mode the names are inverted: dark-N is lighter, light-N is darker.
 * `dark5to7` exist only in v15.
 */
const PRIMARY_STEPS: Record<Mode, { dark: number[]; dark5to7: number[]; light: number[] }> = {
  light: {
    dark: [0, -0.084, -0.084, -0.145],
    dark5to7: [-0.145, -0.145, -0.145],
    light: [0.093, 0.151, 0.204, 0.283, 0.348, 0.401, 0.426],
  },
  dark: {
    dark: [0.079, 0.079, 0.144, 0.144],
    dark5to7: [0.197, 0.197, 0.222],
    light: [-0.053, -0.112, -0.204, -0.288, -0.288, -0.349, -0.349],
  },
};

/** The lightest tint stays slightly off white, so it can still be seen on the page. */
const MAX_TINT_L = 0.985;

/** Primary ramp. Keys: `dark-1` to `dark-7` and `light-1` to `light-7`. */
export function primaryRamp(primary: ColorInput, mode: Mode): Record<string, string> {
  const base = toOklch(primary);
  const steps = PRIMARY_STEPS[mode];
  const at = (d: number) => toHex({ ...base, l: Math.max(0, Math.min(MAX_TINT_L, base.l + d)) });
  const out: Record<string, string> = {};
  [...steps.dark, ...steps.dark5to7].forEach((d, i) => {
    out[`dark-${i + 1}`] = at(d);
  });
  steps.light.forEach((d, i) => {
    out[`light-${i + 1}`] = at(d);
  });
  return out;
}

/**
 * Position of each upstream secondary step between `--color-secondary` (0) and the
 * target (1), measured in OKLCH lightness on v17.0.4.
 * `dark` goes toward the text color, `light` toward the page background.
 */
const SECONDARY_T: Record<Mode, { dark: number[]; light: number[] }> = {
  light: {
    dark: [0, 0.069, 0.069, 0.293, 0.293, 0.519, 0.519, 0.674, 0.674, 0.774, 0.774, 0.91, 0.91],
    light: [0, 0.594, 0.594, 0.814],
  },
  dark: {
    dark: [0.225, 0.307, 0.393, 0.477, 0.56, 0.647, 0.737, 0.825, 0.913, 1, 1, 1, 1],
    light: [-0.558, 0, 0.477, 1],
  },
};

/**
 * Gray secondary ramp from the border gray toward the text gray (`dark-N`) and
 * toward the page background (`light-N`). Chroma 0. Keys: `dark-1..13`, `light-1..4`.
 */
export function secondaryRamp(
  border: Oklch,
  text: Oklch,
  body: Oklch,
  mode: Mode,
): Record<string, string> {
  const t = SECONDARY_T[mode];
  const lerp = (target: Oklch, f: number) => border.l + f * (target.l - border.l);
  const gray = (l: number) => toHex({ mode: "oklch", l: Math.max(0, Math.min(1, l)), c: 0, h: 0 });
  const out: Record<string, string> = {};
  t.dark.forEach((f, i) => {
    out[`dark-${i + 1}`] = gray(lerp(text, f));
  });
  t.light.forEach((f, i) => {
    out[`light-${i + 1}`] = gray(lerp(body, f));
  });
  return out;
}

/** OKLCH lightness of upstream `--zinc-50…900` (light theme file). */
const ZINC_L: Record<number, number> = {
  50: 0.9851,
  100: 0.9674,
  150: 0.9437,
  200: 0.9197,
  250: 0.8956,
  300: 0.8711,
  350: 0.791,
  400: 0.7118,
  450: 0.633,
  500: 0.5517,
  550: 0.4957,
  600: 0.4419,
  650: 0.4046,
  700: 0.3703,
  750: 0.323,
  800: 0.2739,
  850: 0.241,
  900: 0.2103,
};

/** OKLCH lightness of upstream `--steel-100…900` (dark theme file). */
const STEEL_L: Record<number, number> = {
  100: 0.901,
  150: 0.8484,
  200: 0.7949,
  250: 0.7414,
  300: 0.6865,
  350: 0.6338,
  400: 0.5831,
  450: 0.5324,
  500: 0.4801,
  550: 0.43,
  600: 0.378,
  650: 0.328,
  700: 0.2935,
  750: 0.2641,
  800: 0.2318,
  850: 0.2141,
  900: 0.1974,
};

function grayScale(prefix: string, lightness: Record<number, number>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [step, l] of Object.entries(lightness)) {
    out[`--${prefix}-${step}`] = toHex({ mode: "oklch", l, c: 0, h: 0 });
  }
  return out;
}

/** `--zinc-*` and `--steel-*` as chroma-0 grays with the lightness of the upstream values. */
export function grayScales(): Record<string, string> {
  return { ...grayScale("steel", STEEL_L), ...grayScale("zinc", ZINC_L) };
}

/** `fg` composited over `bg` (both hex, `fg` may have alpha). Opaque hex result. */
export function composite(fg: ColorInput, bg: ColorInput): string {
  const f = toColor(fg) as { alpha?: number };
  return mix(fg, bg, (f.alpha ?? 1) * 100);
}

/**
 * Move `fg` in OKLCH lightness (toward black when `darker`, else toward white)
 * until the contrast on `bg` is at least `min`. `bg` may have alpha: it is composited
 * over `page` first. Returns `fg` unchanged when it already passes.
 */
export function ensureContrast(
  fg: ColorInput,
  bg: ColorInput,
  min: number,
  darker: boolean,
  page: ColorInput,
): string {
  const solid = composite(bg, page);
  const start = toOklch(fg);
  for (let i = 0; i <= 200; i++) {
    const l = start.l + (darker ? -1 : 1) * i * 0.005;
    const hex = toHex({ ...start, l: Math.max(0, Math.min(1, l)) });
    if (wcagContrast(hex, solid) >= min) return hex;
  }
  throw new Error(`Cannot reach ${min}:1 for ${String(fg)} on ${String(bg)}`);
}
