import { getDynamicAnimeAvatars } from "@/lib/security/anime-avatars";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rawCount = new URL(request.url).searchParams.get("count");
  let count = 16;
  if (rawCount !== null) {
    if (!/^[1-9]\d*$/.test(rawCount)) {
      return Response.json({ error: "头像数量参数无效" }, { status: 400 });
    }
    count = Math.min(36, Number(rawCount));
  }

  const data = await getDynamicAnimeAvatars(count);
  return Response.json(data, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
