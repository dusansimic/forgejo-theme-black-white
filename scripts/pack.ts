// Builds the release tarball and its checksum from the current tree.
// Usage: mise run release:pack
// The file dates are the committer date of HEAD in UTC (release.ts uses the UTC date too),
// so the same commit gives the same bytes.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pack } from "./lib/pack.ts";
import { majorsText } from "./lib/release.ts";
import type { Support } from "./lib/support.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
const support = JSON.parse(readFileSync(join(root, "support.json"), "utf8")) as Support;
const date = execFileSync("git", ["log", "-1", "--format=%cd", "--date=format-local:%Y-%m-%d"], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, TZ: "UTC" },
}).trim();
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error(`Error: cannot read the committer date of HEAD (got "${date}").`);
  process.exit(1);
}
const tarball = pack(root, pkg.version, majorsText(support.supported), date);
console.log(`Packed ${tarball} (file date ${date}).`);
console.log(readFileSync(`${tarball}.sha256`, "utf8").trim());
