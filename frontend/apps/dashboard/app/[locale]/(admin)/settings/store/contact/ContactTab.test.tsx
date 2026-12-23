import { ApiProvider } from "@dar-khadija/api-client";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "../read-only";
import { type AdminSettings, cleanPhone, isPhone, isWebAddress, merge, toValues } from "./contact";
import { ContactTab } from "./ContactTab";

const t = messages.dashboard.store;

const settings: AdminSettings = {
  contact: {
    brandEmail: "hello@example.com",
    addressAr: null,
    addressEn: null,
    mapUrl: null,
    workingHoursAr: null,
    workingHoursEn: null,
    version: 3,
    savedAt: "2026-12-01T09:20:00Z",
    savedBy: "ندى السيد",
  },
  phones: [
    phone(1, "خدمة العملاء", "+201012345678", true, true),
    phone(2, "الطلبات", "+201123456789", true),
    phone(3, "الخط الأرضي", "+20233456789", false),
  ],
  socialLinks: [link(11, "Instagram"), link(12, "Facebook")],
  shipping: {
    freeShippingThreshold: null,
    lowStockThreshold: 5,
    maxOrderTotal: 20000,
    maxOpenOrders: 3,
    returnSummaryAr: null,
    returnSummaryEn: null,
    governorates: [],
    version: 1,
    savedAt: null,
    savedBy: null,
  },
  announcement: {
    textAr: null,
    textEn: null,
    link: null,
    isActive: false,
    startsAt: null,
    endsAt: null,
    version: 1,
    savedAt: null,
    savedBy: null,
  },
  seo: {
    titleAr: null,
    titleEn: null,
    descriptionAr: null,
    descriptionEn: null,
    defaultImageUrl: null,
    version: 1,
    savedAt: null,
    savedBy: null,
  },
};

function phone(
  id: number,
  labelAr: string,
  number: string,
  isWhatsApp: boolean,
  isPrimaryWhatsApp = false,
) {
  const labelEn = `Phone ${id}`;
  return { id, labelAr, labelEn, number, isWhatsApp, isPrimaryWhatsApp, displayOrder: id };
}

function link(id: number, platform: "Instagram" | "Facebook" | "TikTok") {
  const url = `https://${platform.toLowerCase()}.com/dk`;
  return { id, platform, url, isActive: true, displayOrder: id };
}

let stored: AdminSettings;
let saves: Record<string, unknown>[];
let refuseNext: { body: object; status: number } | null;

beforeEach(() => {
  stored = structuredClone(settings);
  saves = [];
  refuseNext = null;
});

async function open({ readOnly = false } = {}) {
  const tab = readOnly ? (
    <ReadOnlyForTests>
      <ContactTab />
    </ReadOnlyForTests>
  ) : (
    <ContactTab />
  );
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <ToastProvider>
        <ApiProvider
          baseUrl="https://api.test"
          fetch={async (request) => {
            if (request.method !== "PUT") return Response.json(stored);
            saves.push((await request.json()) as Record<string, unknown>);
            if (refuseNext) {
              const { body, status } = refuseNext;
              refuseNext = null;
              return Response.json(body, { status });
            }
            stored = { ...stored, contact: { ...stored.contact, version: 4 } };
            return Response.json(stored);
          }}
        >
          {tab}
        </ApiProvider>
      </ToastProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByLabelText(t.contact.brandEmail);
}

const save = () => userEvent.click(screen.getByRole("button", { name: t.bar.save }));
const row = (name: string) => within(screen.getByRole("group", { name }));
const email = () => screen.getByLabelText(t.contact.brandEmail);

it("shows what is saved and who saved it, with nothing to save", async () => {
  await open();

  expect(email()).toHaveValue("hello@example.com");
  expect(row("خدمة العملاء").getByLabelText(t.contact.number)).toHaveValue("+20 10 1234 5678");
  expect(screen.getByText(/بواسطة ندى السيد/)).toBeVisible();
  expect(screen.getByRole("button", { name: t.bar.save })).toBeDisabled();
  expect(screen.queryByText(t.contact.noPrimary)).not.toBeInTheDocument();
});

