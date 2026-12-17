import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/ar.json";
import { emptyText, type RichText } from "./editor/rich-text";
import { standInForLayout } from "./editor/testing";
import { RichTextEditor } from "./RichTextEditor";

const { editor: t, image } = messages.dashboard;
const uploaded = "https://cdn.example.com/uploads/a.webp";

let latest: RichText;
let replace: (value: RichText) => void;

/** Vitest cannot read the bytes of jsdom's files, so only the name of the file is sent. */
class NamesOnly extends FormData {
  override append(name: string, value: string | Blob) {
    super.append(name, value instanceof File ? value.name : String(value));
  }
}

beforeEach(() => {
  vi.stubGlobal("FormData", NamesOnly);
  standInForLayout();
});

afterEach(() => vi.unstubAllGlobals());

function Example({ start, lang }: { start: RichText; lang: "ar" | "en" }) {
  const [value, setValue] = useState(start);
  useEffect(() => {
    latest = value;
    replace = setValue;
  }, [value]);
  return <RichTextEditor label="المحتوى" lang={lang} value={value} onChange={setValue} />;
}

async function open(html = "", lang: "ar" | "en" = "ar") {
  const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ApiProvider
          baseUrl="https://api.test"
          fetch={async () => Response.json({ url: uploaded, width: 800, height: 600 })}
        >
          <form onSubmit={onSubmit}>
            <Example start={{ html, json: "" }} lang={lang} />
          </form>
        </ApiProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByRole("textbox", { name: "المحتوى" });
  return { onSubmit };
}

const text = () => screen.getByRole("textbox", { name: "المحتوى" });
const button = (name: string) => screen.getByRole("button", { name });

/** Selects everything in the text, as she would with Ctrl+A. */
async function selectAll() {
  await act(async () => text().focus());
  await act(async () => {
    fireEvent.keyDown(text(), { key: "a", ctrlKey: true, keyCode: 65 });
  });
}

/** Opens the toolbar with Tab, goes to the button with the arrows and presses it. */
async function pressByKeyboard(name: string) {
  const first = within(screen.getByRole("toolbar")).getAllByRole("button")[0] as HTMLElement;
  await act(async () => first.focus());
  for (let step = 0; step < 12 && document.activeElement !== button(name); step++) {
    await userEvent.keyboard("{ArrowLeft}");
  }
  expect(button(name)).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  // The editor takes the focus back one frame later.
  await act(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));
}

function paste(html: string) {
  const event = createEvent.paste(text(), {
    clipboardData: {
      getData: (type: string) => (type === "text/html" ? html : ""),
      files: [],
      items: [],
      types: ["text/html"],
    },
  });
  return act(async () => {
    fireEvent(text(), event);
  });
}

/** Their names begin with what is written on them. */
const heading2 = `${t.heading2Short} ${t.heading2}`;
const heading3 = `${t.heading3Short} ${t.heading3}`;

