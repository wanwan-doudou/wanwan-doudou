import { siteConfig } from "@/config/site";
import type { WallpaperCategory } from "@/lib/content/types";
import { wallpaperGallery } from "@/lib/security/wallpaper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const { defaultBatchSize, minBatchSize, maxBatchSize } = siteConfig.wallpaper;
  const value = params.get("count");
  const count = value === null ? defaultBatchSize : Number(value);
  const category = params.get("category") ?? "all";
  const refresh = params.get("refresh");
  if (params.getAll("count").length > 1 || params.getAll("category").length > 1 ||
      params.getAll("refresh").length > 1 ||
      (refresh !== null && refresh !== "1") ||
      (value !== null && !/^[1-9]\d*$/.test(value)) || count < minBatchSize || count > maxBatchSize ||
      !["all", "illustration", "scenery"].includes(category)) {
    return Response.json({ error: "壁纸数量或类别无效" }, { status: 400 });
  }
  const data = await wallpaperGallery.get(
    category as WallpaperCategory,
    count,
    refresh === "1" ? { forceRefresh: true } : undefined,
  );
  return Response.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
