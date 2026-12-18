import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { supportFile, type ScheduleEntry, type Support, type SupportEntry } from "./lib/support.ts";

const SCHEDULE_URL = "https://codeberg.org/forgejo/docs/raw/branch/next/release-schedule.json";
const RELEASES_URL = "https://codeberg.org/api/v1/repos/forgejo/forgejo/releases";
const USER_AGENT = "forgejo-theme-bw-build";

/** Pure: pick supported and preview majors for a date (YYYY-MM-DD). */
export function computeSupport(
  schedule: ScheduleEntry[],
  today: string,
): { supported: SupportEntry[]; preview: SupportEntry[] } {
  const toEntry = (s: ScheduleEntry): SupportEntry => ({
    major: Number(s.major),
    lts: s.lts,
    release: s.release,
    eol: s.eol,
    tag: null,
  });
  const byMajor = (a: SupportEntry, b: SupportEntry) => a.major - b.major;
  const supported = schedule
    .filter((s) => s.release <= today && today < s.eol)
    .map(toEntry)
    .sort(byMajor);
  const preview = schedule
    .filter((s) => s.cut <= today && today < s.release)
    .map((s) => ({ ...toEntry(s), branch: `v${s.major}.${s.minor}/forgejo` }))
    .sort(byMajor);
  return { supported, preview };
}

async function fetchRetry(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res;
  }
}

type Release = { tag_name: string; draft: boolean; prerelease: boolean };

/** Find the latest stable tag for each major. Releases come newest first. */
async function latestTags(majors: number[]): Promise<Map<number, string>> {
  const found = new Map<number, string>();
  const need = new Set(majors);
  for (let page = 1; need.size > 0; page++) {
    const res = await fetchRetry(`${RELEASES_URL}?limit=50&page=${page}`);
    const releases = (await res.json()) as Release[];
    if (releases.length === 0) break;
    for (const r of releases) {
      if (r.draft || r.prerelease) continue;
      const m = /^v(\d+)\.\d+\.\d+$/.exec(r.tag_name);
      if (!m) continue;
      const major = Number(m[1]);
      if (!need.has(major)) continue;
      const prev = found.get(major);
      if (!prev || compareTags(r.tag_name, prev) > 0) found.set(major, r.tag_name);
    }
    // Releases are sorted by date: stop when every needed major is found
    // and the page no longer contains any of them.
    if (majors.every((mj) => found.has(mj))) {
      const stillHas = releases.some((r) =>
        majors.includes(Number(/^v(\d+)\./.exec(r.tag_name)?.[1])),
      );
      if (!stillHas) break;
    }
    if (releases.length < 50) break;
  }
  return found;
}

function compareTags(a: string, b: string): number {
  const pa = a.slice(1).split(".").map(Number);
  const pb = b.slice(1).split(".").map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      today: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const today = values.today ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("Bad --today value");

  const schedule = (await (await fetchRetry(SCHEDULE_URL)).json()) as ScheduleEntry[];
  const { supported, preview } = computeSupport(schedule, today);

  const tags = await latestTags(supported.map((s) => s.major));
  for (const s of supported) {
    const tag = tags.get(s.major);
    if (!tag) {
      const msg = `No stable release found for major ${s.major}`;
      // A simulated future date (--today) may name majors that do not exist yet.
      if (!values["dry-run"]) throw new Error(msg);
      console.error(`WARN ${msg}`);
    }
    s.tag = tag ?? null;
  }

  const support: Support = { generated: today, supported, preview };
  const json = JSON.stringify(support, null, 2) + "\n";
  if (values["dry-run"]) process.stdout.write(json);
  else {
    writeFileSync(supportFile, json);
    console.log(
      `support.json: supported ${supported.map((s) => s.major).join(", ")}; preview ${preview.map((s) => s.major).join(", ") || "none"}`,
    );
  }
}

if (import.meta.main) await main();
