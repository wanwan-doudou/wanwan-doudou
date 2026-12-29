import { reportView } from "@/lib/metrics/http";

export const runtime = "nodejs";
export function POST(request: Request) {
  return reportView(request);
}
