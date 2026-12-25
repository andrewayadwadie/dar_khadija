import type { components } from "@dar-khadija/api-client";
import type { Review } from "./reviews";

type Counts = components["schemas"]["ReviewCounts"];

export const aReview = (id: number, more: Partial<Review> = {}): Review => ({
  id,
  version: `V${id}`,
  product: {
    id: 40 + id,
    nameAr: `فستان ${id}`,
    nameEn: `Dress ${id}`,
    cover: null,
    isVisible: true,
    isDeleted: false,
  },
  rating: 5,
  comment: `قماش رائع ${id}`,
  nameAr: `سارة ${id}`,
  nameEn: `Sara ${id}`,
  isGuest: true,
  isVerified: false,
  status: "Pending",
  isFeatured: false,
  internalNote: null,
  sentAt: "2026-12-20T10:00:00Z",
  moderatedBy: null,
  moderatedAt: null,
  ...more,
});

export interface Sent {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}

const problem = (status: number, code: string) =>
  Response.json({ title: code, status, code, traceId: "t" }, { status });

/** An API that keeps the reviews it is given, and says no to a version that is not the last one. */
export function fakeApi({
  reviews,
  permissions = ["reviews.read", "reviews.write"],
  counts,
}: {
  reviews: Review[];
  permissions?: string[];
  counts?: { withComment: Counts; all: Counts };
}) {
  const sent: Sent[] = [];
  const kept = new Map(reviews.map((review) => [review.id, review]));
  let changes = 0;
  const change = (review: Review, more: Partial<Review>) => {
    const next = { ...review, ...more, version: `N${++changes}` };
    kept.set(review.id, next);
    return next;
  };
  const count = (status: Review["status"], withComment: boolean) =>
    [...kept.values()].filter(
      (review) => review.status === status && (!withComment || review.comment !== null),
    ).length;

  async function answer(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const query = Object.fromEntries(url.searchParams);
    const body: unknown = request.method === "GET" ? undefined : await request.json();
    const path = url.pathname.replace("/api/v1/admin", "");
    sent.push({ method: request.method, path, query, body });

    if (path === "/auth/me")
      return Response.json({
        id: 1,
        fullName: "منى",
        email: "m@dk.test",
        role: "Owner",
        permissions,
      });
    if (path === "/reviews/counts") {
      const withComment = query.withComment !== "false";
      return Response.json(
        counts?.[withComment ? "withComment" : "all"] ?? {
          pending: count("Pending", withComment),
          approved: count("Approved", withComment),
          declined: count("Declined", withComment),
        },
      );
    }
    if (path === "/reviews") {
      const items = [...kept.values()].filter(
        ({ status }) => !query.status || status === query.status,
      );
      return Response.json({
        items,
        page: Number(query.page ?? 1),
        pageSize: 50,
        total: items.length,
      });
    }
    if (path === "/reviews/status") {
      const { status, reviews: read } = body as {
        status: Review["status"];
        reviews: { id: number; version: string }[];
      };
      const updated: number[] = [];
      const skipped: { id: number; code: string }[] = [];
      for (const { id, version } of read) {
        const review = kept.get(id);
        if (!review) skipped.push({ id, code: "REVIEW_NOT_FOUND" });
        else if (review.version !== version) skipped.push({ id, code: "REVIEW_CHANGED" });
        else {
          change(review, {
            status,
            isFeatured: review.isFeatured && status === "Approved",
            moderatedBy: "منى",
            moderatedAt: "2026-12-25T10:00:00Z",
          });
          updated.push(id);
        }
      }
      return Response.json({ updated, skipped });
    }
    const [, id, part] = /^\/reviews\/(\d+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (id) {
      const review = kept.get(Number(id));
      if (!review) return problem(404, "REVIEW_NOT_FOUND");
      if (!part) return Response.json(review);
      const { version, isFeatured, note } = body as {
        version: string;
        isFeatured?: boolean;
        note?: string | null;
      };
      if (version !== review.version) return problem(409, "CONCURRENCY_CONFLICT");
      return Response.json(
        change(review, part === "featured" ? { isFeatured } : { internalNote: note }),
      );
    }
    const product = /^\/products\/(\d+)$/.exec(path)?.[1];
    if (product)
      return Response.json({ id: Number(product), nameAr: "عباية سوداء", nameEn: "Black abaya" });
    return problem(404, "NOT_FOUND");
  }

  return {
    answer,
    sent,
    /** Something that happens while she looks: a shopper edits her words, or a colleague decides. */
    meanwhile: (id: number, more: Partial<Review>) => {
      const review = kept.get(id);
      if (review) change(review, more);
    },
    remove: (id: number) => kept.delete(id),
    lists: () => sent.filter(({ path }) => path === "/reviews").map(({ query }) => query),
    writes: () =>
      sent.filter(({ method }) => method !== "GET").map(({ path, body }) => ({ path, body })),
  };
}
