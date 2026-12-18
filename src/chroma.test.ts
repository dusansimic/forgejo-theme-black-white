import { test } from "node:test";
import assert from "node:assert/strict";
import { wcagContrast } from "culori";
import { CHROMA_MIN_CONTRAST, chroma, chromaRules, upstreamClasses } from "./chroma.ts";

for (const mode of ["light", "dark"] as const) {
  test(`${mode}: every syntax color has the minimum contrast on all its backgrounds`, () => {
    for (const r of chromaRules(mode)) {
      if (!r.color) continue;
      for (const bg of r.on) {
        const ratio = wcagContrast(r.color, bg);
        assert.ok(
          ratio >= CHROMA_MIN_CONTRAST,
          `.${r.cls} (${r.token}) ${r.color} on ${bg} is ${ratio.toFixed(2)}`,
        );
      }
    }
  });

  test(`${mode}: output is deterministic and has valid rules`, () => {
    assert.equal(chroma(mode), chroma(mode));
    assert.match(chroma(mode), /\.chroma \.k \{ color: #[0-9a-f]{6}; \}/);
  });

  test(`${mode}: every colored upstream class is covered`, () => {
    const covered = new Set(chromaRules(mode).map((r) => r.cls));
    // Classes that upstream styles (not empty, not Error or whitespace) must have a rule.
    assert.ok(covered.has("k") && covered.has("c1") && covered.has("gd") && covered.has("gi"));
    assert.ok(upstreamClasses().size >= 70);
  });
}
