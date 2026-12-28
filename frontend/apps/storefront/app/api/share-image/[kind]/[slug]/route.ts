import { shareImage } from "@/lib/seo/share-image";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/share-image/[kind]/[slug]">,
) {
  const { kind, slug } = await params;
  const jpeg = await shareImage(kind, slug);
  if (!jpeg) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" },
  });
}
