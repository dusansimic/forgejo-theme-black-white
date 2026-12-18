import { mkdirSync, writeFileSync } from "node:fs";
import { tokens } from "../src/tokens.ts";

const outDir = new URL("../screenshots/", import.meta.url);
const light = tokens("light");
const dark = tokens("dark");
const isColor = (value: string) => /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(value);

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function cell(value: string, bg: string): string {
  const chip = isColor(value)
    ? `<span class="chip" style="background:${value}"></span>`
    : `<span class="chip none"></span>`;
  return `<td style="background:${bg}">${chip}<code>${escape(value)}</code></td>`;
}

const rows = Object.keys(light)
  .map(
    (name) =>
      `<tr><th>${name}</th>${cell(light[name], light["--color-body"])}${cell(dark[name], dark["--color-body"])}</tr>`,
  )
  .join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Black &amp; White swatches</title>
<style>
body { font: 13px system-ui, sans-serif; margin: 16px; }
table { border-collapse: collapse; }
th { text-align: left; font-weight: normal; padding: 2px 12px 2px 0; font-family: monospace; }
td { padding: 2px 12px; font-family: monospace; }
td.light { color: #000; } td.dark { color: #fff; }
.chip { display: inline-block; width: 28px; height: 16px; margin-right: 8px; vertical-align: middle; border: 1px solid #8888; }
.chip.none { background: repeating-linear-gradient(45deg, #8884 0 4px, transparent 4px 8px); }
td:nth-child(2) { color: #000; } td:nth-child(3) { color: #fff; }
</style></head><body>
<h1>Black &amp; White swatches (${Object.keys(light).length} tokens)</h1>
<table><tr><th>Variable</th><th>Light</th><th>Dark</th></tr>
${rows}
</table></body></html>
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(new URL("swatches.html", outDir), html);
console.log("swatches: wrote screenshots/swatches.html");
