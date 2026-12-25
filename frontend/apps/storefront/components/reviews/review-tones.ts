import type { components } from "@dar-khadija/api-client";
import type { BadgeProps } from "@dar-khadija/ui";

type Status = components["schemas"]["MyReviewView"]["status"];

/** docs/design/013: to her a declined comment is "not published", which is no fault of hers. */
export const reviewTones: Record<Exclude<Status, "COUNTED">, BadgeProps["tone"]> = {
  PENDING: "warning",
  PUBLISHED: "success",
  NOT_PUBLISHED: "neutral",
};
