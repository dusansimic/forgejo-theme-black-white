// Release script. Usage: mise run release -- <major|minor|patch> [--dry-run]
// Never pushes. A dry run does all file changes in a temporary copy.
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { bumpVersion, majorsText, updateChangelog, updateReadmeTable } from "./lib/release.ts";
import type { Bump } from "./lib/release.ts";
import type { Support } from "./lib/support.ts";

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { "dry-run": { type: "boolean", default: false } },
});
const bump = positionals[0];
if (bump !== "major" && bump !== "minor" && bump !== "patch") {
  fail("Usage: mise run release -- <major|minor|patch> [--dry-run]");
}
const dryRun = values["dry-run"];
const realRoot = fileURLToPath(new URL("../", import.meta.url));
const today = new Date().toISOString().slice(0, 10);

// 1. Preconditions
const dirty = git(realRoot, "status", "--porcelain").trim();
if (dirty) {
  if (!dryRun) fail("The working tree is not clean. Commit or stash your changes first.");
  console.warn("Warning: the working tree is not clean (allowed in a dry run).");
}
const support = JSON.parse(readFileSync(join(realRoot, "support.json"), "utf8")) as Support;
if (support.generated !== today) {
  fail(
    `support.json was generated on ${support.generated}, not today (${today}). Run: mise run support:update`,
  );
}
console.log("Running mise run check ...");
if (spawnSync("mise", ["run", "check"], { cwd: realRoot, stdio: "inherit" }).status !== 0) {
  fail("mise run check failed. Fix the problems first.");
}

// 2. Work directory: the real tree, or a copy for a dry run
let root = realRoot;
let tempDir: string | undefined;
if (dryRun) {
  tempDir = mkdtempSync(join(tmpdir(), "bw-release-"));
  root = join(tempDir, "repo");
  const files = git(realRoot, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    .split("\0")
    .filter((file) => file && existsSync(join(realRoot, file)));
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(realRoot, file), join(root, file));
  }
  symlinkSync(join(realRoot, "node_modules"), join(root, "node_modules"));
  console.log(`Dry run: working in a temporary copy (${root}).`);
}

try {
  const pkgFile = join(root, "package.json");
  const pkgText = readFileSync(pkgFile, "utf8");
  const pkg = JSON.parse(pkgText) as { version: string };
  const version = bumpVersion(pkg.version, bump as Bump);
  const tags = support.supported.map((e) => e.tag).filter((t): t is string => t !== null);
  const majors = majorsText(support.supported);
  const tag = `v${version}`;
  console.log(`Version: ${pkg.version} -> ${version} (tag ${tag})`);

  // 3. package.json and CHANGELOG.md
  writeFileSync(pkgFile, pkgText.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`));
  const changelogFile = join(root, "CHANGELOG.md");
  writeFileSync(
    changelogFile,
    updateChangelog(readFileSync(changelogFile, "utf8"), version, today, tags),
  );

  // 4. Rebuild dist/
  execFileSync("node", ["scripts/build.ts"], { cwd: root, stdio: "inherit" });

  // 5. README table
  const readmeFile = join(root, "README.md");
  writeFileSync(readmeFile, updateReadmeTable(readFileSync(readmeFile, "utf8"), version, majors));

  // 6. Tarball
  const stage = mkdtempSync(join(tmpdir(), "bw-stage-"));
  mkdirSync(join(stage, "css"));
  for (const mode of ["light", "dark", "auto"]) {
    cpSync(join(root, `dist/theme-bw-${mode}.css`), join(stage, `css/theme-bw-${mode}.css`));
  }
  mkdirSync(join(stage, "forgejo-18+/options/locale_next"), { recursive: true });
  cpSync(
    join(root, "locale_next/locale_en-US.json"),
    join(stage, "forgejo-18+/options/locale_next/locale_en-US.json"),
  );
  writeFileSync(
    join(stage, "INSTALL.md"),
    readFileSync(join(root, "scripts/templates/INSTALL.md"), "utf8")
      .replaceAll("{{VERSION}}", version)
      .replaceAll("{{MAJORS}}", majors),
  );
  cpSync(join(root, "LICENSE"), join(stage, "LICENSE"));
  mkdirSync(join(root, "release"), { recursive: true });
  const tarball = join(root, "release", `forgejo-theme-bw-${tag}.tar.gz`);
  execFileSync(
    "bash",
    [
      "-c",
      'set -o pipefail; tar --sort=name --mtime="$1T00:00:00Z" --owner=0 --group=0 --numeric-owner ' +
        '-cf - -C "$2" css forgejo-18+ INSTALL.md LICENSE | gzip -n -9 > "$3"',
      "bash",
      today,
      stage,
      tarball,
    ],
    { stdio: "inherit" },
  );
  rmSync(stage, { recursive: true });

  // 7. Report, commit and tag
  const section = readFileSync(changelogFile, "utf8")
    .split(/^## \[/m)
    .find((part) => part.startsWith(`${version}]`));
  const tagMessage = `Black & White theme ${tag}\n\nTested with Forgejo: ${tags.join(", ")}`;
  if (dryRun) {
    console.log(`\n--- CHANGELOG section ---\n## [${section?.trimEnd()}`);
    const readme = readFileSync(readmeFile, "utf8");
    const a = readme.indexOf("<!-- compat:start -->");
    const b = readme.indexOf("<!-- compat:end -->") + "<!-- compat:end -->".length;
    console.log(`\n--- README table ---\n${readme.slice(a, b)}`);
    console.log("\n--- Tarball listing ---");
    console.log(execFileSync("tar", ["-tvzf", tarball], { encoding: "utf8" }));
    console.log("--- dist/ header ---");
    console.log(
      readFileSync(join(root, "dist/theme-bw-light.css"), "utf8")
        .split("\n")
        .slice(0, 5)
        .join("\n"),
    );
    console.log("\n--- Git commands that a real run would execute ---");
    console.log("git add package.json CHANGELOG.md README.md dist");
    console.log(`git commit -m "chore(release): ${tag}"`);
    console.log(`git tag -a ${tag} -m "${tagMessage.replaceAll("\n", "\\n")}"`);
    console.log("\nDry run done. The real working tree is not changed.");
  } else {
    git(root, "add", "package.json", "CHANGELOG.md", "README.md", "dist");
    git(root, "commit", "-m", `chore(release): ${tag}`);
    git(root, "tag", "-a", tag, "-m", tagMessage);
    console.log(`\nCommitted and tagged ${tag}. Tarball: ${tarball}`);
    console.log("\nReminder: qa:matrix must have passed for every supported major.");
    console.log("Next steps (manual, need approval from the owner):");
    console.log(`  git push origin <branch> ${tag}`);
    console.log(`  Create a release page for ${tag} and attach ${tarball}`);
  }
} finally {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
}
if (dryRun) console.log("Reminder: mise run qa:matrix must have passed before a real release.");
