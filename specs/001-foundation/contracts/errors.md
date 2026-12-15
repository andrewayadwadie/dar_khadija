# Contract: API errors

Every error is `application/problem+json` (RFC 9457) with a stable `code` and a `traceId`. The shape is `Problem` in [openapi.yaml](./openapi.yaml).

| Situation | Status | `code` |
|---|---|---|
| Invalid input | 400 | `VALIDATION_FAILED`, with `errors` per field |
| Not signed in | 401 | `UNAUTHORIZED` |
| Not allowed | 403 | `FORBIDDEN` |
| Unknown route or record | 404 | `NOT_FOUND` |
| Conflict with current state | 409 | `CONFLICT`, or a specific code such as `CONCURRENCY_CONFLICT` |
| Too many requests | 429 | `RATE_LIMITED`, with `Retry-After` |
| Any other client error | 4xx | The standard name of the status, such as `METHOD_NOT_ALLOWED` |
| Unexpected failure | 500 | `UNEXPECTED_ERROR` |
| Database or cache unavailable | 503 | `SERVICE_UNAVAILABLE` |

- `traceId` is the correlation id. It is also returned in the `X-Correlation-Id` response header and written to every log line for the request.
- A caller may send `X-Correlation-Id`. It is accepted only if it has at most 64 letters, digits or hyphens; otherwise a new one is created.
- 500 and 503 responses never contain exception text or stack traces, in any environment.
- The generated client throws every failure as `ApiError`. It adds one code of its own: `NETWORK_ERROR` (status 0) when the API cannot be reached.
- The frontends translate `code`. They never show `title` or `detail` to shoppers. Unknown codes use one generic message.
