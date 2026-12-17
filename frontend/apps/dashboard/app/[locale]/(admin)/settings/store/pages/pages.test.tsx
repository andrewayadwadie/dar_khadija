import { ApiProvider, type components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "../read-only";
import { PageEditor } from "./[key]/PageEditor";
import { excerpts, missingIn, type PageDetails, plainText, toValues } from "./pages";
import { PagesList } from "./PagesList";

const t = messages.dashboard.store;
const path = vi.hoisted(() => ({ name: "/ar/settings/store/pages" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.name }));

const complete: PageDetails = {
  key: "about",
  draft: {
    titleAr: "قصتنا",
    titleEn: "Our story",
    bodyHtmlAr: "<p>بدأت الحكاية</p>",
    bodyHtmlEn: "<p>It began</p>",
    bodyJsonAr: null,
    bodyJsonEn: null,
    heroImageUrl: null,
    seoTitleAr: null,
    seoTitleEn: null,
    seoDescriptionAr: null,
    seoDescriptionEn: null,
  },
  savedAt: "2026-12-01T09:20:00Z",
  savedBy: "ندى السيد",
  publishedAt: "2026-12-01T09:20:00Z",
  publishedBy: "ندى السيد",
  hasUnpublishedChanges: false,
  version: "00000000000000A1",
};

let stored: PageDetails;
let calls: { what: string; body: Record<string, unknown> }[];
let refuse: Record<string, { status: number; body: object }>;

async function api(request: Request) {
  const { pathname } = new URL(request.url);
  if (request.method === "GET") {
    if (pathname.endsWith("/pages")) return Response.json(list);
    return Response.json(stored);
  }
  const what = pathname.split("/").at(-1) as string;
  const body = (await request.json()) as Record<string, unknown>;
  calls.push({ what, body });
  const refusal = refuse[what];
  if (refusal) return Response.json(refusal.body, { status: refusal.status });

  const version = `00000000000000A${Number(stored.version.at(-1)) + 1}`;
  if (what === "draft") {
    const draft = { ...stored.draft, ...body, version: undefined };
    stored = { ...stored, draft, hasUnpublishedChanges: true };
  } else {
    stored = { ...stored, hasUnpublishedChanges: false, publishedAt: "2026-12-02T09:20:00Z" };
  }
  stored = { ...stored, version };
  return Response.json(stored);
}

const list: components["schemas"]["PageSummary"][] = [
  { key: "about", publishedAt: "2026-12-01T09:20:00Z", hasUnpublishedChanges: true },
  { key: "returns", publishedAt: "2026-12-01T09:20:00Z", hasUnpublishedChanges: false },
  { key: "delivery", publishedAt: null, hasUnpublishedChanges: true },
  { key: "privacy", publishedAt: null, hasUnpublishedChanges: false },
  { key: "terms", publishedAt: null, hasUnpublishedChanges: false },
];

function show(children: React.ReactNode) {
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={api}>
            {children}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  standInForLayout();
  path.name = "/ar/settings/store/pages";
  stored = structuredClone(complete);
  calls = [];
  refuse = {};
});

describe("the list", () => {
  it("says which pages are not published or have a draft", async () => {
    path.name = "/ar/settings/store/pages/returns";
    show(<PagesList />);

    const rows = within(await screen.findByRole("navigation")).getAllByRole("link");
    expect(rows.map((row) => row.textContent)).toEqual([
      `${t.pages.names.about}${t.pages.published}${t.pages.draft}`,
      `${t.pages.names.returns}${t.pages.published}`,
      `${t.pages.names.delivery}${t.pages.draft}`,
      `${t.pages.names.privacy}${t.pages.unpublished}`,
      `${t.pages.names.terms}${t.pages.unpublished}`,
    ]);
    expect(rows[1]).toHaveAttribute("aria-current", "page");
    expect(rows[1]).toHaveAttribute("href", "/ar/settings/store/pages/returns");
  });
});

