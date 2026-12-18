import { chromium, request } from "@playwright/test";
import type { FullConfig } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { AUTH_FILE, BASIC_AUTH, PASSWORD, USER, baseURL } from "./env.ts";

export default async function globalSetup(_config: FullConfig): Promise<void> {
  const url = baseURL();
  // Find the major, for the screenshot directory. Workers inherit process.env.
  if (!process.env.FORGEJO_MAJOR) {
    const api = await request.newContext({ baseURL: url });
    const res = await api.get("/api/v1/version");
    if (!res.ok()) throw new Error(`GET /api/v1/version: ${res.status()}`);
    const { version } = (await res.json()) as { version: string };
    process.env.FORGEJO_MAJOR = String(parseInt(version, 10));
    await api.dispose();
  }
  console.log(`QA: ${url} (Forgejo ${process.env.FORGEJO_MAJOR})`);

  // Log in once and keep the session.
  mkdirSync(dirname(AUTH_FILE), { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL: url });
  const page = await context.newPage();
  const response = await page.goto("/user/login");
  if (!response?.ok()) throw new Error(`login page: ${response?.status()}`);
  await page.fill("#user_name", USER);
  await page.fill("#password", PASSWORD);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/user/login")),
    page.press("#password", "Enter"),
  ]);
  await context.storageState({ path: AUTH_FILE });
  await browser.close();

  // Check the API login too.
  const api = await request.newContext({
    baseURL: url,
    extraHTTPHeaders: { Authorization: BASIC_AUTH },
  });
  const me = await api.get("/api/v1/user");
  if (!me.ok()) throw new Error(`GET /api/v1/user: ${me.status()}`);
  await api.dispose();
}