describe("the toolbar, by keyboard", () => {
  it.each([
    [heading2, "<h2>قصتنا</h2>"],
    [heading3, "<h3>قصتنا</h3>"],
    [t.bold, "<p><strong>قصتنا</strong></p>"],
    [t.italic, "<p><em>قصتنا</em></p>"],
    [t.bullets, "<ul><li><p>قصتنا</p></li></ul>"],
    [t.numbers, "<ol><li><p>قصتنا</p></li></ol>"],
  ])("%s turns on and off", async (name, html) => {
    await open("<p>قصتنا</p>");
    await selectAll();
    expect(button(name)).toHaveAttribute("aria-pressed", "false");

    await pressByKeyboard(name);
    expect(latest.html).toBe(html);
    expect(button(name)).toHaveAttribute("aria-pressed", "true");
    expect(text(), "she can go on writing").toHaveFocus();

    await pressByKeyboard(name);
    expect(latest.html).toBe("<p>قصتنا</p>");
  });

  it("undoes the last change", async () => {
    await open("<p>قصتنا</p>");
    expect(button(t.undo)).toHaveAttribute("aria-disabled", "true");
    await selectAll();
    await pressByKeyboard(heading2);
    await pressByKeyboard(t.undo);

    expect(latest.html).toBe("<p>قصتنا</p>");
  });

  it("is one stop for Tab, and never sends the form around it", async () => {
    const { onSubmit } = await open("<p>قصتنا</p>");
    const buttons = within(screen.getByRole("toolbar", { name: t.toolbar })).getAllByRole("button");

    expect(buttons.filter((each) => each.tabIndex === 0)).toHaveLength(1);
    await userEvent.click(button(t.bold));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("links", () => {
  it("links the selected words, and refuses addresses that are not safe", async () => {
    const { onSubmit } = await open("<p>قصتنا</p>");
    await selectAll();
    await pressByKeyboard(t.link);
    expect(screen.queryByLabelText(t.linkText)).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(t.linkUrl), "javascript:alert(1){Enter}");
    expect(screen.getByLabelText(t.linkUrl)).toBeInvalid();
    expect(latest.html).toBe("<p>قصتنا</p>");

    await userEvent.clear(screen.getByLabelText(t.linkUrl));
    await userEvent.type(screen.getByLabelText(t.linkUrl), "/ar/about{Enter}");
    expect(latest.html).toBe('<p><a href="/ar/about">قصتنا</a></p>');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for the words when none are selected", async () => {
    await open("");
    await pressByKeyboard(t.link);
    await userEvent.type(screen.getByLabelText(t.linkUrl), "https://example.com");
    await userEvent.click(button(t.linkSave));
    expect(screen.getByLabelText(t.linkText)).toBeInvalid();

    await userEvent.type(screen.getByLabelText(t.linkText), "موقعنا");
    await userEvent.click(button(t.linkSave));
    expect(latest.html).toBe('<p><a href="https://example.com">موقعنا</a></p>');
  });

  it("removes a link and keeps its words", async () => {
    await open('<p><a href="https://example.com">موقعنا</a></p>');
    await selectAll();
    await pressByKeyboard(t.link);
    expect(screen.getByLabelText(t.linkUrl)).toHaveValue("https://example.com");
    await userEvent.click(button(t.linkRemove));

    expect(latest.html).toBe("<p>موقعنا</p>");
  });
});

describe("pictures", () => {
  it("needs a picture and its description", async () => {
    await open("<p>قصتنا</p>");
    await pressByKeyboard(t.picture);
    await userEvent.click(button(t.pictureSave));
    expect(screen.getByText(t.pictureNeeded)).toBeVisible();
    expect(screen.getByLabelText(t.alt)).toBeInvalid();

    await userEvent.upload(
      screen.getByLabelText(`${image.choose}: ${t.pictureFile}`),
      new File(["photo"], "photo.jpg", { type: "image/jpeg" }),
    );
    await screen.findByLabelText(`${image.replace}: ${t.pictureFile}`);
    await userEvent.click(button(t.pictureSave));
    expect(latest.html, "still no description").not.toContain("<img");
    expect(screen.getByLabelText(t.alt)).toHaveAccessibleDescription(t.altNeeded);

    await userEvent.type(screen.getByLabelText(t.alt), "فستان أخضر");
    await userEvent.click(button(t.pictureSave));
    // The size keeps its place on the page before it has loaded.
    expect(latest.html).toContain(
      `<img src="${uploaded}" alt="فستان أخضر" width="800" height="600">`,
    );
  });
});

describe("the writing direction", () => {
  it.each([
    ["ar", "rtl"],
    ["en", "ltr"],
  ] as const)("follows the content's language: %s", async (lang, dir) => {
    await open("<p>Our story</p>", lang);

    expect(text()).toHaveAttribute("dir", dir);
    expect(text()).toHaveAttribute("lang", lang);
  });
});

it("keeps only the allowed formatting of what is pasted", async () => {
  await open("");
  await act(async () => text().focus());
  await paste(`<html><head><style>p { color: red }</style></head><body>
    <h1 class="MsoTitle" style="color:red">عنوان</h1><h5>فرعي</h5>
    <p class="MsoNormal"><b>مهم</b> <span style="font-size:20pt" onclick="alert(1)">نص</span><o:p></o:p></p>
    <script>alert(1)</script><img src="https://elsewhere.example/a.png">
    <p><a href="javascript:alert(1)">رابط</a></p></body></html>`);

  expect(latest.html).toBe("<h2>عنوان</h2><h3>فرعي</h3><p><strong>مهم</strong> نص</p><p>رابط</p>");
});

it("is empty again when everything is deleted", async () => {
  await open("<p>قصتنا</p>");
  await selectAll();
  await act(async () => {
    fireEvent.keyDown(text(), { key: "Backspace", keyCode: 8 });
  });

  expect(latest).toEqual(emptyText);
});

it("shows a newer copy from outside, without calling it a change", async () => {
  await open("<p>قديم</p>");
  const newer = { html: "<p>جديد</p>", json: "" };
  await act(async () => replace(newer));

  await waitFor(() => expect(text()).toHaveTextContent("جديد"));
  expect(latest).toBe(newer);
});
