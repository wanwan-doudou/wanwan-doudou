import { changeLike } from "@/lib/metrics/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function PUT(request: Request, context: Context) {
  return changeLike(request, (await context.params).id, true);
}
export async function DELETE(request: Request, context: Context) {
  return changeLike(request, (await context.params).id, false);
}
