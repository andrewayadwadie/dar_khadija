import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { standInForLayout } from "@/components/editor/testing";
import { Synonyms } from "./Synonyms";
import { type Call, errors, problem, show, texts } from "./testing";

const t = texts.synonyms;
const abaya = { id: 4, words: ["عباية", "abaya"] };
const onDone = vi.fn();

beforeEach(() => {
  standInForLayout();
  onDone.mockReset();
});

const api =
  (groups: object[] = [abaya], refusal?: Response) =>
  (call: Call) => {
    if (call.method === "GET") return groups;
    if (refusal) return refusal;
    if (call.method === "DELETE") return new Response(null, { status: 204 });
    return { id: 9, ...(call.body as object) };
  };
const drawer = (name: string) => within(screen.getByRole("dialog", { name }));
const add = async (form: ReturnType<typeof drawer>, word: string) =>
  userEvent.type(form.getByLabelText(t.word), `${word}{Enter}`);

it("joins words into a new group", async () => {
  const { writes } = show(<Synonyms onDone={onDone} />, api([]));
  expect(await screen.findByText(t.empty)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: t.add }));
  const form = drawer(t.add);
  await add(form, "طرحة");
  // The last word counts without being added first.
  await userEvent.type(form.getByLabelText(t.word), " scarf ");
  await userEvent.click(form.getByRole("button", { name: t.save }));
  await waitFor(() =>
    expect(writes()).toEqual([
      { method: "POST", path: "/search-synonyms", body: { words: ["طرحة", "scarf"] } },
    ]),
  );
  expect(await screen.findByText(t.saved)).toBeVisible();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("takes 2 to 10 different single words", async () => {
  const { writes } = show(<Synonyms onDone={onDone} />, api());
  await screen.findByRole("list", { name: t.title });
  await userEvent.click(screen.getByRole("button", { name: t.add }));
  const form = drawer(t.add);
  const field = form.getByLabelText(t.word);
  await add(form, "word1");
  await userEvent.click(form.getByRole("button", { name: t.save }));
  expect(field).toHaveAccessibleDescription(expect.stringContaining(t.tooFew));

  for (const [typed, message] of [
    ["WORD1", t.twice],
    ["two words", t.oneWord],
    ["x", t.tooShort],
  ] as const) {
    await add(form, typed);
    expect(field).toHaveAccessibleDescription(expect.stringContaining(message));
    await userEvent.clear(field);
  }
  for (let n = 2; n <= 10; n++) await add(form, `word${n}`);
  expect(within(form.getByRole("list", { name: t.words })).getAllByRole("listitem")).toHaveLength(
    10,
  );
  expect(form.getByRole("button", { name: t.addWord })).toBeDisabled();
  expect(writes()).toEqual([]);
});

it("changes a group", async () => {
  const { writes } = show(<Synonyms onDone={onDone} />, api());
  await userEvent.click(await screen.findByRole("button", { name: /^تعديل عباية/ }));
  const form = drawer(t.editTitle);
  await userEvent.click(form.getByRole("button", { name: "إزالة abaya" }));
  await add(form, "عبايات");
  await userEvent.click(form.getByRole("button", { name: t.save }));
  await waitFor(() =>
    expect(writes()).toEqual([
      { method: "PUT", path: "/search-synonyms/4", body: { words: ["عباية", "عبايات"] } },
    ]),
  );
});

it("names the word that is in another group, and keeps the words", async () => {
  show(
    <Synonyms onDone={onDone} />,
    api([abaya], problem(409, "SYNONYM_WORD_TAKEN", { words: ["عباية"] })),
  );
  await userEvent.click(await screen.findByRole("button", { name: t.add }));
  const form = drawer(t.add);
  await add(form, "عباية");
  await add(form, "robe");
  await userEvent.click(form.getByRole("button", { name: t.save }));
  await waitFor(() =>
    expect(form.getByLabelText(t.word)).toHaveAccessibleDescription(
      expect.stringContaining("كلمة «عباية» في مجموعة أخرى. احذفيها منها أولاً."),
    ),
  );
  expect(form.getByText("robe")).toBeVisible();
  // Said once: at the field, and not above it too.
  expect(form.queryByText(errors.SYNONYM_WORD_TAKEN)).not.toBeInTheDocument();
});

it("asks before it deletes a group", async () => {
  const { writes } = show(<Synonyms onDone={onDone} />, api());
  await userEvent.click(await screen.findByRole("button", { name: /^حذف عباية/ }));
  expect(writes()).toEqual([]);
  await userEvent.click(drawer(t.confirmTitle).getByRole("button", { name: t.confirm }));
  await waitFor(() =>
    expect(writes()).toEqual([{ method: "DELETE", path: "/search-synonyms/4", body: undefined }]),
  );
  expect(await screen.findByText(t.deleted)).toBeVisible();
});

it("starts a group with a word from the report", async () => {
  show(<Synonyms taken="كارديجان" onDone={onDone} />, api());
  await screen.findByRole("list", { name: t.title });
  const form = drawer(t.add);
  expect(within(form.getByRole("list", { name: t.words })).getByText("كارديجان")).toBeVisible();
  await userEvent.click(form.getByRole("button", { name: t.cancel }));
  expect(onDone).toHaveBeenCalledOnce();
});

it("lets her pick the word when the text from the report has several", async () => {
  show(<Synonyms taken="كارديجان طويل" onDone={onDone} />, api());
  await screen.findByRole("list", { name: t.title });
  expect(drawer(t.add).getByLabelText(t.word)).toHaveValue("كارديجان طويل");
});

it("is only to look at without the permission to change it", async () => {
  show(<Synonyms taken="كارديجان" onDone={onDone} />, api(), { readOnly: true });
  const list = await screen.findByRole("list", { name: t.title });
  expect(within(list).getByText("abaya")).toBeVisible();
  expect(screen.queryAllByRole("button")).toEqual([]);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
