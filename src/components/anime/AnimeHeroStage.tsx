"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

const HERO_MOTTO = "技术宅改变世界";

/**
 * 电影感全屏番剧官网 Hero（京阿尼 / 芙莉莲 / 新海诚系极简构图）：
 * 85%+ 画面保持绝对无遮挡以呈现 2K/4K 双缓冲淡入淡出原画；
 * 左下角直接排印纯白主标、静态语录与双棱光胶囊入口，右侧竖排日系微标，底部居中 SCROLL 引导。
 */
export function AnimeHeroStage() {
  const { atmosphereEnabled } = usePreferences();

  return (
    <section
      aria-label="首页番剧画境舞台"
      className={cn(
        "relative flex min-h-[100svh] flex-col justify-end",
        !atmosphereEnabled && "bg-[#12151f]"
      )}
    >
      {/* 不额外叠首屏蒙版，直接透出全局 AtmosphereCanvas 连续原画，彻底消除与文章区交界的横线割裂 */}

      {/* 右侧边缘日系竖排微标与细垂线 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-7 top-1/2 z-10 hidden -translate-y-1/2 flex-col items-center gap-4 lg:flex xl:right-10"
      >
        <span className="writing-vertical text-[11px] font-normal tracking-[0.34em] text-white/80 [text-shadow:0_1px_12px_rgba(0,0,0,0.68),0_1px_3px_rgba(0,0,0,0.75)]">
          光影流转 · 次元个人志
        </span>
        <span className="h-14 w-px bg-white/45 shadow-[0_0_8px_rgba(0,0,0,0.45)]" />
      </div>

      {/* 下半部电影感排印（与全站 max-w-6xl px-6 sm:px-8 严格左对齐） */}
      <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-20 pt-32 sm:px-8 sm:pb-24">
        <div className="max-w-xl space-y-5">
          <h1 className="text-4xl font-semibold leading-tight tracking-[0.14em] text-white [text-shadow:0_2px_22px_rgba(0,0,0,0.62),0_1px_4px_rgba(0,0,0,0.72)] sm:text-5xl lg:text-[3.25rem]">
            {siteConfig.title}
          </h1>

          <p className="border-l-2 border-accent pl-4 text-base font-normal tracking-[0.26em] text-white/95 [text-shadow:0_2px_14px_rgba(0,0,0,0.68),0_1px_3px_rgba(0,0,0,0.78)] sm:text-lg">
            {HERO_MOTTO}
          </p>

          {/* 两个日系视觉小说主菜单质感的通透玻璃棱光胶囊入口 */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <a
              href="#post-feed"
              className="anime-hero-pill group inline-flex items-center gap-2.5 rounded-full border-accent/45 px-5 py-2.5 text-xs font-medium tracking-[0.18em] text-white/95 hover:text-white"
            >
              <span aria-hidden="true" className="anime-sheen" />
              <span
                aria-hidden="true"
                className="relative z-10 text-[10px] text-accent transition-transform duration-300 group-hover:scale-125"
              >
                ✦
              </span>
              <span className="relative z-10">浏览文章</span>
              <ArrowDown
                className="relative z-10 h-3.5 w-3.5 text-white/80 transition-all duration-300 group-hover:translate-y-0.5 group-hover:text-accent"
                aria-hidden="true"
              />
            </a>

            <Link
              href="/wallpaper"
              className="anime-hero-pill group inline-flex items-center gap-2.5 rounded-full px-5 py-2.5 text-xs font-medium tracking-[0.18em] text-white/90 hover:text-white"
            >
              <span aria-hidden="true" className="anime-sheen" />
              <span className="relative z-10">壁纸画廊</span>
              <ArrowRight
                className="relative z-10 h-3.5 w-3.5 text-white/80 transition-all duration-300 group-hover:translate-x-1 group-hover:text-accent"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>

      {/* 底部中央极简 SCROLL 垂线引导 */}
      <a
        href="#post-feed"
        aria-label="向下滚动阅读文章"
        className="group absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2 text-white/80 [text-shadow:0_1px_10px_rgba(0,0,0,0.7)] transition-colors hover:text-white"
      >
        <span className="font-mono text-[10px] tracking-[0.34em]">SCROLL</span>
        <span
          aria-hidden="true"
          className="h-7 w-px bg-gradient-to-b from-white/75 to-transparent transition-all duration-300 group-hover:h-8 group-hover:from-accent"
        />
      </a>
    </section>
  );
}
