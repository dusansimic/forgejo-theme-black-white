/** Remove CSS comments. */
export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Return the bodies of all top-level `:root { ... }` blocks (brace-aware). */
export function rootBlocks(css: string): string[] {
  const text = stripComments(css);
  const blocks: string[] = [];
  const re = /(^|[}\s;])(:root)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    while (i < text.length && depth > 0) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
      i++;
    }
    blocks.push(text.slice(start, i - 1));
    re.lastIndex = i;
  }
  return blocks;
}

/** Split a block body into `name: value` declarations (ignores nested rules). */
function declarations(body: string): [string, string][] {
  const out: [string, string][] = [];
  let depth = 0;
  let current = "";
  let paren = 0;
  for (const ch of body) {
    if (ch === "(") paren++;
    else if (ch === ")") paren--;
    if (ch === "{") depth++;
    if (depth === 0 && ch === ";" && paren === 0) {
      push(current);
      current = "";
      continue;
    }
    if (ch === "}") {
      depth--;
      if (depth === 0) current = "";
      continue;
    }
    if (depth === 0) current += ch;
  }
  push(current);
  return out;

  function push(decl: string): void {
    const idx = decl.indexOf(":");
    if (idx < 0) return;
    const name = decl.slice(0, idx).trim();
    if (!name.startsWith("--")) return;
    out.push([name, decl.slice(idx + 1).trim()]);
  }
}

/** Custom properties declared in all `:root` blocks. Later blocks win. */
export function parseRootVars(css: string): Map<string, string> {
  const vars = new Map<string, string>();
  for (const block of rootBlocks(css)) {
    for (const [name, value] of declarations(block)) vars.set(name, value);
  }
  return vars;
}

/** Names used as `var(--x)` inside the `:root` blocks of a file. */
export function rootVarReferences(css: string): Set<string> {
  const refs = new Set<string>();
  for (const block of rootBlocks(css)) {
    for (const m of block.matchAll(/var\(\s*(--[\w-]+)/g)) refs.add(m[1]);
  }
  return refs;
}