it("shows everything to an admin who may only look, with no way to change it", async () => {
  await open({ readOnly: true });

  expect(email()).toHaveValue("hello@example.com");
  expect(email()).toHaveAttribute("readonly");
  const customerService = row("خدمة العملاء");
  expect(customerService.getByLabelText(t.contact.number)).toHaveAttribute("readonly");
  expect(customerService.getByRole("checkbox")).toBeDisabled();
  expect(customerService.getByRole("radio")).toBeDisabled();
  for (const toggle of screen.getAllByRole("switch")) expect(toggle).toBeDisabled();
  for (const name of [t.bar.save, t.bar.discard, t.contact.addPhone, t.contact.addLink]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  expect(screen.queryByRole("button", { name: /حذف|تغيير مكان/ })).not.toBeInTheDocument();
  expect(saves).toEqual([]);
});

it("saves the whole tab at once, under its version", async () => {
  await open();
  await userEvent.click(row("الطلبات").getByRole("radio"));
  await userEvent.click(row("إنستجرام").getByRole("switch"));
  await userEvent.click(row("فيسبوك").getByRole("button", { name: "حذف فيسبوك" }));
  await userEvent.click(screen.getByRole("button", { name: t.contact.addPhone }));
  const added = row(t.contact.newPhone);
  await userEvent.type(added.getByLabelText(t.contact.labelEn), "Night");
  await userEvent.type(added.getByLabelText(t.contact.number), "٠١٢ ٣٤٥٦ ٧٨٩٠");
  await userEvent.type(screen.getAllByLabelText(t.contact.labelAr).at(-1) as HTMLElement, "ليلاً");
  await save();

  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({
    version: 3,
    brandEmail: "hello@example.com",
    addressAr: null,
    phones: [
      { id: 1, number: "+201012345678", isPrimaryWhatsApp: false },
      { id: 2, number: "+201123456789", isPrimaryWhatsApp: true },
      { id: 3, number: "+20233456789" },
      { id: null, labelAr: "ليلاً", labelEn: "Night", number: "+201234567890" },
    ],
    socialLinks: [{ id: 11, platform: "Instagram", isActive: false }],
  });
  expect(await screen.findByText(t.saved)).toBeVisible();
});

it("also saves a link that is typed but not added yet", async () => {
  await open();
  await userEvent.selectOptions(screen.getByLabelText(t.contact.platform), "TikTok");
  await userEvent.type(screen.getByLabelText(t.contact.url), "https://tiktok.com/@dk");
  await save();

  expect((saves[0]?.socialLinks as object[]).at(-1)).toEqual({
    id: null,
    platform: "TikTok",
    url: "https://tiktok.com/@dk",
    isActive: true,
  });
});

it("adds a link with Enter and empties the field, without saving", async () => {
  await open();
  await userEvent.selectOptions(screen.getByLabelText(t.contact.platform), "TikTok");
  await userEvent.type(screen.getByLabelText(t.contact.url), "http://tiktok.com{Enter}");
  expect(screen.getByText(t.contact.urlInvalid)).toBeVisible();

  await userEvent.clear(screen.getByLabelText(t.contact.url));
  await userEvent.type(screen.getByLabelText(t.contact.url), "https://tiktok.com/@dk{Enter}");

  expect(row("تيك توك").getByLabelText("رابط تيك توك")).toHaveValue("https://tiktok.com/@dk");
  expect(screen.getByLabelText(t.contact.url)).toHaveValue("");
  expect(saves).toEqual([]);
});

it("warns at once when no number is the primary one", async () => {
  await open();
  await userEvent.click(row("خدمة العملاء").getByRole("checkbox"));

  expect(screen.getByText(t.contact.noPrimary)).toBeVisible();
  expect(row("خدمة العملاء").queryByRole("radio")).not.toBeInTheDocument();
  expect(row("الطلبات").getByRole("radio")).not.toBeChecked();
});

it("counts the mistakes, marks each field and saves nothing", async () => {
  await open();
  await userEvent.clear(row("الطلبات").getByLabelText(t.contact.number));
  await userEvent.type(row("الطلبات").getByLabelText(t.contact.number), "123");
  await userEvent.clear(screen.getByLabelText("رابط فيسبوك"));
  await userEvent.type(screen.getByLabelText("رابط فيسبوك"), "facebook.com/dk");
  await save();

  expect(saves).toEqual([]);
  expect(await screen.findByRole("alert")).toHaveTextContent(/يوجد حقلان بهما أخطاء/);
  expect(row("الطلبات").getByLabelText(t.contact.number)).toBeInvalid();
  expect(screen.getByLabelText("رابط فيسبوك")).toBeInvalid();
  expect(screen.getByText(t.bar.errors)).toBeVisible();
});

it("asks for the other language", async () => {
  await open();
  await userEvent.type(screen.getByLabelText(t.contact.addressAr), "الدقي");
  await save();

  expect(saves).toEqual([]);
  expect(screen.getByLabelText(t.contact.addressEn)).toBeInvalid();
});

describe("when someone else saved first", () => {
  async function conflict() {
    await open();
    await userEvent.clear(email());
    await userEvent.type(email(), "mine@example.com");
    stored = {
      ...structuredClone(settings),
      contact: {
        ...settings.contact,
        addressAr: "الجيزة",
        addressEn: "Giza",
        version: 9,
        savedBy: "مريم عادل",
      },
    };
    refuseNext = {
      status: 409,
      body: { title: "", status: 409, code: "CONCURRENCY_CONFLICT", traceId: "1" },
    };
    await save();
    await screen.findByText(t.conflict.title);
  }

  it("compares the two, with one primary button", async () => {
    await conflict();

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((each) => within(each).getByRole("rowheader").textContent)).toEqual([
      t.contact.brandEmail,
      t.contact.addressAr,
      t.contact.addressEn,
    ]);
    expect(rows[0]).toHaveTextContent(/mine@example\.com.*hello@example\.com/);
    expect(screen.getByRole("button", { name: t.bar.save })).toBeDisabled();
    expect(email()).toHaveValue("mine@example.com");
  });

  it("puts her changes on top and saves them next", async () => {
    await conflict();
    await userEvent.click(screen.getByRole("button", { name: t.conflict.applyMine }));

    expect(screen.getByLabelText(t.contact.addressAr)).toHaveValue("الجيزة");
    await save();
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]).toMatchObject({
      version: 9,
      brandEmail: "mine@example.com",
      addressAr: "الجيزة",
    });
    await act(async () => {});
  });
});

