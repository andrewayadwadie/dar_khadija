import { type Browser, expect, type Page } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { api, read } from "./catalog";
import { dashboardUrl, signIn } from "./dashboard";

type Schemas = components["schemas"];

/** What the shop says about how to reach it. */
export interface Store {
  contact: Record<
    "brandEmail" | "addressAr" | "addressEn" | "mapUrl" | "workingHoursAr" | "workingHoursEn",
    string | null
  >;
  phones: Schemas["PhoneInput"][];
  socialLinks: Schemas["SocialLinkInput"][];
}

/** Where the emails about messages go in the tests. */
export const BRAND = "brand014@example.com";

/** A shop that can be reached in every way. */
export const STORE: Store = {
  contact: {
    brandEmail: BRAND,
    addressAr: "١٢ شارع التحرير، الدقي، الجيزة",
    addressEn: "12 Tahrir St, Dokki, Giza",
    mapUrl: "https://maps.example.com/store",
    workingHoursAr: "يومياً من ١٠ ص إلى ١٠ م",
    workingHoursEn: "Daily, 10 am to 10 pm",
  },
  phones: [
    {
      id: null,
      labelAr: "الطلبات",
      labelEn: "Orders",
      number: "01012345678",
      isWhatsApp: true,
      isPrimaryWhatsApp: true,
    },
    {
      id: null,
      labelAr: "المحل",
      labelEn: "The shop",
      number: "+20233456789",
      isWhatsApp: false,
      isPrimaryWhatsApp: false,
    },
  ],
  socialLinks: [
    { id: null, platform: "Instagram", url: "https://instagram.com/dk014", isActive: true },
  ],
};

export async function asOwner(browser: Browser, work: (page: Page) => Promise<void>) {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  try {
    await signIn(page);
    await work(page);
  } finally {
    await page.close();
  }
}

export async function saveStore(page: Page, { contact, ...rest }: Store) {
  const { version } = (await read<Schemas["AdminSettings"]>(page, "/settings")).contact;
  const saved = await api(page, "PUT", "/settings/contact", { ...contact, ...rest, version });
  expect(saved.ok(), await saved.text()).toBe(true);
}

export const received = (page: Page) => page.getByText("وصلتنا رسالتكِ، هنرد عليكِ قريباً");

/** Fills in the form of the Arabic contact page. */
export async function fillIn(page: Page, phone: string, message: string, name = "منى عادل") {
  await page.getByLabel("الاسم", { exact: true }).fill(name);
  await page.getByLabel("رقم الهاتف").fill(phone);
  await page.getByLabel("موضوع الرسالة").selectOption({ label: "شكوى" });
  await page.getByLabel("رسالتكِ").fill(message);
}
