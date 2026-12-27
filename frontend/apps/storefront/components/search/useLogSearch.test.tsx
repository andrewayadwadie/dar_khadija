import type { Locale } from "@dar-khadija/i18n";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { logSearch, useLogSearch } from "./useLogSearch";

const countEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/visits", () => ({ countEvent }));

const sent: { q: string; lang: string | null; keepalive: boolean }[] = [];
let answer: () => Response;

beforeEach(() => {
  vi.useFakeTimers();
  window.sessionStorage.clear();
  countEvent.mockReset();
  sent.length = 0;
  answer = () => new Response(null, { status: 204 });
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    expect(`${request.method} ${url.pathname}`).toBe("POST /api/v1/search/log");
    const { q } = (await request.json()) as { q: string };
    sent.push({ q, lang: url.searchParams.get("lang"), keepalive: request.keepalive });
    return answer();
  });
});

afterEach(() => vi.useRealTimers());

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

interface Page {
  text: string;
  locale: Locale;
  options?: Parameters<typeof useLogSearch>[2];
}

function open(text: string, options?: Parameters<typeof useLogSearch>[2]) {
  return renderHook((props: Page) => useLogSearch(props.text, props.locale, props.options), {
    initialProps: { text, locale: "ar", options } as Page,
  });
}

it("sends the text and the language, in a call that outlives the page", async () => {
  open("  فستان   سهرة ");
  await pass(0);
  expect(sent).toEqual([{ q: "فستان سهرة", lang: "ar", keepalive: true }]);
  // The counter of visits hears that she searched, and not for what (016).
  expect(countEvent.mock.calls).toEqual([["search"]]);
});

it("sends a text once per visit, also after a reload and in other letter cases", async () => {
  // Filters, sorting and more pages draw the results page again with the same text.
  const page = open("Dress");
  await pass(0);
  page.rerender({ text: "Dress", locale: "ar" });
  await pass(0);
  page.unmount();
  open("dress");
  logSearch("DRESS", "en");
  await pass(0);
  expect(sent).toHaveLength(1);

  logSearch("abaya", "en");
  await pass(0);
  expect(sent.map(({ q }) => q)).toEqual(["Dress", "abaya"]);
});

it("sends nothing for less than two letters", async () => {
  open("");
  logSearch(" ف ", "ar");
  await pass(0);
  expect(sent).toEqual([]);
});

it("waits, and starts again when the text changes", async () => {
  const waiting = { active: true, after: 2000 };
  const field = open("كرس", waiting);
  await pass(1900);
  field.rerender({ text: "كرسي", locale: "ar", options: waiting });
  await pass(1900);
  expect(sent).toEqual([]);
  await pass(100);
  expect(sent.map(({ q }) => q)).toEqual(["كرسي"]);
});

it("sends nothing once it is no longer active, or gone", async () => {
  const field = open("كرسي", { active: true, after: 2000 });
  await pass(1900);
  field.rerender({ text: "كرسي", locale: "ar", options: { active: false, after: 2000 } });
  await pass(5000);
  open("طاولة", { after: 2000 }).unmount();
  await pass(5000);
  expect(sent).toEqual([]);
});

it("is silent when the call fails", async () => {
  answer = () => Response.json({ code: "RATE_LIMITED", status: 429, title: "" }, { status: 429 });
  logSearch("فستان", "ar");
  await pass(0);
  answer = () => {
    throw new TypeError("Failed to fetch");
  };
  logSearch("عباية", "ar");
  await pass(0);
  // An unhandled rejection would fail the run.
  expect(sent).toHaveLength(2);
});

it("does not trust what the browser kept, and works when it keeps nothing", async () => {
  window.sessionStorage.setItem("dk-logged-searches", '{"not":"a list"}');
  logSearch("فستان", "ar");
  await pass(0);
  expect(sent).toHaveLength(1);

  const refuse = () => {
    throw new DOMException("denied", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
  logSearch("بدلة", "ar");
  logSearch("بدلة", "ar");
  await pass(0);
  expect(sent.map(({ q }) => q)).toEqual(["فستان", "بدلة"]);
  vi.restoreAllMocks();
});
