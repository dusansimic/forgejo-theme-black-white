import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseRootVars, rootVarReferences } from "./lib/css-vars.ts";
import { readSupport, upstreamDir, upstreamName, type SupportEntry } from "./lib/support.ts";

type TokenFn = (mode: "light" | "dark") => Record<string, string>;

/** Variables we add on purpose, not used by upstream. */
const INTENTIONAL_EXTRA = new Set(["--is-dark-theme"]);

function read(entry: SupportEntry, file: string): string {
  const path = `${fileURLToPath(upstreamDir)}${upstreamName(entry)}/${file}`;
  return readFileSync(path, "utf8");
}

/** Variables a tag needs from the theme: theme-file vars + external base.css refs. */
function neededVars(entry: SupportEntry): {
  theme: Set<string>;
  base: Set<string>;
} {
  const theme = new Set<string>();
  for (const f of ["theme-forgejo-light.css", "theme-forgejo-dark.css"]) {
    for (const name of parseRootVars(read(entry, f)).keys()) theme.add(name);
  }
  const baseCss = read(entry, "base.css");
  const defined = parseRootVars(baseCss);
  const base = new Set<string>();
  for (const ref of rootVarReferences(baseCss)) {
    if (!defined.has(ref)) base.add(ref);
  }
  return { theme, base };
}

async function loadTokens(): Promise<TokenFn | null> {
  const file = new URL("../src/tokens.ts", import.meta.url);
  if (!existsSync(file)) return null;
  const mod = (await import(file.href)) as { tokens: TokenFn };
  return mod.tokens;
}

function groupByTags(names: Iterable<string>, usedBy: Map<string, string[]>): string[] {
  return [...names].sort().map((n) => `  ${n}  (${usedBy.get(n)!.join(", ")})`);
}

async function main(): Promise<void> {
  const support = readSupport();
  const allowlist = (await import("../src/parity-allowlist.ts")).parityAllowlist;

  const required = new Map<string, string[]>(); // from supported tags
  const previewNeeds = new Map<string, string[]>();
  const used = new Set<string>(); // any tag, any source
  const add = (map: Map<string, string[]>, name: string, label: string) => {
    const list = map.get(name) ?? [];
    if (!list.includes(label)) list.push(label);
    map.set(name, list);
  };

  for (const [list, target] of [
    [support.supported, required],
    [support.preview, previewNeeds],
  ] as const) {
    for (const entry of list) {
      const label = upstreamName(entry);
      const { theme, base } = neededVars(entry);
      for (const n of theme) {
        used.add(n);
        add(target, n, label);
      }
      if (base.size > 0) {
        console.log(
          `INFO ${label}: base.css reads ${base.size} variables from the theme: ${[...base].sort().join(", ")}`,
        );
      }
      for (const n of base) {
        used.add(n);
        add(target, n, `${label} base.css`);
      }
    }
  }
  for (const name of Object.keys(allowlist)) required.delete(name);

  const tokenFn = await loadTokens();
  if (!tokenFn) console.log("INFO src/tokens.ts not found: token maps are empty");
  const light = tokenFn ? tokenFn("light") : {};
  const dark = tokenFn ? tokenFn("dark") : {};
  const lightKeys = new Set(Object.keys(light));
  const darkKeys = new Set(Object.keys(dark));

  let failed = false;
  console.log(`Required variables (supported tags): ${required.size}`);

  for (const [mode, keys] of [
    ["light", lightKeys],
    ["dark", darkKeys],
  ] as const) {
    const missing = [...required.keys()].filter((n) => !keys.has(n));
    if (missing.length > 0) {
      failed = true;
      console.log(`\nFAIL ${mode}: ${missing.length} required variables missing`);
      console.log(groupByTags(missing, required).join("\n"));
    }
  }

  const onlyLight = [...lightKeys].filter((k) => !darkKeys.has(k)).sort();
  const onlyDark = [...darkKeys].filter((k) => !lightKeys.has(k)).sort();
  if (onlyLight.length > 0 || onlyDark.length > 0) {
    failed = true;
    console.log("\nFAIL light and dark key sets differ");
    if (onlyLight.length > 0) console.log(`  only in light: ${onlyLight.join(", ")}`);
    if (onlyDark.length > 0) console.log(`  only in dark: ${onlyDark.join(", ")}`);
  }

  const ours = new Set([...lightKeys, ...darkKeys]);
  const previewMissing = [...previewNeeds.keys()].filter((n) => !ours.has(n) && !allowlist[n]);
  if (previewMissing.length > 0) {
    console.log(`\nWARN preview: ${previewMissing.length} variables not in our token maps`);
    console.log(groupByTags(previewMissing, previewNeeds).join("\n"));
  }

  const extra = [...ours].filter((k) => !used.has(k) && !INTENTIONAL_EXTRA.has(k)).sort();
  if (extra.length > 0) {
    console.log(
      `\nINFO ${extra.length} keys in our maps are not used by any supported or preview tag:\n  ${extra.join(", ")}`,
    );
  }

  if (failed) {
    console.log("\ncheck-parity: FAILED");
    process.exit(1);
  }
  console.log("check-parity: OK");
}

await main();
