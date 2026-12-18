import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const USER = "dev";
export const PASSWORD = "dev-password-123";
export const AUTH_FILE = fileURLToPath(new URL("../screenshots/.auth/state.json", import.meta.url));
export const BASIC_AUTH = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString("base64")}`;

type Support = { supported: { major: number }[]; preview: { major: number }[] };

/** URL of the instance: FORGEJO_URL, else the newest supported major on FORGEJO_PORT_BASE + index. */
export function baseURL(): string {
  if (process.env.FORGEJO_URL) return process.env.FORGEJO_URL.replace(/\/$/, "");
  const support = JSON.parse(
    readFileSync(new URL("../support.json", import.meta.url), "utf8"),
  ) as Support;
  const base = Number(process.env.FORGEJO_PORT_BASE ?? "3000");
  const index = support.supported.length - 1;
  return `http://127.0.0.1:${base + index}`;
}

export const THEMES = [
  { theme: "bw-light", dir: "bw-light", colorScheme: "light" },
  { theme: "bw-dark", dir: "bw-dark", colorScheme: "dark" },
  { theme: "bw-auto", dir: "bw-auto-light", colorScheme: "light" },
  { theme: "bw-auto", dir: "bw-auto-dark", colorScheme: "dark" },
] as const;