describe("merge", () => {
  const base = toValues(settings);
  const primary = (id: number) => ({
    ...base,
    phones: base.phones.map((each) => ({ ...each, isPrimaryWhatsApp: each.id === id })),
  });
  const marked = (values: typeof base) =>
    values.phones.filter((each) => each.isPrimaryWhatsApp).map(({ id }) => id);

  it("never leaves two primary numbers", () => {
    const latest = {
      ...base,
      phones: [...base.phones, { ...base.phones[0], id: 4 } as (typeof base.phones)[number]],
    };
    latest.phones = latest.phones.map((each) => ({ ...each, isPrimaryWhatsApp: each.id === 4 }));

    expect(marked(merge(base, primary(2), latest)), "she chose").toEqual([2]);
    expect(marked(merge(base, base, latest)), "she did not").toEqual([4]);
  });
});

it.each([
  ["010 1234 5678", "+201012345678"],
  ["٠١٠١٢٣٤٥٦٧٨", "+201012345678"],
  ["0020 2 3345-6789", "+20233456789"],
  ["+44 (20) 7183 8750", "+442071838750"],
])("reads the number %s", (typed, number) => {
  expect(cleanPhone(typed)).toBe(number);
  expect(isPhone(typed)).toBe(true);
});

it.each([
  ["https://instagram.com/dk", true],
  ["https://maps.app.goo.gl/dk?x=1", true],
  ["http://instagram.com/dk", false],
  ["instagram.com/dk", false],
  ["https://instagram.com@example.com", false],
  ["https://tiktok.com/@dk", true],
  ["javascript:alert(1)", false],
])("judges the address %s: %s", (typed, good) => {
  expect(isWebAddress(typed)).toBe(good);
});
