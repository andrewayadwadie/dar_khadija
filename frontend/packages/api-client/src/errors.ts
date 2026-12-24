import type { components } from "./schema";

export type Problem = components["schemas"]["Problem"];

/** The only error the client throws. Translate `code`; never show `message` to shoppers. */
export class ApiError extends Error implements Problem {
  override readonly name = "ApiError";
  readonly title: string;
  /** The HTTP status, or 0 when the API could not be reached. */
  readonly status: number;
  readonly code: string;
  readonly traceId: string;
  /** Validation messages by camelCase field name. */
  readonly errors?: Problem["errors"];
  /** Only with AUTH_LOCKED: when a new try is allowed, in UTC. */
  readonly lockoutEndsAt?: Problem["lockoutEndsAt"];
  /** Only with PRODUCT_NOT_PUBLISHABLE: what publishing still needs, as keys such as "nameEn". */
  readonly missing?: Problem["missing"];
  /** Only with LOOKUP_IN_USE: how many products hold the item. */
  readonly productCount?: Problem["productCount"];

  /** Only with OTP_INVALID. */
  readonly attemptsLeft?: Problem["attemptsLeft"];
  /** Only with COUPON_MIN_SUBTOTAL and COUPON_MIN_ITEMS: the missing pounds or pieces. */
  readonly remaining?: Problem["remaining"];
  /** With every 429 that ends by itself. */
  readonly retryAfterSeconds?: Problem["retryAfterSeconds"];

  constructor(problem: Problem, options?: ErrorOptions) {
    super(`${problem.code} (${problem.status})`, options);
    this.title = problem.title;
    this.status = problem.status;
    this.code = problem.code;
    this.traceId = problem.traceId;
    this.attemptsLeft = problem.attemptsLeft;
    this.remaining = problem.remaining;
    this.retryAfterSeconds = problem.retryAfterSeconds;
    this.errors = problem.errors;
    this.lockoutEndsAt = problem.lockoutEndsAt;
    this.missing = problem.missing;
    this.productCount = problem.productCount;
  }

  static async fromResponse(response: Response): Promise<ApiError> {
    const body: unknown = await response.json().catch(() => null);
    return new ApiError(
      isProblem(body)
        ? body
        : {
            // Not from the API: a proxy or the hosting answered instead.
            title: response.statusText || "Error",
            status: response.status,
            code: "UNEXPECTED_ERROR",
            traceId: response.headers.get("X-Correlation-Id") ?? "",
          },
    );
  }

  static fromNetwork(cause: unknown): ApiError {
    return new ApiError(
      { title: "Network error", status: 0, code: "NETWORK_ERROR", traceId: "" },
      { cause },
    );
  }
}

function isProblem(body: unknown): body is Problem {
  return (
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    typeof body.code === "string" &&
    "status" in body &&
    typeof body.status === "number"
  );
}
