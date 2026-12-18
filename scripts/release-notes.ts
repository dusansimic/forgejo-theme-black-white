// Prints the CHANGELOG.md section of a version, without the heading.
// Usage: mise run release:notes [-- <version>]   (default: version in package.json)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractReleaseNotes } from "./lib/release.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
let version = process.argv[2]?.replace(/^v/, "");
if (!version) {
  version = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string })
    .version;
}
try {
  process.stdout.write(
    extractReleaseNotes(readFileSync(join(root, "CHANGELOG.md"), "utf8"), version),
  );
} catch (error) {
  console.error(`Error: ${(error as Error).message}`);
  process.exit(1);
}
