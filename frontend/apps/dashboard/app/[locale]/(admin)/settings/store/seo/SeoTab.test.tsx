import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { ToastProvider } from "@/components/ToastProvider";
import type { AdminSettings } from "./seo";
import { SeoTab } from "./SeoTab";

const t = messages.dashboard.store;
const saved = {
  titleAr: "دار خديجة",
  titleEn: "Dar Khadija",
  descriptionAr: null,
  descriptionEn: null,
  defaultImageUrl: "https://cdn.example.com/a.webp",
  version: 3,
  savedAt: null,
  savedBy: null,
};

let stored: AdminSettings;
let saves: unknown[];
let refuse: boolean;

beforeEach(async () => {
  stored = { seo: { ...saved } } as AdminSettings;
  saves = [];
  refuse = false;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider
            baseUrl="https://api.test"
            fetch={async (request) => {
              if (request.method !== "PUT") return Response.json(stored);
              const body = (await request.json()) as object;
              saves.push(body);
              if (refuse)
                return Response.json(
                  { code: "CONCURRENCY_CONFLICT", status: 409 },
                  { status: 409 },
                );
              stored = { ...stored, seo: { ...stored.seo, ...body, version: 4 } };
              return Response.json(stored);
            }}
          >
            <SeoTab />
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByLabelText(t.seo.titleAr);
});

const field = (name: string) => screen.getByLabelText(name);
const save = () => userEvent.click(screen.getByRole("button", { name: t.bar.save }));

it("counts the characters and previews the result while she types", async () => {
  expect(field(t.seo.titleAr)).toHaveAccessibleDescription("٩ من ٧٠ حرف");
  await userEvent.type(field(t.seo.titleAr), " للأزياء");

  expect(field(t.seo.titleAr)).toHaveAccessibleDescription("١٧ من ٧٠ حرف");
  expect(screen.getByText("دار خديجة للأزياء")).toBeVisible();
  expect(screen.getByText(t.seo.previewDescription)).toBeVisible();
});

it("saves the tab under its version, with empty fields as nothing", async () => {
  await userEvent.type(field(t.seo.descriptionAr), "أزياء مختارة");
  await userEvent.type(field(t.seo.descriptionEn), "Chosen fashion");
  await userEvent.clear(field(t.seo.titleAr));
  await userEvent.clear(field(t.seo.titleEn));
  await save();

  expect(await screen.findByText(t.saved)).toBeVisible();
  expect(saves).toEqual([
    {
      titleAr: null,
      titleEn: null,
      descriptionAr: "أزياء مختارة",
      descriptionEn: "Chosen fashion",
      defaultImageUrl: saved.defaultImageUrl,
      version: 3,
    },
  ]);
});

it("asks for the other language, and for shorter texts", async () => {
  await userEvent.clear(field(t.seo.titleEn));
  await userEvent.click(field(t.seo.descriptionAr));
  await userEvent.paste("أ".repeat(201));
  await userEvent.type(field(t.seo.descriptionEn), "x");
  await save();

  expect(field(t.seo.titleEn)).toHaveAccessibleDescription(t.seo.bothLanguages);
  expect(field(t.seo.descriptionAr)).toHaveAccessibleDescription(/٢٠٠/);
  expect(saves).toEqual([]);
});

it("shows what differs when someone else has saved the tab", async () => {
  await userEvent.type(field(t.seo.titleAr), " للأزياء");
  stored = { ...stored, seo: { ...stored.seo, titleEn: "Dar Khadija Fashion", version: 5 } };
  refuse = true;
  await save();

  const rows = within(await screen.findByRole("table")).getAllByRole("rowheader");
  expect(rows.map((row) => row.textContent)).toEqual([t.seo.titleAr, t.seo.titleEn]);

  refuse = false;
  await userEvent.click(screen.getByRole("button", { name: t.conflict.applyMine }));
  await save();
  await waitFor(() => expect(saves).toHaveLength(2));
  expect(saves[1]).toMatchObject({
    titleAr: "دار خديجة للأزياء",
    titleEn: "Dar Khadija Fashion",
    version: 5,
  });
});
