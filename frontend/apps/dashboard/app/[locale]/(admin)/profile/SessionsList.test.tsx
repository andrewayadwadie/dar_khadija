import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { showOrders } from "../orders/test-providers";
import { SessionsList } from "./SessionsList";

const now = new Date();
const here = {
  id: "0b2e4f7a-0000-4000-8000-000000000001",
  browser: "Chrome",
  system: "Windows",
  ip: "197.32.10.4",
  signedInAt: "2025-03-05T10:00:00Z",
  lastActiveAt: now.toISOString(),
  isCurrent: true,
};
const phone = {
  ...here,
  id: "0b2e4f7a-0000-4000-8000-000000000002",
  browser: "Safari",
  system: "iPhone",
  ip: "2a02:9b0:4022:1::17",
  lastActiveAt: "2025-03-06T10:00:00Z",
  isCurrent: false,
};

type Session = Omit<typeof here, "browser" | "system"> & {
  browser: string | null;
  system: string | null;
};

/** What the API would list; ending one takes it off, unless it refuses. */
function open(sessions: Session[], { refusal }: { refusal?: [number, string] } = {}) {
  let list = sessions;
  const ended = vi.fn();
  const read = vi.fn();
  showOrders(<SessionsList />, async (request) => {
    if (request.method === "GET") {
      read();
      return Response.json(list);
    }
    const id = new URL(request.url).pathname.split("/").at(-1);
    ended(id);
    list = list.filter((session) => session.id !== id);
    if (!refusal) return new Response(null, { status: 204 });
    return Response.json({ code: refusal[1], status: refusal[0] }, { status: refusal[0] });
  });
  return { ended, read };
}

const rows = async () => {
  await screen.findByText("هذا الجهاز");
  return screen.getAllByRole("listitem");
};
const endPhone = () => screen.findByRole("button", { name: "إنهاء جلسة Safari على iPhone" });
const dialog = () => screen.getByRole("dialog", { name: "إنهاء هذه الجلسة؟" });
const confirm = () =>
  fireEvent.click(within(dialog()).getByRole("button", { name: "إنهاء الجلسة" }));

beforeEach(() => vi.restoreAllMocks());

it("marks the current session, which has no last activity and cannot be ended here", async () => {
  open([here, phone]);
  const [current, other] = await rows();

  expect(current).toHaveTextContent("Chrome على Windows");
  expect(current).toHaveTextContent("197.32.10.4 · الدخول ٥ مارس ٢٠٢٥");
  expect(current).not.toHaveTextContent("آخر نشاط");
  expect(within(current as HTMLElement).queryByRole("button")).not.toBeInTheDocument();

  expect(other).toHaveTextContent("Safari على iPhone");
  expect(other).toHaveTextContent("الدخول ٥ مارس ٢٠٢٥ · آخر نشاط ٦ مارس ٢٠٢٥");
  expect(within(other as HTMLElement).getByText(phone.ip)).toHaveAttribute("dir", "ltr");
  expect(screen.queryByText("لا توجد جلسات على أجهزة أخرى.")).not.toBeInTheDocument();
});

it("says so when she is signed in nowhere else", async () => {
  open([here]);
  expect(await rows()).toHaveLength(1);
  expect(screen.getByText("لا توجد جلسات على أجهزة أخرى.")).toBeInTheDocument();
});

it("says which part of a device it does not know", async () => {
  open([
    { ...here, browser: null },
    { ...phone, browser: null, system: null },
    { ...phone, id: "0b2e4f7a-0000-4000-8000-000000000003", system: null },
  ]);
  const [current, unknown, onlyBrowser] = await rows();
  expect(current).toHaveTextContent("متصفح غير معروف على Windows");
  expect(unknown).toHaveTextContent("جهاز غير معروف");
  expect(onlyBrowser).toHaveTextContent(/^Safari/);
});

it("ends a session only after asking, and then keeps the focus in the list", async () => {
  const { ended } = open([here, phone]);
  fireEvent.click(await endPhone());
  expect(dialog()).toHaveTextContent(
    "Safari على iPhone، 2a02:9b0:4022:1::17. سيُطلب تسجيل الدخول من جديد على هذا الجهاز",
  );
  expect(ended).not.toHaveBeenCalled();

  confirm();
  confirm(); // A second press asks for nothing.
  expect(await screen.findByText("انتهت الجلسة")).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
  expect(ended.mock.calls).toEqual([[phone.id]]);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "الجلسات النشطة" })).toHaveFocus();
});

it("leaves everything as it is when she cancels", async () => {
  const { ended } = open([here, phone]);
  fireEvent.click(await endPhone());
  fireEvent.click(within(dialog()).getByRole("button", { name: "إلغاء" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(ended).not.toHaveBeenCalled();
});

it("reads the list again when the session does not exist", async () => {
  const { read } = open([here, phone], { refusal: [404, "SESSION_NOT_FOUND"] });
  fireEvent.click(await endPhone());
  confirm();
  expect(await screen.findByText("هذه الجلسة غير موجودة. القائمة محدّثة الآن.")).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
  expect(read).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("keeps the question open when the call failed, so she can try again", async () => {
  open([here, phone], { refusal: [503, "SERVICE_UNAVAILABLE"] });
  fireEvent.click(await endPhone());
  confirm();
  expect(
    await within(dialog()).findByText("الخدمة غير متاحة الآن. حاولي بعد قليل."),
  ).toBeInTheDocument();
});

it("offers to try again when the list could not be loaded", async () => {
  let fails = true;
  showOrders(<SessionsList />, async () =>
    fails
      ? Response.json({ code: "FORBIDDEN", status: 403 }, { status: 403 })
      : Response.json([here]),
  );
  expect(await screen.findByText("تعذّر تحميل البيانات")).toBeInTheDocument();
  fails = false;
  fireEvent.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
  expect(await rows()).toHaveLength(1);
});
