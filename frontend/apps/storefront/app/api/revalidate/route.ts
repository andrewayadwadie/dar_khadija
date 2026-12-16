import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { isTag } from "@/lib/tags";

/** How far the API's clock may be from this one. Later, a recorded call is worth nothing. */
const MAX_AGE_SECONDS = 5 * 60;

/**
 * The API calls this after an admin has changed something that shoppers see. Anyone can reach it, so it
 * believes only calls signed with the secret that both know (see StorefrontRevalidator.cs).
 */
export async function POST(request: Request) {
  const body = await request.text();
  const timestamp = request.headers.get("X-Dk-Timestamp") ?? "";
  if (!isRecent(timestamp) || !isSigned(request, `${timestamp}.${body}`)) {
    return new Response(null, { status: 401 });
  }

  const tags = readTags(body);
  if (!tags?.length || !tags.every(isTag)) {
    return new Response(null, { status: 400 });
  }

  // 0: the next visitor waits for the new data. The default would show the old copy once more.
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return new Response(null, { status: 204 });
}

function isRecent(timestamp: string) {
  return (
    /^\d{1,12}$/.test(timestamp) &&
    Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_AGE_SECONDS
  );
}

function isSigned(request: Request, content: string) {
  const secret = process.env.REVALIDATION_SECRET;
  if (!secret) return false;

  const expected = createHmac("sha256", secret).update(content).digest();
  const given = Buffer.from(request.headers.get("X-Dk-Signature") ?? "", "hex");
  // Compares in constant time, so the time it takes says nothing about the right signature.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function readTags(body: string): unknown[] | undefined {
  try {
    const content: unknown = JSON.parse(body);
    const tags = (content as { tags?: unknown } | null)?.tags;
    return Array.isArray(tags) ? tags : undefined;
  } catch {
    return undefined;
  }
}
