// Contrast gate. Evaluates a table of color pairs on tokens("light") and tokens("dark").
// Text pairs need 4.5:1. UI pairs (the only cue of a control) need 3:1.
// Colors with alpha are composited over the page background before measuring.
import { parse, wcagContrast } from "culori";
import { tokens } from "../src/tokens.ts";
import type { Mode } from "../src/palette.ts";

type Kind = "text" | "ui" | "info";
type Pair = {
  fg: string;
  bg: string;
  kind: Kind;
  note?: string;
  /** Only check in this mode. */
  mode?: Mode;
  /** Documented exemption: the ratio is printed, but a low value does not fail. */
  exempt?: string;
};

const THRESHOLD: Record<Kind, number> = { text: 4.5, ui: 3, info: 0 };
const BODY = "--color-body";
const ACCENTS = ["red", "orange", "yellow", "green", "teal", "blue", "violet", "purple", "pink"];
const TEXT_COLORS = [
  "--color-text",
  "--color-text-light",
  "--color-text-light-1",
  "--color-text-light-2",
  "--color-text-light-3",
  "--color-placeholder-text",
];

const pairs: Pair[] = [];
const text = (fg: string, bg: string, extra: Partial<Pair> = {}) =>
  pairs.push({ fg, bg, kind: "text", ...extra });
const ui = (fg: string, bg: string, extra: Partial<Pair> = {}) =>
  pairs.push({ fg, bg, kind: "ui", ...extra });

// Text on surfaces.
for (const fg of TEXT_COLORS) {
  for (const bg of [BODY, "--color-box-body", "--color-box-header", "--color-hover"]) text(fg, bg);
}
// Menu items are the only place where text sits on the active color.
text("--color-text", "--color-active", { note: "menu item" });
text("--color-text-light-1", "--color-active", { note: "menu item" });

// Links, buttons.
text("--color-primary", BODY, { note: "link" });
text("--color-primary", "--color-box-body", { note: "link" });
text("--color-primary-contrast", "--color-primary", { note: "primary button" });
text("--color-primary-contrast", "--color-primary-hover", { note: "primary button hover" });

// Named accents: used as text and as background of colored buttons.
for (const name of ACCENTS) {
  text(`--color-${name}`, BODY, { note: "accent as text" });
  // Fomantic sets `color: #fff` on `.ui.<color>.button`. src/overrides.css replaces it
  // with --color-primary-contrast (white in light mode, black in dark mode).
  text(`--color-primary-contrast`, `--color-${name}`, { note: "colored button label" });
}

// Status boxes.
for (const name of ["success", "error", "warning", "info"]) {
  text(`--color-${name}-text`, `--color-${name}-bg`, { note: "status box" });
}
// Labels.
for (const bg of ["--color-label-bg", "--color-label-hover-bg", "--color-label-active-bg"]) {
  text("--color-label-text", bg, { note: "label" });
}
text("--color-tooltip-text", "--color-tooltip-bg", { note: "tooltip" });
text("--color-console-fg", "--color-console-bg", { note: "console" });
text("--color-console-fg-subtle", "--color-console-bg", { note: "console" });

// ANSI colors on the console background (black in both modes).
for (const name of ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"]) {
  for (const prefix of ["ansi", "ansi-bright"]) {
    text(`--color-${prefix}-${name}`, "--color-console-bg", { note: "console output" });
  }
}

// Badges over the page background.
for (const name of ["red", "green", "yellow", "orange"]) {
  text(`--color-${name}-badge`, `--color-${name}-badge-bg`, { note: "badge" });
  text(`--color-${name}-badge`, `--color-${name}-badge-hover-bg`, { note: "badge hover" });
}

// Diff.
for (const name of ["added", "removed"]) {
  text("--color-text", `--color-diff-${name}-word-bg`, { note: "diff word" });
  text("--color-text", `--color-diff-${name}-row-bg`, { note: "diff row" });
}
text("--color-text", "--color-diff-moved-row-bg", { note: "diff row" });
text("--color-highlight-fg", "--color-highlight-bg", { note: "highlighted text" });

// UI pairs: the border is the only cue.
ui("--color-input-border", BODY, { note: "input border" });
ui("--color-primary", BODY, { note: "focus ring" });
pairs.push({
  fg: "--color-secondary",
  bg: BODY,
  kind: "info",
  note: "decorative border",
  exempt: "decorative: boxes have other cues (headers, shadows, content)",
});

// ----- Evaluation -----

type RGBA = { r: number; g: number; b: number; a: number };

function resolve(value: string, t: Record<string, string>, depth = 0): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!m) return value.trim();
  if (depth > 10) throw new Error(`var() loop: ${value}`);
  const next = t[m[1]];
  if (next === undefined) throw new Error(`Unknown variable ${m[1]}`);
  return resolve(next, t, depth + 1);
}

function color(name: string, t: Record<string, string>): RGBA {
  const raw = name.startsWith("--") ? t[name] : name;
  if (raw === undefined) throw new Error(`Unknown variable ${name}`);
  const parsed = parse(resolve(raw, t));
  if (!parsed) throw new Error(`Cannot parse ${name}: ${raw}`);
  const rgb = parsed as unknown as { r: number; g: number; b: number; alpha?: number };
  return { r: rgb.r, g: rgb.g, b: rgb.b, a: rgb.alpha ?? 1 };
}

function over(fg: RGBA, bg: RGBA): RGBA {
  const a = fg.a + bg.a * (1 - fg.a);
  const mixc = (f: number, b: number) => (f * fg.a + b * bg.a * (1 - fg.a)) / (a || 1);
  return { r: mixc(fg.r, bg.r), g: mixc(fg.g, bg.g), b: mixc(fg.b, bg.b), a };
}

const rgbObj = (c: RGBA) => ({ mode: "rgb" as const, r: c.r, g: c.g, b: c.b });

let failures = 0;
const rows: string[][] = [["pair", "mode", "ratio", "min", "result"]];
for (const mode of ["light", "dark"] as const) {
  const t = tokens(mode);
  const page = color(BODY, t);
  const seen = new Set<string>();
  for (const p of pairs) {
    if (p.mode && p.mode !== mode) continue;
    const key = `${p.fg}|${p.bg}|${p.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Composite the background over the page, then the foreground over the background.
    const bg = over(color(p.bg, t), page);
    const fg = over(color(p.fg, t), bg);
    const ratio = wcagContrast(rgbObj(fg), rgbObj(bg));
    const min = THRESHOLD[p.kind];
    let result = ratio >= min ? "PASS" : "FAIL";
    if (result === "FAIL" && p.exempt) result = "EXEMPT";
    if (p.kind === "info") result = "INFO";
    if (result === "FAIL") failures++;
    const label = `${p.fg.replace("--color-", "")} on ${p.bg.replace("--color-", "")}${p.note ? ` (${p.note})` : ""}`;
    rows.push([label, mode, ratio.toFixed(2), min ? String(min) : "-", result]);
  }
}

const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
for (const r of rows) console.log(r.map((c, i) => c.padEnd(widths[i])).join("  "));
console.log(`\n${rows.length - 1} pairs, ${failures} failure(s)`);
process.exit(failures ? 1 : 0);
