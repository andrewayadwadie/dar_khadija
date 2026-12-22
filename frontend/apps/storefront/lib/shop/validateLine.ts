import { ApiError, createApi } from "@dar-khadija/api-client";
import type { LineVerdict, ValidateLine } from "./shopStore";

/** The API's refusals by code. Anything else (a proxy page, a 500, no network) means the check failed. */
const refusals: Partial<Record<string, LineVerdict>> = {
  OUT_OF_STOCK: "refused",
  VALIDATION_FAILED: "refused",
  PRODUCT_NOT_FOUND: "gone",
};

/**
 * The server's check of a bag line's total before the browser saves it (007, FR-002a). Uncached, and the
 * answer carries no stock count. Throws when the check cannot be made, so the bag stays as it was.
 * 009 replaces it with the server cart.
 */
export const validateLine: ValidateLine = async (productId, variantId, lineQuantity) => {
  try {
    await createApi(window.location.origin).POST("/api/v1/products/{id}/variants/validate-add", {
      params: { path: { id: productId } },
      body: { variantId, lineQuantity },
      cache: "no-store",
    });
    return "approved";
  } catch (error) {
    const verdict = error instanceof ApiError ? refusals[error.code] : undefined;
    if (verdict) return verdict;
    throw error;
  }
};
