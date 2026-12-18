import { oklch, parse } from "culori";
import { ACCENT_NAMES, PRIMARY, accents, hueOf, neutrals } from "./palette.ts";
import type { AccentName, Mode } from "./palette.ts";
import {
  alphaVariants,
  ensureContrast,
  grayScales,
  mix,
  primaryRamp,
  secondaryRamp,
  shiftL,
  toHex,
  withAlpha,
} from "./ramps.ts";

type Tokens = Record<string, string>;

/** Accents used for the console and the ANSI colors: always the dark-mode accents. */
const CONSOLE = {
  fg: "#eeeeee",
  fgSubtle: "#aeaeae",
  bg: "#000000",
  border: "#262626",
  hoverBg: "#ffffff16",
  activeBg: "#262626",
  menuBg: "#121212",
  menuBorder: "#2e2e2e",
};

/** Mix percentages (share of the accent in the page background): [light, dark]. */
const MIX = {
  statusBg: [10, 18],
  statusBorder: [35, 35],
  statusHover: [16, 26],
  statusActive: [22, 32],
  diffRow: [12, 20],
  diffWord: [28, 40],
  dangerBg: [12, 18],
} as const;

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

/** All Forgejo color variables for one mode. Every value is a literal (hex or number). */
export function tokens(mode: Mode): Tokens {
  const isDark = mode === "dark";
  const pick = <T>(light: T, dark: T): T => (isDark ? dark : light);
  const share = (pair: readonly [number, number]): number => pick(pair[0], pair[1]);

  const n = neutrals[mode];
  const N = {
    body: toHex(n.body),
    raised: toHex(n.raised),
    hover: toHex(n.hover),
    active: toHex(n.active),
    border: toHex(n.border),
    text: toHex(n.text),
    textLight: toHex(n.textLight),
    textLight2: toHex(n.textLight2),
    textLight3: toHex(n.textLight3),
    inputBorder: toHex(n.inputBorder),
    inputBorderHover: toHex(n.inputBorderHover),
  };
  const A = {} as Record<AccentName, string>;
  const ANSI = {} as Record<AccentName, string>;
  for (const name of ACCENT_NAMES) {
    A[name] = toHex(accents[mode][name]);
    ANSI[name] = toHex(accents.dark[name]);
  }
  const primary = A[PRIMARY];
  const t: Tokens = {};

  // Lightness shifts for variants. Dark mode is inverted like upstream.
  const LIGHT_SHIFT = pick(0.06, 0.05);
  const DARK1_SHIFT = pick(-0.05, 0.05);
  const DARK2_SHIFT = pick(-0.1, 0.1);

  // --- gray scales used directly by some upstream rules
  Object.assign(t, grayScales());

  // --- dark theme flag read by JS
  t["--is-dark-theme"] = String(isDark);

  // --- primary
  t["--color-primary"] = primary;
  t["--color-primary-contrast"] = pick("#ffffff", "#000000");
  const ramp = primaryRamp(primary, mode);
  for (const [key, value] of Object.entries(ramp)) t[`--color-primary-${key}`] = value;
  for (const [pct, value] of Object.entries(alphaVariants(primary))) {
    t[`--color-primary-alpha-${pct}`] = value;
  }
  t["--color-primary-hover"] = pick(ramp["dark-2"], ramp["light-1"]);
  t["--color-primary-active"] = pick(ramp["dark-4"], ramp["light-2"]);

  // --- secondary (gray)
  t["--color-secondary"] = N.border;
  const secondary = secondaryRamp(n.border, n.text, n.body, mode);
  for (const [key, value] of Object.entries(secondary)) t[`--color-secondary-${key}`] = value;
  // Upstream alpha base: one step darker (light) or lighter (dark) than the secondary color.
  const secondaryAlphaBase = pick(secondary["dark-2"], secondary["light-1"]);
  for (const [pct, value] of Object.entries(alphaVariants(secondaryAlphaBase))) {
    t[`--color-secondary-alpha-${pct}`] = value;
  }
  t["--color-secondary-hover"] = pick(secondary["dark-2"], secondary["light-1"]);
  t["--color-secondary-active"] = pick(secondary["dark-4"], secondary["light-2"]);

  // --- console colors: black in both modes
  t["--color-console-fg"] = CONSOLE.fg;
  t["--color-console-fg-subtle"] = CONSOLE.fgSubtle;
  t["--color-console-bg"] = CONSOLE.bg;
  t["--color-console-border"] = CONSOLE.border;
  t["--color-console-hover-bg"] = CONSOLE.hoverBg;
  t["--color-console-active-bg"] = CONSOLE.activeBg;
  t["--color-console-menu-bg"] = CONSOLE.menuBg;
  t["--color-console-menu-border"] = CONSOLE.menuBorder;

  // --- colors
  for (const name of [
    "red",
    "orange",
    "yellow",
    "olive",
    "green",
    "teal",
    "blue",
    "violet",
    "purple",
    "pink",
    "brown",
  ] as const) {
    t[`--color-${name}`] = A[name];
  }
  t["--color-grey"] = N.textLight3;
  // "black" must stay visible on the black page in dark mode.
  t["--color-black"] = pick("#0a0a0a", "#262626");

  // --- light variants (v15 also has blue and violet)
  for (const name of [
    "red",
    "orange",
    "yellow",
    "olive",
    "green",
    "teal",
    "blue",
    "violet",
    "purple",
    "pink",
    "brown",
  ] as const) {
    t[`--color-${name}-light`] = shiftL(A[name], LIGHT_SHIFT);
  }
  t["--color-grey-light"] = shiftL(t["--color-grey"], LIGHT_SHIFT);
  t["--color-black-light"] = shiftL(t["--color-black"], LIGHT_SHIFT);

  // --- dark-1 / dark-2 variants (v15 also has blue)
  for (const name of [
    "red",
    "orange",
    "yellow",
    "olive",
    "green",
    "teal",
    "blue",
    "violet",
    "purple",
    "pink",
    "brown",
  ] as const) {
    t[`--color-${name}-dark-1`] = shiftL(A[name], DARK1_SHIFT);
    t[`--color-${name}-dark-2`] = shiftL(A[name], DARK2_SHIFT);
  }
  t["--color-black-dark-1"] = shiftL(t["--color-black"], DARK1_SHIFT);
  t["--color-black-dark-2"] = shiftL(t["--color-black"], DARK2_SHIFT);

  // --- ansi colors (console is black, so both modes use the dark-mode accents)
  const bright = (hex: string) => shiftL(hex, 0.08);
  const ansi: [string, string, string][] = [
    ["black", "#767676", "#949494"],
    ["red", ANSI.red, bright(ANSI.red)],
    ["green", ANSI.green, bright(ANSI.green)],
    ["yellow", ANSI.yellow, bright(ANSI.yellow)],
    ["blue", ANSI.blue, bright(ANSI.blue)],
    ["magenta", ANSI.purple, bright(ANSI.purple)],
    ["cyan", ANSI.cyan, bright(ANSI.cyan)],
    ["white", CONSOLE.fgSubtle, CONSOLE.fg],
  ];
  for (const [name, normal, brighter] of ansi) {
    t[`--color-ansi-${name}`] = normal;
    t[`--color-ansi-bright-${name}`] = brighter;
  }

  // --- other colors
  t["--color-gold"] = A.yellow;
  t["--color-white"] = "#ffffff";
  t["--color-pure-black"] = "#000000";

  const into = (accent: string, pct: number) => mix(accent, N.body, pct);
  const diffs: [string, AccentName][] = [
    ["removed", "red"],
    ["moved", "yellow"],
    ["added", "green"],
  ];
  for (const [name, accent] of diffs) {
    const wordBg = into(A[accent], share(MIX.diffWord));
    t[`--color-diff-${name}-row-bg`] = into(A[accent], share(MIX.diffRow));
    t[`--color-diff-${name}-row-border`] = wordBg;
    if (name !== "moved") t[`--color-diff-${name}-word-bg`] = wordBg;
  }
  t["--color-diff-inactive"] = N.raised;

  const status: [string, AccentName][] = [
    ["error", "red"],
    ["success", "green"],
    ["warning", "yellow"],
    ["info", "cyan"],
  ];
  for (const [name, accent] of status) {
    t[`--color-${name}-border`] = into(A[accent], share(MIX.statusBorder));
    t[`--color-${name}-bg`] = into(A[accent], share(MIX.statusBg));
    // Text on the tinted box: darker (light) or lighter (dark) than the accent when needed.
    t[`--color-${name}-text`] = ensureContrast(
      A[accent],
      t[`--color-${name}-bg`],
      4.5,
      !isDark,
      N.body,
    );
  }
  t["--color-error-bg-active"] = into(A.red, share(MIX.statusActive));
  t["--color-error-bg-hover"] = into(A.red, share(MIX.statusHover));

  const badges: [string, AccentName][] = [
    ["red", "red"],
    ["green", "green"],
    ["yellow", "yellow"],
    ["orange", "orange"],
  ];
  for (const [name, accent] of badges) {
    const hoverBg = withAlpha(A[accent], 0x44);
    // Badge text must pass on the strongest (hover) background.
    t[`--color-${name}-badge`] = ensureContrast(A[accent], hoverBg, 4.5, !isDark, N.body);
    t[`--color-${name}-badge-bg`] = withAlpha(A[accent], 0x22);
    t[`--color-${name}-badge-hover-bg`] = hoverBg;
  }

  // --- oklch inputs (Forgejo builds --color-thin-* from these in base.css)
  const hueNames = ["green", "red", "purple", "violet", "orange", "blue"] as const;
  for (const name of hueNames) t[`--hue-${name}`] = `${hueOf(name)}deg`;
  const samples = hueNames.map((name) => accents[mode][name]);
  const thinLightness = round(samples.reduce((sum, c) => sum + c.l, 0) / samples.length, 2);
  const regularChroma = round(samples.reduce((sum, c) => sum + c.c, 0) / samples.length, 2);
  t["--thin-lightness"] = String(thinLightness);
  t["--regular-chroma"] = String(regularChroma);
  // v15 names. A hex value is exact; base.css of v17 would give only the average color.
  for (const name of ["green", "red", "purple", "orange", "violet", "blue"] as const) {
    t[`--color-thin-${name}`] = A[name];
  }
  // Used on user interaction: lighter in dark mode, darker in light mode.
  const highlightShift = pick(-0.07, 0.07);
  t["--thin-lightness-highlight"] = String(round(thinLightness + highlightShift, 2));
  t["--color-thin-red-highlight"] = shiftL(A.red, highlightShift);

  // --- background colors (danger buttons)
  const dangerBg = mix(A.red, N.body, share(MIX.dangerBg));
  const dangerLch = oklch(parse(dangerBg)!);
  t["--bg-lightness"] = String(round(dangerLch.l, 2));
  t["--bg-chroma"] = String(round(dangerLch.c ?? 0, 2));
  t["--color-danger-bg"] = dangerBg;

  // --- target-based colors
  t["--color-body"] = N.body;
  t["--color-box-header"] = N.raised;
  t["--color-box-body"] = N.body;
  t["--color-box-body-highlight"] = N.hover;
  t["--color-text-dark"] = N.text;
  t["--color-text"] = N.text;
  t["--color-text-light"] = N.textLight;
  t["--color-text-light-1"] = N.textLight;
  t["--color-text-light-2"] = N.textLight2;
  t["--color-text-light-3"] = N.textLight3;
  t["--color-footer"] = N.body;
  t["--color-timeline"] = N.border;
  t["--color-input-text"] = N.text;
  t["--color-input-background"] = N.body;
  t["--color-input-toggle-background"] = N.body;
  // Input borders are the only cue of a field: 3:1 on the page (WCAG 1.4.11).
  t["--color-input-border"] = N.inputBorder;
  t["--color-input-border-hover"] = N.inputBorderHover;
  t["--color-header-wrapper"] = N.body;
  t["--color-header-wrapper-transparent"] = withAlpha(N.body, 0);
  t["--color-light"] = pick("#ffffffcc", "#00000028");
  // Upstream expressions (not hex). They depend on --opacity-disabled.
  t["--color-light-mimic-enabled"] = pick(
    "rgb(0 0 0 / calc(6 / 255 * 222 / 255 / var(--opacity-disabled)))",
    "rgb(0 0 0 / calc(40 / 255 * 222 / 255 / var(--opacity-disabled)))",
  );
  t["--color-light-border"] = pick("#0000001d", "#ffffff28");
  t["--color-hover"] = N.hover;
  t["--color-active"] = N.active;
  t["--color-menu"] = N.body;
  t["--color-card"] = N.body;
  t["--fancy-card-bg"] = N.raised;
  t["--fancy-card-border"] = N.border;
  t["--color-markup-table-row"] = withAlpha(N.text, 0x06);
  t["--color-markup-code-block"] = N.raised;
  t["--color-markup-code-inline"] = N.hover;
  t["--color-button"] = N.hover;
  t["--color-code-bg"] = N.raised;
  t["--color-shadow"] = "#00000060";
  t["--color-secondary-bg"] = N.raised;
  t["--color-text-focus"] = t["--color-primary-contrast"];
  t["--color-expand-button"] = N.active;
  t["--color-placeholder-text"] = N.textLight3;
  t["--color-editor-line-highlight"] = N.raised;
  t["--color-project-board-bg"] = N.raised;
  t["--color-project-board-dark-label"] = N.textLight3;
  t["--color-caret"] = N.text;
  t["--color-reaction-bg"] = withAlpha(N.text, pick(0x0a, 0x12));
  t["--color-reaction-active-bg"] = t[`--color-primary-alpha-${pick(20, 30)}`];
  t["--color-reaction-hover-bg"] = t[`--color-primary-alpha-${pick(30, 40)}`];
  t["--color-tooltip-text"] = N.body;
  t["--color-tooltip-bg"] = N.text;
  t["--color-nav-bg"] = N.body;
  t["--color-nav-hover-bg"] = N.hover;
  t["--color-secondary-nav-bg"] = N.body;
  t["--color-label-text"] = N.text;
  const labelStep = pick(-0.04, 0.04);
  t["--color-label-bg"] = N.active;
  t["--color-label-hover-bg"] = shiftL(N.active, labelStep);
  t["--color-label-active-bg"] = shiftL(N.active, labelStep * 2);
  t["--color-label-bg-alt"] = t["--color-label-hover-bg"];
  t["--color-accent"] = primary;
  t["--color-small-accent"] = ramp["light-5"];
  t["--color-highlight-bg"] = pick(ramp["light-6"], t["--color-primary-alpha-20"]);
  // Upstream uses a tint lighter than the background (light) or darker (dark). Use primary text.
  t["--color-highlight-fg"] = ensureContrast(
    primary,
    t["--color-highlight-bg"],
    4.5,
    !isDark,
    N.body,
  );
  t["--color-overlay-backdrop"] = "#000000b3";
  t["--color-selection-bg"] = t["--color-primary-alpha-40"];
  t["--color-selection-fg"] = N.text;
  t["--checkerboard-color-1"] = pick("#ffffff", "#474747");
  t["--checkerboard-color-2"] = pick("#e5e5e5", "#313131");

  // --- indicators
  t["--color-indicator-offline"] = N.textLight3;
  t["--color-indicator-offline-20"] = withAlpha(N.textLight3, pick(0x33, 0x1a));
  t["--color-indicator-idle"] = A.green;
  t["--color-indicator-idle-20"] = withAlpha(A.green, pick(0x33, 0x1a));
  t["--color-indicator-active"] = primary;
  t["--color-indicator-active-20"] = withAlpha(primary, 0x33);

  return t;
}
