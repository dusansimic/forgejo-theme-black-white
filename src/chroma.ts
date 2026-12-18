import { readFileSync } from "node:fs";
import { clampChroma, formatHex, oklch, parse, wcagContrast } from "culori";
import { readSupport, upstreamDir, upstreamName } from "../scripts/lib/support.ts";
import { accents, neutrals } from "./palette.ts";
import type { AccentName, Mode } from "./palette.ts";
import { toHex } from "./ramps.ts";
import { tokens } from "./tokens.ts";

/** Minimum contrast of a syntax color on every background it can appear on. */
export const CHROMA_MIN_CONTRAST = 4.5;
/** Target used when a color is adjusted. It has a small margin over the minimum. */
const TARGET_CONTRAST = 4.55;

type Role = AccentName | "text" | "textLight" | "textLight3" | "comment" | "none";

type Style = {
  role: Role;
  bold?: boolean;
  italic?: boolean;
  /** Diff row background token. */
  rowBg?: "removed" | "added";
};

/** First match wins. The pattern is tested against the Chroma token name (the comment in the upstream file). */
const RULES: [RegExp, Style][] = [
  [/^(Error|TextWhitespace|Generic|GenericUnderline|Literal|LiteralDate|Name)$/, { role: "none" }],
  [/^Keyword(Constant|Type)$/, { role: "cyan" }],
  [/^Keyword/, { role: "violet" }],
  [/^NameFunction/, { role: "blue" }],
  [/^(NameClass|NameBuiltin)/, { role: "cyan" }],
  [/^NameTag$/, { role: "pink" }],
  [/^NameDecorator$/, { role: "pink" }],
  [/^(NameAttribute|NameConstant|NameEntity)$/, { role: "orange" }],
  [/^NameException$/, { role: "red" }],
  [/^NameLabel$/, { role: "teal" }],
  [/^NameNamespace$/, { role: "textLight" }],
  [/^(NameVariable|NameOther|NameProperty)/, { role: "text" }],
  [/^LiteralStringDoc$/, { role: "comment" }],
  [/^LiteralString(Escape|Regex|Interpol)$/, { role: "teal" }],
  [/^LiteralString/, { role: "green" }],
  [/^LiteralNumber/, { role: "orange" }],
  [/^CommentPreproc/, { role: "pink" }],
  [/^Comment/, { role: "comment", italic: true }],
  [/^OperatorWord$/, { role: "violet" }],
  [/^(Operator|Punctuation)$/, { role: "textLight" }],
  [/^GenericDeleted$/, { role: "red", rowBg: "removed" }],
  [/^GenericInserted$/, { role: "green", rowBg: "added" }],
  [/^Generic(Heading|Subheading)$/, { role: "blue", bold: true }],
  [/^GenericEmph$/, { role: "none", italic: true }],
  [/^GenericStrong$/, { role: "none", bold: true }],
  [/^Generic(Error|Traceback)$/, { role: "red" }],
  [/^GenericPrompt$/, { role: "textLight3" }],
  [/^GenericOutput$/, { role: "textLight" }],
];

/** One syntax class with its resolved style. */
export type ChromaRule = {
  cls: string;
  token: string;
  color: string | null;
  background: string | null;
  bold: boolean;
  italic: boolean;
  /** Backgrounds the text can appear on (for the contrast check). */
  on: string[];
};

/** Union of (class, token name) of the upstream chroma files of all supported tags, sorted by class. */
export function upstreamClasses(): Map<string, string> {
  const found = new Map<string, string>();
  for (const entry of readSupport().supported) {
    for (const mode of ["light", "dark"]) {
      const file = new URL(`${upstreamName(entry)}/chroma-${mode}.css`, upstreamDir);
      for (const line of readFileSync(file, "utf8").split("\n")) {
        const m = /^\.chroma \.([a-z0-9]+)\s*\{.*\}\s*\/\*\s*(\w+)\s*\*\/\s*$/.exec(line);
        if (m) found.set(m[1], m[2]);
      }
    }
  }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b)));
}

/** Move the lightness of a color (away from the background) until it passes on all backgrounds. */
function ensureContrast(hex: string, backgrounds: string[], mode: Mode): string {
  const ok = (c: string) => backgrounds.every((bg) => wcagContrast(c, bg) >= TARGET_CONTRAST);
  if (ok(hex)) return hex;
  const base = oklch(parse(hex)!)!;
  const dir = mode === "light" ? -1 : 1;
  for (let step = 1; step <= 200; step++) {
    const l = Math.min(1, Math.max(0, base.l + (dir * step) / 200));
    const color = formatHex(clampChroma({ mode: "oklch", l, c: base.c ?? 0, h: base.h }, "oklch"));
    if (ok(color)) return color;
  }
  throw new Error(`No contrast for ${hex}`);
}

/** The resolved rules of one mode, one per upstream class that gets a style. */
export function chromaRules(mode: Mode): ChromaRule[] {
  const n = neutrals[mode];
  const t = tokens(mode);
  const base: Record<Exclude<Role, "none">, string> = {
    text: toHex(n.text),
    textLight: toHex(n.textLight),
    textLight3: toHex(n.textLight3),
    comment: toHex(n.textLight3),
    ...Object.fromEntries(
      (Object.keys(accents[mode]) as AccentName[]).map((a) => [a, toHex(accents[mode][a])]),
    ),
  } as Record<Exclude<Role, "none">, string>;
  const bodies = [toHex(n.body), toHex(n.raised)];

  const rules: ChromaRule[] = [];
  for (const [cls, token] of upstreamClasses()) {
    const style = RULES.find(([re]) => re.test(token))?.[1];
    if (!style) throw new Error(`Chroma token without a rule: ${token} (.${cls})`);
    const background = style.rowBg ? t[`--color-diff-${style.rowBg}-row-bg`] : null;
    const on = background ? [...bodies, background] : bodies;
    const color = style.role === "none" ? null : ensureContrast(base[style.role], on, mode);
    if (!color && !style.bold && !style.italic) continue;
    rules.push({
      cls,
      token,
      color,
      background,
      bold: style.bold ?? false,
      italic: style.italic ?? false,
      on,
    });
  }
  return rules;
}

/** CSS of the syntax highlight colors for one mode. */
export function chroma(mode: Mode): string {
  const lines = ["/* Syntax highlighting (Chroma). Generated from src/chroma.ts. */"];
  for (const r of chromaRules(mode)) {
    const decl: string[] = [];
    if (r.color) decl.push(`color: ${r.color}`);
    if (r.background) decl.push(`background-color: ${r.background}`);
    if (r.bold) decl.push("font-weight: bold");
    if (r.italic) decl.push("font-style: italic");
    lines.push(`.chroma .${r.cls} { ${decl.join("; ")}; } /* ${r.token} */`);
  }
  return lines.join("\n");
}
