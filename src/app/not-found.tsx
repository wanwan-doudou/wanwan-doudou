"use client";

import Link from "next/link";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";

export default function NotFound() {
  return (
    <PageAnimeBanner
      height="full"
      eyebrow="ERROR 404"
      title="404 · 迷失在光影之外"
      subtitle="这一页似乎漂流到了异世界的夹缝里"
      verticalLabel="次元裂隙 · 页面未找到"
    >
      <div className="mt-2 flex flex-wrap items-center gap-x-7 gap-y-3 text-xs font-medium tracking-[0.14em] text-white/90">
        <Link
          href="/"
          className="border-b border-accent pb-1 text-white transition-colors hover:text-accent"
        >
          返回首页 →
        </Link>

        <Link
          href="/wallpaper"
          className="border-b border-white/45 pb-1 text-white/85 transition-colors hover:border-white hover:text-white"
        >
          去逛壁纸画廊 →
        </Link>

        <Link
          href="/search"
          className="border-b border-white/35 pb-1 text-white/75 transition-colors hover:border-white hover:text-white"
        >
          站内检索
        </Link>

        <button
          type="button"
          onClick={() => window.history.back()}
          className="border-b border-white/25 pb-1 text-white/70 transition-colors hover:border-white/70 hover:text-white"
        >
          返回上页
        </button>
      </div>
    </PageAnimeBanner>
  );
}
