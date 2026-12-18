import { request } from "@playwright/test";
import { BASIC_AUTH, baseURL } from "./env.ts";

/** Put the dev user back on the default theme. */
export default async function globalTeardown(): Promise<void> {
  const api = await request.newContext({
    baseURL: baseURL(),
    extraHTTPHeaders: { Authorization: BASIC_AUTH },
  });
  await api.patch("/api/v1/user/settings", { data: { theme: "bw-auto" } });
  await api.dispose();
}
