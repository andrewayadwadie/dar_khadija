import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { ToastProvider } from "@/components/ToastProvider";
import type { AdminSettings } from "./announcement";
import { AnnouncementTab } from "./AnnouncementTab";

const t = messages.dashboard.store;
const saved = {
  textAr: "شحن مجاني للطلبات فوق ١٥٠٠ ج.م",
  textEn: "Free shipping on orders over EGP 1,500",
  link: null,
  isActive: false,
  startsAt: null,
  endsAt: null,
  version: 2,
  savedAt: null,
  savedBy: null,
};

let stored: AdminSettings;
let saves: unknown[];
let answer: Response | null;

beforeEach(async () => {
  stored = { announcement: { ...saved } } as AdminSettings;
  saves = [];
  answer = null;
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
              if (answer) return answer;
              stored = { ...stored, announcement: { ...stored.announcement, ...body, version: 3 } };
              return Response.json(stored);
            }}
          >
            <AnnouncementTab />
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByLabelText(t.announcement.textAr);
});

const field = (name: string) => screen.getByLabelText(name);
const save = () => userEvent.click(screen.getByRole("button", { name: t.bar.save }));

it("previews the bar in the dashboard's language, and says when it is off", async () => {
  expect(screen.getAllByText(saved.textAr)).toHaveLength(2); // desktop and phone
  expect(screen.getByText(t.announcement.off)).toBeVisible();

  await userEvent.click(screen.getByRole("switch", { name: t.announcement.active }));
  await userEvent.type(field(t.announcement.textAr), " هذا الأسبوع");

  expect(screen.queryByText(t.announcement.off)).toBeNull();
  expect(screen.getAllByText(`${saved.textAr} هذا الأسبوع`)).toHaveLength(2);
  expect(screen.getByText("موبايل ٣٩٠ بكسل: النص الطويل مختصر.")).toBeVisible();
});

it("counts the characters of each text", async () => {
  expect(field(t.announcement.textEn)).toHaveAccessibleDescription("٣٨ من ٢٠٠ حرف");
  expect(field(t.announcement.textAr)).toHaveAccessibleDescription(
    `٣٠ من ٢٠٠ حرف. ${t.announcement.mobileNote}`,
  );
});

it("saves the tab under its version, with Cairo times as UTC and empty fields as nothing", async () => {
  await userEvent.click(screen.getByRole("switch", { name: t.announcement.active }));
  await userEvent.type(field(t.announcement.link), "https://darkhadija.com/ar/new");
  await userEvent.type(field(t.announcement.startsAt), "2026-12-18T00:00");
  await save();

  expect(await screen.findByText(t.saved)).toBeVisible();
  expect(saves).toEqual([
    {
      textAr: saved.textAr,
      textEn: saved.textEn,
      link: "https://darkhadija.com/ar/new",
      isActive: true,
      startsAt: "2026-12-17T22:00:00.000Z",
      endsAt: null,
      version: 2,
    },
  ]);
});

it("asks for both texts before the bar is shown, and an end after the start", async () => {
  await userEvent.click(screen.getByRole("switch", { name: t.announcement.active }));
  await userEvent.clear(field(t.announcement.textEn));
  await userEvent.type(field(t.announcement.startsAt), "2026-12-20T10:00");
  await userEvent.type(field(t.announcement.endsAt), "2026-12-19T10:00");
  await save();

  expect(field(t.announcement.textEn)).toHaveAccessibleDescription(t.announcement.textRequired);
  expect(field(t.announcement.endsAt)).toHaveAccessibleDescription(t.announcement.endBeforeStart);
  expect(saves).toEqual([]);
});

it("refuses a link that leads elsewhere than a path or an https address", async () => {
  await userEvent.type(field(t.announcement.link), "//evil.example.com");
  await save();

  expect(field(t.announcement.link)).toHaveAccessibleDescription(t.announcement.linkInvalid);
  expect(saves).toEqual([]);
});

it("marks the field the API refuses", async () => {
  answer = Response.json(
    { code: "VALIDATION_FAILED", status: 400, errors: { link: ["The address is not valid."] } },
    { status: 400 },
  );
  await userEvent.type(field(t.announcement.textAr), " ");
  await save();

  await waitFor(() => expect(field(t.announcement.link)).toHaveAccessibleDescription(t.invalid));
});
