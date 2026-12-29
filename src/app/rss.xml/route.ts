import { feedCache, rssFeed } from "@/lib/content/feeds";

export const dynamic = "force-static";
export function GET() {
  return new Response(rssFeed(), { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": feedCache } });
}
