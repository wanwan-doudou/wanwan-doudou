/* oxlint-disable nextjs/no-img-element */
"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Image as ImageIcon } from "lucide-react";
import { AnimeTooltip } from "@/components/anime/AnimeTooltip";
import { PostViewCounter } from "@/components/post/PostViewCounter";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import type { TaxonomyTerm } from "@/lib/content/types";
import { getCategoryHref, getTagHref } from "@/lib/content/urls";
import { cn } from "@/lib/utils";

interface PostHeroWallpaperProps {
  postId?: string;
  explicitCover?: string;
  postTitle: string;
  categoryName?: string;
  categorySlug?: string;
  date?: string;
  tags?: TaxonomyTerm[];
  hasToc?: boolean;
  /** 保留可选签名兼容调用方传入，前台不展示阅读时长及工程向字数/代码段统计 */
  readingLabel?: string;
  totalWords?: number;
  codeBlockCount?: number;
}

/**
 * 文章详情页无缝通透标题区：
 * - 与全站 PageAnimeBanner 一致采用顶部向下平滑羽化至完全透明（rgba(10,12,18,0)），彻底消除上下明暗硬断层；
 * - 水平网格列宽与下方正文阅读卡片严格左对齐，标题、日期与标签紧凑收拢，自然衔接正文卡片。
 */
export function PostHeroWallpaper({
  postId,
  explicitCover,
  postTitle,
  categoryName,
  categorySlug,
  date,
  tags = [],
  hasToc = false,
}: PostHeroWallpaperProps) {
  const { atmosphereEnabled } = usePreferences();

  const [showExplicitCover, setShowExplicitCover] = useState(
    Boolean(explicitCover)
  );
  const usingExplicit = Boolean(explicitCover && showExplicitCover);

  return (
    <header
      className={cn(
        "relative w-full pt-28 pb-6 sm:pt-32 sm:pb-7",
        !atmosphereEnabled && "bg-[#12151f]"
      )}
    >
      {/* 若文章自带专属封面，底部使用 mask 平滑羽化淡入全局画境，避免硬截断线 */}
      {usingExplicit && explicitCover && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 bottom-[-48px] z-0 overflow-hidden"
          style={{
            WebkitMaskImage:
              "linear-gradient(180deg, rgba(0,0,0,1) 58%, rgba(0,0,0,0) 100%)",
            maskImage:
              "linear-gradient(180deg, rgba(0,0,0,1) 58%, rgba(0,0,0,0) 100%)",
          }}
        >
          <img
            src={explicitCover}
            alt={`${postTitle} · 文章专属封面`}
            referrerPolicy="no-referrer"
            className="animate-in fade-in duration-700 h-full w-full object-cover object-center"
          />
        </div>
      )}

      {/* 顶部向下完全透明渐隐羽化：底部 100% 处透明度为 0，与下方正文区域零割裂感 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          backgroundImage: atmosphereEnabled
            ? "linear-gradient(180deg, rgba(10, 12, 18, 0.5) 0%, rgba(10, 12, 18, 0.28) 58%, rgba(10, 12, 18, 0) 100%)"
            : "linear-gradient(180deg, rgba(15, 18, 28, 0.78) 0%, rgba(15, 18, 28, 0.52) 64%, rgba(15, 18, 28, 0) 100%)",
        }}
      />

      {/* 与下方文章阅读卡片严格对齐的 12 列容器 */}
      <div className="relative z-20 mx-auto w-full max-w-5xl px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div
            className={cn(
              "flex min-w-0 flex-col gap-4 md:flex-row md:items-end md:justify-between",
              hasToc ? "lg:col-span-9" : "lg:col-span-10 lg:col-start-2"
            )}
          >
            <div className="min-w-0 space-y-3">
              {/* 极简面包屑 */}
              <nav
                aria-label="面包屑导航"
                className="flex flex-wrap items-center gap-1.5 text-xs tracking-[0.12em] text-white/85 [text-shadow:0_1px_10px_rgba(0,0,0,0.65)]"
              >
                <Link href="/" className="transition-colors hover:text-white">
                  首页
                </Link>
                {categoryName && categorySlug && (
                  <>
                    <ChevronRight
                      className="h-3 w-3 opacity-70"
                      aria-hidden="true"
                    />
                    <Link
                      href={getCategoryHref(categorySlug)}
                      className="transition-colors hover:text-white"
                    >
                      {categoryName}
                    </Link>
                  </>
                )}
              </nav>

              <h1 className="text-2xl font-semibold leading-snug tracking-[0.04em] text-white [text-shadow:0_2px_20px_rgba(0,0,0,0.68)] sm:text-4xl">
                {postTitle}
              </h1>

              {(date || postId || tags.length > 0) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-0.5 text-xs text-white/90">
                  {date && (
                    <time
                      dateTime={date}
                      className="font-mono tracking-[0.04em] [text-shadow:0_1px_10px_rgba(0,0,0,0.65)] tabular-nums"
                    >
                      {date}
                    </time>
                  )}

                  {postId && (
                    <PostViewCounter
                      postId={postId}
                      showLeadingDot={Boolean(date)}
                    />
                  )}

                  {(date || postId) && tags.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="text-white/45 select-none"
                    >
                      ·
                    </span>
                  )}

                  {tags.map((tag) => (
                    <Link
                      key={tag.slug}
                      href={getTagHref(tag.slug)}
                      className="inline-flex items-center gap-1 rounded-full border border-white/22 bg-black/28 px-2.5 py-0.5 text-[11px] font-medium text-white/95 backdrop-blur-sm transition-colors duration-200 hover:border-[#ff8fab]/80 hover:bg-[#d95375]/45 hover:text-white"
                    >
                      <span
                        aria-hidden="true"
                        className="font-mono text-[#ff9fb8]"
                      >
                        #
                      </span>
                      <span>{tag.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* 仅当文章拥有专属封面时保留“专属封面 / 动态画境”切换 */}
            {explicitCover && atmosphereEnabled && (
              <div className="flex shrink-0 items-center text-white/85">
                <AnimeTooltip
                  content={
                    usingExplicit ? "透出全站动态画境" : "显示文章专属封面"
                  }
                  hint="封面切换"
                  side="top"
                >
                  <button
                    type="button"
                    onClick={() => setShowExplicitCover((prev) => !prev)}
                    aria-label={
                      usingExplicit ? "透出全站动态画境" : "显示文章专属封面"
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-black/28 px-2.5 text-[11px] text-white/90 backdrop-blur-xs transition-colors hover:bg-white/20 hover:text-white"
                  >
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{usingExplicit ? "动态画境" : "专属封面"}</span>
                  </button>
                </AnimeTooltip>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
