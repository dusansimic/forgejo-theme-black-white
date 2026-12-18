import { readFileSync } from "node:fs";

export type ScheduleEntry = {
  major: string;
  minor: string;
  cut: string;
  release: string;
  eol: string;
  lts: boolean;
};

export type SupportEntry = {
  major: number;
  lts: boolean;
  release: string;
  eol: string;
  tag: string | null;
  branch?: string;
};

export type Support = {
  generated: string;
  supported: SupportEntry[];
  preview: SupportEntry[];
};

export const supportFile = new URL("../../support.json", import.meta.url);
export const upstreamDir = new URL("../../upstream/", import.meta.url);

export function readSupport(): Support {
  return JSON.parse(readFileSync(supportFile, "utf8")) as Support;
}

/** Directory name inside `upstream/` for an entry. */
export function upstreamName(entry: SupportEntry): string {
  return entry.tag ?? `preview-${entry.major}`;
}
