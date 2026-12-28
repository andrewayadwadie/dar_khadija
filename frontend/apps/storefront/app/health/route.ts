import { isHealthy } from "@/lib/api";

export async function GET() {
  return new Response(null, {
    status: (await isHealthy()) ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
