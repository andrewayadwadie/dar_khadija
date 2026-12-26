import { cairoDay } from "@dar-khadija/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { SearchReport } from "./SearchReport";
import { dates, problem, show, texts } from "./testing";

const t = { ...texts.report, ...dates };
const push = vi.hoisted(() => vi.fn());
let address = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/insights/search",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(address),
}));

const report = {
  total: 1240,
  top: [
    { query: "فستان سهرة", count: 320, averageResults: 12.5 },
    { query: "abaya", count: 90, averageResults: 0 },
  ],
  zeroResults: [{ query: "كارديجان طويل", count: 14 }],
};
const onPopular = vi.fn();
const onSynonym = vi.fn();
const page = <SearchReport onPopular={onPopular} onSynonym={onSynonym} />;

beforeEach(() => {
  address = "";
  push.mockReset();
  onPopular.mockReset();
  onSynonym.mockReset();
});

it("shows the last 30 days in Cairo: the total, the most searched and those without results", async () => {
  const { calls } = show(page, () => report);
  expect(await screen.findByText("١٬٢٤٠ عملية بحث في هذه الفترة")).toBeVisible();
  const today = cairoDay(new Date());
  const first = cairoDay(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));
  expect(calls).toEqual([
    { method: "GET", path: "/insights/search", query: { from: first, to: today }, body: undefined },
  ]);
  expect(screen.getByLabelText(t.from)).toHaveValue(first);
  expect(screen.getByLabelText(t.to)).toHaveValue(today);

  const top = within(screen.getByRole("table", { name: t.top })).getAllByRole("row");
  expect(top[1]).toHaveTextContent(/فستان سهرة.*٣٢٠.*١٢٫٥/);
  const zero = within(screen.getByRole("table", { name: t.zero })).getAllByRole("row");
  expect(zero).toHaveLength(2);
  expect(zero[1]).toHaveTextContent(/كارديجان طويل.*١٤/);
});

it("reads the days from the address, and puts new ones there", async () => {
  address = "from=2026-12-01&to=2026-12-10";
  const { calls } = show(page, () => report);
  await screen.findByRole("table", { name: t.top });
  expect(calls[0]?.query).toEqual({ from: "2026-12-01", to: "2026-12-10" });

  fireEvent.change(screen.getByLabelText(t.from), { target: { value: "2026-12-11" } });
  await userEvent.click(screen.getByRole("button", { name: t.apply }));
  expect(screen.getByLabelText(t.to)).toHaveAccessibleDescription(t.backwards);
  expect(push).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText(t.to), { target: { value: "2026-12-12" } });
  await userEvent.click(screen.getByRole("button", { name: t.apply }));
  expect(push).toHaveBeenCalledWith("/ar/insights/search?from=2026-12-11&to=2026-12-12");
});

it("says so when nobody searched", async () => {
  show(page, () => ({ total: 0, top: [], zeroResults: [] }));
  expect(await screen.findByText("لا توجد عمليات بحث في هذه الفترة")).toBeVisible();
  expect(screen.getByText(t.topEmpty)).toBeVisible();
  expect(screen.getByText(t.zeroEmpty)).toBeVisible();
});

it("takes a text to the popular searches or to the synonyms", async () => {
  show(page, () => report);
  await userEvent.click(await screen.findByRole("button", { name: `${t.toPopular}: فستان سهرة` }));
  expect(onPopular).toHaveBeenCalledExactlyOnceWith("فستان سهرة");
  await userEvent.click(screen.getByRole("button", { name: `${t.toSynonym}: كارديجان طويل` }));
  expect(onSynonym).toHaveBeenCalledExactlyOnceWith("كارديجان طويل");
});

it("has no actions for who may only look", async () => {
  show(page, () => report, { readOnly: true });
  await screen.findByRole("table", { name: t.top });
  await screen.findByText("فستان سهرة");
  expect(screen.getAllByRole("button")).toEqual([screen.getByRole("button", { name: t.apply })]);
});

it("can be asked again after a failure", async () => {
  let works = false;
  show(page, () => (works ? report : problem(400, "VALIDATION_FAILED")));
  const [again] = await screen.findAllByRole("button", { name: /حاولي|إعادة/ });
  works = true;
  await userEvent.click(again as HTMLElement);
  await waitFor(() => expect(screen.getByText("فستان سهرة")).toBeVisible());
});
