import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { PopularSearches } from "./PopularSearches";
import { type Call, problem, show, texts } from "./testing";

const t = texts.popular;
const abaya = { textAr: "عباية سوداء", textEn: "Black abaya" };
const dress = { textAr: "فستان سهرة", textEn: "Evening dress" };
const more = [1, 2, 3].map((n) => ({ textAr: `بحث رقم ${n}`, textEn: `Search ${n}` }));
const onDone = vi.fn();

beforeEach(() => onDone.mockReset());

/** Saving answers with what was sent, as the API does. */
const api = (saved: object[]) => (call: Call) =>
  call.method === "PUT" ? (call.body as { items: object[] }).items : saved;
const rows = async () => {
  const list = await screen.findByRole("list", { name: t.title });
  return within(list).getAllByRole("listitem");
};
const inputs = (label: string) =>
  screen.getAllByLabelText<HTMLInputElement>(label).map((input) => input.value);
const save = () => userEvent.click(screen.getByRole("button", { name: t.save }));

it("shows the list in its order, and asks to save only after a change", async () => {
  show(<PopularSearches onDone={onDone} />, api([abaya, dress]));
  expect(await rows()).toHaveLength(2);
  expect(inputs(t.textAr)).toEqual([abaya.textAr, dress.textAr]);
  expect(inputs(t.textEn)).toEqual([abaya.textEn, dress.textEn]);
  expect(screen.queryByRole("button", { name: t.save })).not.toBeInTheDocument();
});

it("needs both languages, and saves the whole list", async () => {
  const { writes } = show(<PopularSearches onDone={onDone} />, api([abaya]));
  await rows();
  await userEvent.click(screen.getByRole("button", { name: t.add }));
  await userEvent.type(screen.getAllByLabelText(t.textAr)[1] as HTMLElement, " فستان سهرة ");
  await save();
  const english = screen.getAllByLabelText(t.textEn)[1] as HTMLElement;
  await waitFor(() => expect(english).toHaveAccessibleDescription(t.needed));
  expect(writes()).toEqual([]);

  await userEvent.type(english, "Evening dress");
  await save();
  await waitFor(() =>
    expect(writes()).toEqual([
      { method: "PUT", path: "/popular-searches", body: { items: [abaya, dress] } },
    ]),
  );
  expect(await screen.findByText(t.saved)).toBeVisible();
  expect(screen.queryByRole("button", { name: t.save })).not.toBeInTheDocument();
  expect(onDone).toHaveBeenCalled();
});

it("refuses the same text twice", async () => {
  const { writes } = show(<PopularSearches onDone={onDone} />, api([abaya, dress]));
  await rows();
  const [, second] = screen.getAllByLabelText(t.textEn) as [HTMLElement, HTMLElement];
  await userEvent.clear(second);
  await userEvent.type(second, "black ABAYA");
  await save();
  await waitFor(() => expect(second).toHaveAccessibleDescription(t.twice));
  expect(writes()).toEqual([]);
});

it("holds at most five", async () => {
  show(<PopularSearches onDone={onDone} />, api([abaya, dress, ...more]));
  expect(await rows()).toHaveLength(5);
  expect(screen.queryByRole("button", { name: t.add })).not.toBeInTheDocument();
  expect(screen.getByText("وصلتِ للحد الأقصى، ٥. احذفي واحداً لتضيفي غيره.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "حذف فستان سهرة" }));
  expect(await rows()).toHaveLength(4);
  expect(inputs(t.textAr)).toEqual([abaya.textAr, ...more.map(({ textAr }) => textAr)]);
  expect(screen.getByRole("button", { name: t.add })).toBeVisible();
});

it("is put in order with the keyboard, and discards the new order", async () => {
  const { writes } = show(<PopularSearches onDone={onDone} />, api([abaya, dress]));
  await rows();
  // jsdom has no layout: dnd-kit needs the rows' places to know what is below.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const item = this.closest("li");
    const at = item?.parentElement ? [...item.parentElement.children].indexOf(item) : 0;
    return new DOMRect(0, at * 100, 300, 80);
  });
  const handle = within((await rows())[0] as HTMLElement).getAllByRole("button")[0] as HTMLElement;
  handle.focus();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
  for (const code of ["Space", "ArrowDown", "Space"]) {
    fireEvent.keyDown(document.activeElement ?? handle, { code, key: code });
    await settle();
  }
  await waitFor(() => expect(inputs(t.textAr)).toEqual([dress.textAr, abaya.textAr]));
  await save();
  await waitFor(() => expect(writes()[0]?.body).toEqual({ items: [dress, abaya] }));
  vi.restoreAllMocks();
});

it("brings the changes back with discard", async () => {
  show(<PopularSearches onDone={onDone} />, api([abaya, dress]));
  await rows();
  await userEvent.click(screen.getByRole("button", { name: "حذف عباية سوداء" }));
  expect(inputs(t.textAr)).toEqual([dress.textAr]);
  await userEvent.click(screen.getByRole("button", { name: t.discard }));
  expect(inputs(t.textAr)).toEqual([abaya.textAr, dress.textAr]);
});

it.each([
  ["فستان سهرة", "فستان سهرة", ""],
  ["evening dress", "", "evening dress"],
])("puts %s from the report in a new row, in its own language", async (taken, ar, en) => {
  show(<PopularSearches taken={taken} onDone={onDone} />, api([abaya]));
  expect(await rows()).toHaveLength(2);
  expect(inputs(t.textAr)[1]).toBe(ar);
  expect(inputs(t.textEn)[1]).toBe(en);
  expect(screen.getByRole("button", { name: t.save })).toBeVisible();
});

it("says why a text from the report was not added", async () => {
  show(<PopularSearches taken="black abaya" onDone={onDone} />, api([abaya]));
  expect(await screen.findByText("«black abaya» موجود في القائمة بالفعل.")).toBeVisible();
  expect(await rows()).toHaveLength(1);
});

it("does not push a sixth text into a full list", async () => {
  show(<PopularSearches taken="طرحة" onDone={onDone} />, api([abaya, dress, ...more]));
  expect(await screen.findByText("القائمة ممتلئة. احذفي واحداً من ٥ لتضيفي «طرحة».")).toBeVisible();
  expect(await rows()).toHaveLength(5);
});

it("explains a refusal of the API and keeps what she typed", async () => {
  show(<PopularSearches taken="طرحة" onDone={onDone} />, (call) =>
    call.method === "PUT" ? problem(400, "VALIDATION_FAILED", { items: ["No."] }) : [],
  );
  await rows();
  await userEvent.type(screen.getByLabelText(t.textEn), "Scarf");
  await save();
  expect(await screen.findByText(t.refused)).toBeVisible();
  expect(inputs(t.textEn)).toEqual(["Scarf"]);
});

it("is only to look at without the permission to change it", async () => {
  show(<PopularSearches taken="طرحة" onDone={onDone} />, api([abaya]), { readOnly: true });
  expect(await rows()).toHaveLength(1);
  expect(screen.getByLabelText(t.textAr)).toHaveAttribute("readonly");
  expect(screen.queryAllByRole("button")).toEqual([]);
});
