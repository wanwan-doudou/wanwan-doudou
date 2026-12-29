import { readPostStats } from "@/lib/metrics/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return readPostStats(request, (await context.params).id);
}
