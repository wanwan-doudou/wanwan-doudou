"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getPageHref } from "@/lib/content/urls";
import { cn } from "@/lib/utils";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  category?: string;
  basePath?: string;
  /** 传入时拦截普通左键点击，在当前文章区内原地切换页码而不跳转整页 */
  onPageChange?: (page: number) => void;
}

export function Pagination({
  currentPage,
  totalPages,
  category,
  basePath,
  onPageChange,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const resolveHref = (page: number) => {
    if (basePath) {
      const separator = basePath.includes("?") ? "&" : "?";
      return page <= 1 ? basePath : `${basePath}${separator}page=${page}`;
    }
    return getPageHref(page, category);
  };

  const handleClick = (page: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      !onPageChange ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onPageChange(page);
  };

  const pages: Array<number | "..."> = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (currentPage > 3) pages.push("...");
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
  }

  return (
    <nav
      aria-label="分页导航"
      className="mx-auto mt-10 flex w-fit items-center justify-center gap-1.5 rounded-full border border-white/20 bg-black/30 px-2.5 py-2 shadow-[0_12px_30px_-12px_rgba(0,0,0,0.55)] backdrop-blur-md tabular-nums"
    >
      {currentPage > 1 ? (
        <Link
          href={resolveHref(currentPage - 1)}
          onClick={handleClick(currentPage - 1)}
          aria-label="上一页"
          className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-white/88 transition-all duration-200 hover:bg-white/14 hover:text-white"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">上一页</span>
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs text-white/35 select-none"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">上一页</span>
        </span>
      )}

      {pages.map((item, idx) =>
        item === "..." ? (
          <span
            key={`ellipsis-${idx}`}
            className="px-1.5 text-xs text-white/50"
            aria-hidden="true"
          >
            …
          </span>
        ) : (
          <Link
            key={item}
            href={resolveHref(item)}
            onClick={handleClick(item)}
            aria-current={item === currentPage ? "page" : undefined}
            className={cn(
              "inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2.5 font-mono text-xs transition-all duration-200",
              item === currentPage
                ? "border-[#ff9fb8]/85 bg-[#d95375]/85 font-semibold text-white shadow-[0_6px_16px_-4px_rgba(217,83,117,0.65)]"
                : "border-transparent text-white/85 hover:border-white/22 hover:bg-white/12 hover:text-white"
            )}
          >
            {item}
          </Link>
        )
      )}

      {currentPage < totalPages ? (
        <Link
          href={resolveHref(currentPage + 1)}
          onClick={handleClick(currentPage + 1)}
          aria-label="下一页"
          className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-white/88 transition-all duration-200 hover:bg-white/14 hover:text-white"
        >
          <span className="hidden sm:inline">下一页</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs text-white/35 select-none"
        >
          <span className="hidden sm:inline">下一页</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      )}
    </nav>
  );
}
