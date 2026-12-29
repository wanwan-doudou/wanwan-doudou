import { readSiteStats } from "@/lib/metrics/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(_request: Request) {
  return readSiteStats();
}
