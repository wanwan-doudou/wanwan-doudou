"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PostSummary } from "@/lib/content/types";
import { PostRowCard } from "@/components/posts/PostRowCard";
import { Pagination } from "@/components/posts/Pagination";

interface InteractivePostFeedProps {
  allPosts: PostSummary[];
  pageSize: number;
  initialPage: number;
  initialCategory?: string;
}

/**
 * 纯净原地无刷新文章画报区：
 * - 不展示多余的分类横条与内联搜索栏，直接呈现 3×3 二次元画报网格与通透分页；
 * - 翻页时仅原地平滑切换 #post-feed 内的文章卡片，不跳转整页、不弹回首屏 Hero。
 */
export function InteractivePostFeed({
  allPosts,
  pageSize,
  initialPage,
  initialCategory,
}: InteractivePostFeedProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [activePage, setActivePage] = useState<number>(initialPage);

  const filteredPosts = useMemo(
    () =>
      initialCategory
        ? allPosts.filter((post) => post.category.slug === initialCategory)
        : allPosts,
    [allPosts, initialCategory]
  );

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / pageSize));
  const safePage = Math.max(1, Math.min(activePage, totalPages));
  const offset = (safePage - 1) * pageSize;
  const pagePosts = filteredPosts.slice(offset, offset + pageSize);

  const handlePageSwitch = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(nextPage, totalPages));
    if (clamped === safePage) return;
    setActivePage(clamped);

    const el = sectionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 80) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section
      ref={sectionRef}
      id="post-feed"
      aria-label="文章列表"
      className="scroll-mt-24 space-y-6"
    >
      {pagePosts.length === 0 ? (
        <div className="rounded-2xl border border-white/15 bg-black/20 px-8 py-16 text-center">
          <p className="text-sm font-medium tracking-[0.06em] text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.65)]">
            暂未收录文章
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-1.5 rounded-full border border-white/22 bg-black/30 px-4 py-1.5 text-xs font-medium tracking-[0.08em] text-white/90 backdrop-blur-md transition-all hover:border-[#ff8fab]/75 hover:bg-[#d95375]/35 hover:text-white"
          >
            <span>查看全部文章</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div
            key={`${initialCategory ?? "all"}-p${safePage}`}
            className="animate-in fade-in duration-300 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {pagePosts.map((post, idx) => (
              <PostRowCard key={post.id} post={post} index={offset + idx} />
            ))}
          </div>

          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            category={initialCategory}
            onPageChange={handlePageSwitch}
          />
        </>
      )}
    </section>
  );
}
