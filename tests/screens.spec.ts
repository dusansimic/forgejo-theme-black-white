// Full-page screenshots of the theme on many Forgejo pages, for review by a person.
// There is no pixel baseline. A test fails only on an HTTP error or a missing element.
// Output: screenshots/forgejo-<major>/<theme>/<page>.png
import { expect, request, test } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";
import { AUTH_FILE, BASIC_AUTH, THEMES, baseURL } from "./env.ts";

const REPO = "/dev/showcase";

type Page_ = {
  name: string;
  path: (ids: Ids) => string;
  /** Wait for this selector (must exist). */
  wait?: string;
  /** Wait for this selector, but do not fail when it is missing. */
  soft?: string;
  signedOut?: boolean;
};
type Ids = { issue: number; pr: number };

const PAGES: Page_[] = [
  { name: "dashboard", path: () => "/", wait: "body" },
  { name: "repo-home", path: () => REPO, wait: "#readme, .markup" },
  {
    name: "file-view",
    path: () => `${REPO}/src/branch/main/src/main.go`,
    wait: ".code-view, .file-view",
  },
  { name: "issues-list", path: () => `${REPO}/issues`, wait: "#issue-list, .issue.list" },
  { name: "issue-detail", path: (ids) => `${REPO}/issues/${ids.issue}`, wait: ".timeline" },
  {
    name: "pr-files",
    path: (ids) => `${REPO}/pulls/${ids.pr}/files`,
    wait: "#diff-file-boxes, .diff-file-box",
  },
  { name: "pr-conversation", path: (ids) => `${REPO}/pulls/${ids.pr}`, wait: ".timeline" },
  {
    name: "repo-settings",
    path: () => `${REPO}/settings`,
    wait: ".danger.segment, .ui.danger",
  },
  { name: "labels", path: () => `${REPO}/labels`, wait: ".label-list, .ui.label" },
  { name: "releases", path: () => `${REPO}/releases`, wait: "#release-list, .release-list" },
  {
    name: "profile-heatmap",
    path: () => "/dev?tab=activity",
    wait: "body",
    soft: "#user-heatmap svg, #user-heatmap canvas, .heatmap-container",
  },
  { name: "activity", path: () => `${REPO}/activity`, wait: "body", soft: "canvas" },
  { name: "code-frequency", path: () => `${REPO}/activity/code-frequency`, wait: "canvas" },
  { name: "settings-appearance", path: () => "/user/settings/appearance", wait: "form" },
  { name: "explore", path: () => "/explore/repos", wait: "body" },
  { name: "ansi-file", path: () => `${REPO}/src/branch/main/ansi.sh-session`, wait: "body" },
  {
    name: "file-editor",
    path: () => `${REPO}/_edit/main/src/main.go`,
    wait: "form",
    soft: ".monaco-editor, .CodeMirror",
  },
  {
    name: "new-issue",
    path: () => `${REPO}/issues/new`,
    wait: "form",
    soft: ".EasyMDEContainer, .combo-markdown-editor",
  },
  { name: "wiki", path: () => `${REPO}/wiki`, wait: ".markup, .wiki-content-main, body" },
  { name: "login", path: () => "/user/login", wait: "#user_name", signedOut: true },
];

async function lookup(api: APIRequestContext): Promise<Ids> {
  const issues = (await (
    await api.get(`/api/v1/repos/dev/showcase/issues?type=issues&state=all&limit=50`)
  ).json()) as {
    number: number;
    comments: number;
  }[];
  const issue = issues.find((i) => i.comments > 0) ?? issues[0];
  const prs = (await (
    await api.get(`/api/v1/repos/dev/showcase/pulls?state=open&limit=50`)
  ).json()) as {
    number: number;
  }[];
  if (!issue || !prs[0]) throw new Error("Seed data missing: run `mise run dev:seed`");
  return { issue: issue.number, pr: prs[0].number };
}

async function visit(page: Page, p: Page_, ids: Ids): Promise<void> {
  const response = await page.goto(p.path(ids), { waitUntil: "load" });
  expect(response?.status(), `HTTP status of ${p.path(ids)}`).toBeLessThan(400);
  // "networkidle" never settles on Forgejo (event source). Wait for an element instead.
  if (p.wait) await expect(page.locator(p.wait).first()).toBeAttached({ timeout: 15_000 });
  if (p.soft)
    await page
      .locator(p.soft)
      .first()
      .waitFor({ timeout: 8_000 })
      .catch(() => {});
  await page.waitForTimeout(500);
}

let ids: Ids;
let api: APIRequestContext;

test.beforeAll(async () => {
  api = await request.newContext({
    baseURL: baseURL(),
    extraHTTPHeaders: { Authorization: BASIC_AUTH },
  });
  ids = await lookup(api);
});
test.afterAll(async () => {
  await api.dispose();
});

for (const t of THEMES) {
  test.describe(t.dir, () => {
    test.use({ colorScheme: t.colorScheme });
    test.beforeAll(async () => {
      const res = await api.patch("/api/v1/user/settings", { data: { theme: t.theme } });
      expect(res.status(), "set theme").toBeLessThan(300);
    });

    for (const p of PAGES) {
      test(`${t.dir} / ${p.name}`, async ({ browser }) => {
        const context = await browser.newContext({
          baseURL: baseURL(),
          viewport: { width: 1280, height: 800 },
          colorScheme: t.colorScheme,
          storageState: p.signedOut ? { cookies: [], origins: [] } : AUTH_FILE,
        });
        const page = await context.newPage();
        try {
          await visit(page, p, ids);
          const major = process.env.FORGEJO_MAJOR ?? "unknown";
          await page.screenshot({
            path: `screenshots/forgejo-${major}/${t.dir}/${p.name}.png`,
            fullPage: true,
            animations: "disabled",
          });
        } finally {
          await context.close();
        }
      });
    }
  });
}
