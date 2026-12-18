import { test } from "node:test";
import assert from "node:assert/strict";
import { bumpVersion, extractReleaseNotes, updateChangelog, updateReadmeTable } from "./release.ts";

test("bumpVersion", () => {
  assert.equal(bumpVersion("0.0.0", "major"), "1.0.0");
  assert.equal(bumpVersion("1.2.3", "minor"), "1.3.0");
  assert.equal(bumpVersion("1.2.3", "patch"), "1.2.4");
});

test("updateChangelog moves the Unreleased content", () => {
  const input = "# Changelog\n\n## [Unreleased]\n\n### Added\n\n- A\n";
  const out = updateChangelog(input, "1.0.0", "2026-12-18", ["v15.0.14", "v17.0.4"]);
  assert.match(
    out,
    /## \[Unreleased\]\n\n## \[1\.0\.0\] - 2026-12-18\n\nTested with Forgejo: v15\.0\.14, v17\.0\.4\n\n### Added\n\n- A\n/,
  );
});

test("updateChangelog fails on empty Unreleased", () => {
  assert.throws(() => updateChangelog("## [Unreleased]\n\n## [1.0.0] - x\n", "1.0.1", "d", []));
});

test("updateReadmeTable adds rows, newest first", () => {
  const readme = [
    "a",
    "<!-- compat:start -->",
    "",
    "| Theme version | Forgejo majors |",
    "| --- | --- |",
    "| unreleased | 15 (LTS), 17 |",
    "",
    "<!-- compat:end -->",
    "b",
  ].join("\n");
  const one = updateReadmeTable(readme, "1.0.0", "15 (LTS), 17");
  assert.ok(!one.includes("unreleased"));
  const two = updateReadmeTable(one, "1.1.0", "17, 18");
  assert.ok(two.indexOf("| 1.1.0 |") < two.indexOf("| 1.0.0 |"));
  assert.equal(updateReadmeTable(two, "1.1.0", "17, 18"), two);
});

test("extractReleaseNotes returns one section body", () => {
  const log = [
    "# Changelog",
    "",
    "## [Unreleased]",
    "",
    "## [1.1.0] - 2026-12-19",
    "",
    "Tested with Forgejo: v17.0.4",
    "",
    "### Added",
    "",
    "- B",
    "",
    "## [1.0.0] - 2026-12-18",
    "",
    "- A",
    "",
    "[Unreleased]: https://x/compare/v1.1.0...HEAD",
  ].join("\n");
  assert.equal(
    extractReleaseNotes(log, "1.1.0"),
    "Tested with Forgejo: v17.0.4\n\n### Added\n\n- B\n",
  );
  assert.equal(extractReleaseNotes(log, "1.0.0"), "- A\n");
});

test("extractReleaseNotes fails on a missing or empty section", () => {
  assert.throws(() => extractReleaseNotes("## [Unreleased]\n\n- A\n", "1.0.0"), /no section/);
  assert.throws(
    () => extractReleaseNotes("## [1.0.0] - d\n\n## [0.9.0] - d\n- x\n", "1.0.0"),
    /empty/,
  );
});
