import type { Metadata } from "next";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { WallpaperGalleryClient } from "@/components/wallpaper/WallpaperGalleryClient";

export const metadata: Metadata = {
  title: "壁纸画廊",
  description:
    "精选 2K / 4K 高清纯二次元横屏原画壁纸画廊，支持极速刷新、全屏剧场鉴赏与一键锁定全站画境。",
  alternates: { canonical: "/wallpaper" },
};

export default function WallpaperPage() {
  return (
    <div>
      <PageAnimeBanner
        title="壁纸画廊"
        verticalLabel="画境展厅 · 二次元原画"
      />

      <div className="relative z-10">
        <div className="mx-auto max-w-6xl px-6 pb-16 pt-2 sm:px-8 sm:pb-24">
          <WallpaperGalleryClient />
        </div>
      </div>
    </div>
  );
}
