import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** One line in the format of `sha256sum`: "<hash>  <file name>\n". */
export function sha256Line(data: Uint8Array, fileName: string): string {
  return `${createHash("sha256").update(data).digest("hex")}  ${fileName}\n`;
}

/**
 * Builds `release/forgejo-theme-bw-v<version>.tar.gz` and its `.sha256` file.
 * `date` (YYYY-MM-DD) is the mtime of all files in the tarball. The same files and the
 * same date give the same bytes. Returns the path of the tarball.
 */
export function pack(root: string, version: string, majors: string, date: string): string {
  const stage = mkdtempSync(join(tmpdir(), "bw-stage-"));
  try {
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
    const fileName = `forgejo-theme-bw-v${version}.tar.gz`;
    const tarball = join(root, "release", fileName);
    execFileSync(
      "bash",
      [
        "-c",
        'set -o pipefail; tar --sort=name --mtime="$1T00:00:00Z" --owner=0 --group=0 --numeric-owner ' +
          '-cf - -C "$2" css forgejo-18+ INSTALL.md LICENSE | gzip -n -9 > "$3"',
        "bash",
        date,
        stage,
        tarball,
      ],
      { stdio: "inherit" },
    );
    writeFileSync(`${tarball}.sha256`, sha256Line(readFileSync(tarball), fileName));
    return tarball;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
