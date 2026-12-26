import type { components } from "@dar-khadija/api-client";
import type { Message, MessageRow } from "./messages";

type Counts = components["schemas"]["MessageCounts"];

export const ME = "منى حسن";
export const COLLEAGUE = "ندى سامي";

export const aMessage = (id: number, more: Partial<Message> = {}): Message => ({
  id,
  version: `V${id}`,
  name: `سارة ${id}`,
  phone: `+20100000000${id}`,
  type: "Complaint",
  orderNumber: null,
  order: null,
  message: `وصل الفستان بمقاس آخر ${id}`,
  locale: "Ar",
  isChecked: true,
  hasAccount: false,
  status: "New",
  isRead: false,
  handledBy: null,
  handledAt: null,
  internalNote: null,
  email: { state: "Sent", sentAt: "2026-12-26T08:01:00Z" },
  sentAt: "2026-12-26T08:00:00Z",
  ...more,
});

export interface Sent {
  method: string;
  path: string;
  search: string;
  body: unknown;
}

const problem = (status: number, code: string) =>
  Response.json({ title: code, status, code, traceId: "t" }, { status });

/** An API that keeps the messages it is given, and says no to a version that is not the last one. */
export function fakeApi({
  messages,
  permissions = ["messages.read", "messages.write", "orders.read"],
  counts,
}: {
  messages: Message[];
  permissions?: string[];
  counts?: Partial<Counts>;
}) {
  const sent: Sent[] = [];
  const kept = new Map(messages.map((message) => [message.id, message]));
  /** What goes wrong with the next calls of a path, one after the other. */
  const refusals = new Map<string, (() => Response | undefined)[]>();
  let changes = 0;
  const change = (message: Message, more: Partial<Message>) => {
    const next = { ...message, ...more, version: `N${++changes}` };
    kept.set(message.id, next);
    return next;
  };
  const count = (status: Message["status"]) =>
    [...kept.values()].filter((message) => message.status === status).length;
  const taken = (by: string): Partial<Message> => ({
    status: "InProgress",
    handledBy: by,
    handledAt: "2026-12-26T09:00:00Z",
  });

  function row({ message, email, ...rest }: Message): MessageRow {
    const { id, name, phone, type, orderNumber, status, isRead, isChecked, handledBy, sentAt } =
      rest;
    return {
      ...{ id, name, phone, type, orderNumber, status, isRead, isChecked, handledBy, sentAt },
      excerpt: message,
      email: email.state,
    };
  }

  async function answer(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : undefined;
    const path = url.pathname.replace("/api/v1/admin", "");
    sent.push({ method: request.method, path, search: url.search, body });
    const refusal = refusals.get(path)?.shift()?.();
    if (refusal) return refusal;

    if (path === "/auth/me")
      return Response.json({
        id: 1,
        fullName: ME,
        email: "m@dk.test",
        role: "OrderStaff",
        permissions,
      });
    if (path === "/messages/counts")
      return Response.json({
        new: count("New"),
        inProgress: count("InProgress"),
        replied: count("Replied"),
        closed: count("Closed"),
        spam: count("Spam"),
        emailsFail: false,
        ...counts,
      });
    if (path === "/messages/search") {
      const { status, type, q, page, pageSize } = body as {
        status?: string;
        type?: string;
        q?: string;
        page: number;
        pageSize: number;
      };
      const items = [...kept.values()].filter(
        (message) =>
          (status ? message.status === status : message.status !== "Spam") &&
          (!type || message.type === type) &&
          (!q || message.phone.endsWith(q.slice(1)) || message.name.includes(q)),
      );
      return Response.json({ items: items.map(row), page, pageSize, total: items.length });
    }
    const [, id, part] = /^\/messages\/(\d+)(?:\/(\w+))?$/.exec(path) ?? [];
    const message = kept.get(Number(id));
    if (!message) return problem(404, id ? "MESSAGE_NOT_FOUND" : "NOT_FOUND");
    if (!part) return Response.json(message);
    if (part === "read")
      return Response.json(message.isRead ? message : change(message, { isRead: true }));
    if (part === "take")
      return Response.json(message.status === "New" ? change(message, taken(ME)) : message);
    const { version, status, note } = body as {
      version: string;
      status?: Message["status"];
      note?: string | null;
    };
    if (version !== message.version) return problem(409, "CONCURRENCY_CONFLICT");
    if (part === "note") return Response.json(change(message, { internalNote: note ?? null }));
    if (!status) return problem(400, "VALIDATION_FAILED");
    return Response.json(
      change(
        message,
        status === "New"
          ? { status, handledBy: null, handledAt: null }
          : { ...(message.handledBy ? {} : taken(ME)), status },
      ),
    );
  }

  return {
    answer,
    sent,
    /** Something a colleague does while she looks. */
    meanwhile: (id: number, more: Partial<Message>) => {
      const message = kept.get(id);
      if (message) change(message, more);
    },
    taken,
    remove: (id: number) => kept.delete(id),
    /** The next call of this path is refused, after `before` has happened. */
    refuse: (path: string, status: number, code: string, before?: () => void) =>
      refusals.set(path, [
        ...(refusals.get(path) ?? []),
        () => {
          before?.();
          return problem(status, code);
        },
      ]),
    searches: () => sent.filter(({ path }) => path === "/messages/search").map(({ body }) => body),
    calls: (part: string) => sent.filter(({ path }) => path.endsWith(part)),
  };
}
