import { expect, type Page } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { api, read } from "./catalog";

/** Puts a text page such as "about" in the shop, unless one is there already. */
export async function publishPage(owner: Page, key: string) {
  const path = `/pages/${key}`;
  const current = await read<components["schemas"]["PageDetails"]>(owner, path);
  if (current.publishedAt) return;
  const saved = await api(owner, "PUT", `${path}/draft`, {
    ...current.draft,
    version: current.version,
    titleAr: "دار خديجة",
    titleEn: "Dar Khadija",
    bodyHtmlAr: "<p>دار خديجة</p>",
    bodyHtmlEn: "<p>Dar Khadija</p>",
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const { version } = (await saved.json()) as { version: string };
  const published = await api(owner, "POST", `${path}/publish`, { version });
  expect(published.ok(), await published.text()).toBe(true);
}
