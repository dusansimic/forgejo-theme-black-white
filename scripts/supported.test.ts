import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSupport } from "./supported.ts";
import type { ScheduleEntry } from "./lib/support.ts";

const schedule = JSON.parse(
  readFileSync(new URL("./fixtures/release-schedule.json", import.meta.url), "utf8"),
) as ScheduleEntry[];

const majors = (list: { major: number }[]) => list.map((e) => e.major);

test("2026-12-18: 15 and 17 supported, 18 preview", () => {
  const r = computeSupport(schedule, "2026-12-18");
  assert.deepEqual(majors(r.supported), [15, 17]);
  assert.deepEqual(majors(r.preview), [18]);
  assert.equal(r.preview[0].branch, "v18.0/forgejo");
  assert.equal(r.supported[0].lts, true);
});

test("2027-01-20: 18 released, 17 still in overlap", () => {
  const r = computeSupport(schedule, "2027-01-20");
  assert.deepEqual(majors(r.supported), [15, 17, 18]);
  assert.deepEqual(majors(r.preview), []);
});

test("2027-07-16: 15 is EOL, 19 and 20 supported", () => {
  const r = computeSupport(schedule, "2027-07-16");
  assert.deepEqual(majors(r.supported), [19, 20]);
});

test("boundaries: release day is supported, EOL day is not", () => {
  assert.deepEqual(majors(computeSupport(schedule, "2027-01-14").supported), [15, 17, 18]);
  assert.deepEqual(majors(computeSupport(schedule, "2027-01-28").supported), [15, 18]);
});
