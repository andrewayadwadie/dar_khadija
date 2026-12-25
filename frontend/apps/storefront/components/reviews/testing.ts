import type { PublicReview } from "@/lib/reviews";

/** For tests: an approved review as the API sends it. */
export const reviewOf = (id: number, more: Partial<PublicReview> = {}): PublicReview => ({
  id,
  rating: 5,
  comment: `تعليق ${id}`,
  name: "سارة م.",
  isVerified: false,
  sentAt: "2026-12-20T23:30:00Z",
  product: { slug: "crepe-abaya", name: "عباية كريب" },
  ...more,
});
