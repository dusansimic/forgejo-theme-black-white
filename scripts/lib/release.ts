import type { SupportEntry } from "./support.ts";

export type Bump = "major" | "minor" | "patch";

export function bumpVersion(version: string, bump: Bump): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`Bad version: ${version}`);
  let [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (bump === "major") [major, minor, patch] = [major + 1, 0, 0];
  else if (bump === "minor") [minor, patch] = [minor + 1, 0];
  else patch += 1;
  return `${major}.${minor}.${patch}`;
}

/** "15 (LTS), 17" */
export function majorsText(supported: SupportEntry[]): string {
  return supported.map((e) => `${e.major}${e.lts ? " (LTS)" : ""}`).join(", ");
}

/**
 * Moves the `## [Unreleased]` content to a new version section.
 * Keeps an empty `## [Unreleased]`. Updates compare links only if the file has them.
 */
export function updateChangelog(
  text: string,
  version: string,
  date: string,
  tags: string[],
): string {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === "## [Unreleased]");
  if (start === -1) throw new Error("CHANGELOG.md has no '## [Unreleased]' heading.");
  let end = lines.findIndex((line, i) => i > start && /^(## \[|\[[^\]]+\]: )/.test(line));
  if (end === -1) end = lines.length;
  const body = lines
    .slice(start + 1, end)
    .join("\n")
    .trim();
  if (body === "") {
    throw new Error("'## [Unreleased]' in CHANGELOG.md is empty. Add the changes first.");
  }
  const section = [
    "## [Unreleased]",
    "",
    `## [${version}] - ${date}`,
    "",
    `Tested with Forgejo: ${tags.join(", ")}`,
    "",
    body,
    "",
  ];
  let out = [...lines.slice(0, start), ...section, ...lines.slice(end)].join("\n");
  const link = /^\[Unreleased\]: (.*)\/compare\/(v[^.\s]+\.[^.\s]+\.[^.\s]+)\.\.\.HEAD$/m.exec(out);
  if (link) {
    const [whole, base, previous] = link as unknown as [string, string, string];
    out = out.replace(
      whole,
      `[Unreleased]: ${base}/compare/v${version}...HEAD\n[${version}]: ${base}/compare/${previous}...v${version}`,
    );
  }
  return out;
}

const startMarker = "<!-- compat:start -->";
const endMarker = "<!-- compat:end -->";

/** Adds one row (newest first) to the table between the markers. Drops the "unreleased" row. */
export function updateReadmeTable(text: string, version: string, majors: string): string {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);
  if (start === -1 || end === -1 || end < start) {
    throw new Error("README.md has no compat markers.");
  }
  const inner = text.slice(start + startMarker.length, end).trim();
  const rows = inner
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .filter((line) => !/^\|\s*unreleased\s*\|/i.test(line))
    .filter((line) => !line.startsWith(`| ${version} |`));
  const table = [
    "| Theme version | Forgejo majors |",
    "| ------------- | -------------- |",
    `| ${version} | ${majors} |`,
    ...rows,
  ].join("\n");
  return `${text.slice(0, start + startMarker.length)}\n\n${table}\n\n${text.slice(end)}`;
}

/** Returns the body of the `## [version] - date` section, without the heading. */
export function extractReleaseNotes(text: string, version: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
  if (start === -1) throw new Error(`CHANGELOG.md has no section '## [${version}]'.`);
  let end = lines.findIndex((line, i) => i > start && /^(## \[|\[[^\]]+\]: )/.test(line));
  if (end === -1) end = lines.length;
  const body = lines
    .slice(start + 1, end)
    .join("\n")
    .trim();
  if (body === "") throw new Error(`The CHANGELOG.md section '## [${version}]' is empty.`);
  return `${body}\n`;
}