describe("the editor", () => {
  const button = (name: string) => screen.getByRole("button", { name });
  const title = () => screen.getByLabelText(t.pages.title);
  const body = () => screen.findByRole("textbox", { name: t.pages.body });
  const choose = (name: RegExp) => userEvent.click(screen.getByRole("radio", { name }));

  async function open(page: "about" | "returns" = "about") {
    show(<PageEditor page={page} />);
    await body();
  }

  async function retype(field: HTMLElement, text: string) {
    await userEvent.clear(field);
    if (text) await userEvent.type(field, text);
  }

  it("has nothing to save or publish while the published version is the latest", async () => {
    await open();

    expect(title()).toHaveValue("قصتنا");
    expect(await body()).toHaveTextContent("بدأت الحكاية");
    expect(button(t.pages.saveDraft)).toBeDisabled();
    expect(button(t.pages.publish)).toBeDisabled();
    expect(screen.getByText(t.pages.statePublished)).toBeVisible();
    expect(screen.getByRole("link", { name: new RegExp(t.pages.viewInStore) })).toHaveAttribute(
      "href",
      "http://localhost:3000/ar/about",
    );
  });

  it("shows the draft to an admin who may only look, with nothing to change", async () => {
    stored = {
      ...stored,
      draft: { ...stored.draft, titleAr: "قصتنا الجديدة", heroImageUrl: "https://cdn.test/a.webp" },
      hasUnpublishedChanges: true,
    };
    show(
      <ReadOnlyForTests>
        <PageEditor page="about" />
      </ReadOnlyForTests>,
    );

    const text = await body();
    expect(title()).toHaveValue("قصتنا الجديدة");
    expect(title()).toHaveAttribute("readonly");
    expect(text).toHaveAttribute("contenteditable", "false");
    expect(text).toHaveAttribute("aria-readonly", "true");
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    expect(screen.getByText(t.pages.stateDraft)).toBeVisible();
    // No way to save, publish, upload or remove.
    expect(screen.queryByRole("button", { name: t.pages.saveDraft })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t.pages.publish })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(messages.dashboard.image.replace))).toBeNull();
    expect(screen.queryByRole("button", { name: messages.dashboard.image.remove })).toBeNull();
    // The other language can still be read.
    await choose(/English/);
    expect(title()).toHaveValue("Our story");
  });

  it("keeps what is typed in one language while the other is open", async () => {
    await open();
    await retype(title(), "حكايتنا");
    await choose(/English/);

    expect(title()).toHaveValue("Our story");
    expect(title()).toHaveAttribute("dir", "ltr");
    expect(await body()).toHaveTextContent("It began");
    expect(await body()).toHaveAttribute("dir", "ltr");
    await retype(title(), "The story");
    await choose(/العربية/);
    expect(title()).toHaveValue("حكايتنا");
  });

  it("saves both languages as a draft, which may be incomplete", async () => {
    await open();
    await retype(title(), "حكايتنا");
    await choose(/English/);
    await retype(title(), "");
    await userEvent.click(button(t.pages.saveDraft));

    await waitFor(() => expect(screen.getByText(t.pages.draftSaved)).toBeVisible());
    expect(calls).toEqual([
      {
        what: "draft",
        body: {
          ...complete.draft,
          titleAr: "حكايتنا",
          titleEn: null,
          version: "00000000000000A1",
        },
      },
    ]);
    expect(screen.getByText(t.pages.stateDraft)).toBeVisible();
    expect(
      screen.getByRole("radio", { name: new RegExp(`English.*${t.pages.missing}`) }),
    ).toBeChecked();
  });

  it("does not publish without English, and takes her to what is missing", async () => {
    stored.draft.titleEn = null;
    stored.draft.bodyHtmlEn = "<p> </p>";
    stored.hasUnpublishedChanges = true;
    await open();
    expect(screen.getByText("النسخة الإنجليزية ناقصة")).toBeVisible();
    await userEvent.click(button(t.pages.publish));

    expect(calls).toEqual([]);
    expect(screen.getByRole("radio", { name: /English/ })).toBeChecked();
    expect(title()).toHaveFocus();
    expect(title()).toHaveAccessibleDescription(t.pages.neededToPublish);
    expect(await body()).toHaveAccessibleDescription(t.pages.neededToPublish);
    expect(screen.getByRole("alert")).toHaveTextContent(t.pages.refusedTitle);

    await userEvent.type(title(), "Our story");
    expect(title()).not.toHaveAccessibleDescription(t.pages.neededToPublish);
  });

  it("puts her in the text when only that is missing", async () => {
    stored.draft.bodyHtmlEn = null;
    stored.hasUnpublishedChanges = true;
    await open();
    await userEvent.click(button(t.pages.publish));

    await waitFor(async () => expect(await body()).toHaveFocus());
    expect(await body()).toHaveAttribute("lang", "en");
  });

  it("saves what is typed before it publishes", async () => {
    await open();
    await retype(title(), "حكايتنا");
    await userEvent.click(button(t.pages.publish));

    await waitFor(() => expect(screen.getByText(t.pages.publishDone)).toBeVisible());
    expect(calls.map(({ what, body }) => [what, body.version])).toEqual([
      ["draft", "00000000000000A1"],
      ["publish", "00000000000000A2"],
    ]);
    expect(screen.queryByText(t.pages.draftSaved)).not.toBeInTheDocument();
    expect(title()).toHaveValue("حكايتنا");
    expect(button(t.pages.publish)).toBeDisabled();
  });

  it("says in the other language's choice that the mistake is there", async () => {
    await open();
    await choose(/English/);
    await userEvent.click(screen.getByLabelText(t.pages.seoTitle));
    await userEvent.paste("a".repeat(71));
    expect(screen.getByText("٧١ من ٧٠ حرف")).toBeVisible();
    await choose(/العربية/);
    await userEvent.click(button(t.pages.saveDraft));

    expect(calls).toEqual([]);
    expect(screen.getByRole("radio", { name: new RegExp(t.pages.mistakes) })).toBeChecked();
    expect(screen.getByLabelText(t.pages.seoTitle)).toHaveFocus();
  });

  it("shows what differs when someone else has saved the same page", async () => {
    await open();
    await retype(title(), "حكايتنا");
    stored = {
      ...stored,
      version: "00000000000000A5",
      savedBy: "سارة",
      draft: { ...stored.draft, bodyHtmlEn: "<p>It all began</p>" },
    };
    refuse.draft = { status: 409, body: { code: "CONCURRENCY_CONFLICT", status: 409 } };
    await userEvent.click(button(t.pages.saveDraft));

    const rows = within(await screen.findByRole("table")).getAllByRole("rowheader");
    expect(rows.map((row) => row.textContent)).toEqual([
      "عنوان الصفحة (العربية)",
      "المحتوى (English)",
    ]);
    expect(button(t.pages.publish)).toBeDisabled();

    refuse = {};
    await userEvent.click(button(t.conflict.applyMine));
    await userEvent.click(button(t.pages.saveDraft));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.body).toMatchObject({
      version: "00000000000000A5",
      titleAr: "حكايتنا",
      bodyHtmlEn: "<p>It all began</p>",
    });
  });

  it("translates a refusal, and keeps the draft that was saved on the way", async () => {
    refuse.publish = { status: 422, body: { code: "PAGE_INCOMPLETE", status: 422 } };
    await open();
    await retype(title(), "حكايتنا");
    await userEvent.click(button(t.pages.publish));

    expect(await screen.findByText(messages.dashboard.errors.PAGE_INCOMPLETE)).toBeVisible();
    expect(screen.getByText(t.pages.draftSaved)).toBeVisible();
    expect(button(t.pages.saveDraft)).toBeDisabled();
    expect(button(t.pages.publish)).toBeEnabled();
  });
});

describe("the text of a page", () => {
  it("needs a letter or a digit", () => {
    const withBody = (html: string) =>
      missingIn({ ...toValues(complete), bodyAr: { html, json: "" } });

    expect(withBody("<p>&nbsp;</p><p>…</p>")).toEqual(["bodyAr"]);
    expect(withBody('<p><img src="a" alt="قصة"></p>')).toEqual(["bodyAr"]);
    expect(withBody("<h2>١</h2>")).toEqual([]);
  });

  it("is compared without its tags, from where it begins to differ", () => {
    expect(plainText("<h2>a &amp; b</h2><p>c&nbsp;d</p>")).toBe("a & b c d");
    expect(excerpts("one", "two")).toEqual(["one", "two"]);

    const start = "word ".repeat(40);
    const [mine, latest] = excerpts(`${start}old`, `${start}new ${"more ".repeat(60)}`);
    expect(mine).toMatch(/^… word .*old$/);
    expect(latest).toMatch(/^… word .*new more .* …$/);
  });
});
