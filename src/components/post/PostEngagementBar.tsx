"use client";

import { useEffect, useState } from "react";
import { Check, Eye, Heart, Share2 } from "lucide-react";
import { AnimeTooltip } from "@/components/anime/AnimeTooltip";
import type { PostMetricsSnapshot } from "@/lib/content/types";
import { cn } from "@/lib/utils";

interface PostEngagementBarProps {
  postId: string;
  title: string;
}

/**
 * 文章底部极简互动栏：单色樱绯心动点赞、阅读量与复制分享链接
 */
const MIN_VISIBLE_VIEWS = 100;

export function PostEngagementBar({ postId, title }: PostEngagementBarProps) {
  const [metrics, setMetrics] = useState<PostMetricsSnapshot | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const [bursting, setBursting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // 拉取实时统计 + 停留 1.5s 且页面可见时记录去重阅读
  useEffect(() => {
    let cancelled = false;

    const loadMetrics = async () => {
      try {
        const res = await fetch(
          `/api/metrics/posts/${encodeURIComponent(postId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as PostMetricsSnapshot;
        if (!cancelled) setMetrics(data);
      } catch {
        // 统计接口不可用时不阻断阅读
      }
    };

    void loadMetrics();

    const reportTimer = window.setTimeout(async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/metrics/view", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "post", postId }),
        });
        if (res.ok && !cancelled) {
          setMetrics((await res.json()) as PostMetricsSnapshot);
        }
      } catch {
        // ignore network error
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(reportTimer);
    };
  }, [postId]);

  const handleToggleLike = async () => {
    if (likeBusy) return;
    setLikeBusy(true);
    const nextLiked = !(metrics?.liked ?? false);

    if (nextLiked) {
      setBursting(true);
      window.setTimeout(() => setBursting(false), 550);
    }

    try {
      const res = await fetch(
        `/api/metrics/posts/${encodeURIComponent(postId)}/like`,
        {
          method: nextLiked ? "PUT" : "DELETE",
        }
      );
      if (res.ok) {
        const data = (await res.json()) as PostMetricsSnapshot;
        setMetrics(data);
      }
    } finally {
      setLikeBusy(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url: shareUrl });
        return;
      }
    } catch {
      // 用户取消原生分享或不支持时退回复制链接
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const liked = metrics?.liked ?? false;
  const showLikesCount = Boolean(metrics && metrics.likes > 0);
  const showViewsCount = Boolean(metrics && metrics.views >= MIN_VISIBLE_VIEWS);

  return (
    <div className="editorial-surface mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-6 py-4 sm:px-7">
      <div className="flex flex-wrap items-center gap-4">
        <AnimeTooltip
          content={liked ? "再次点击可取消心动" : "点亮心动支持这篇文章"}
          hint={liked ? "已心动" : "+1"}
          side="top"
        >
          <button
            type="button"
            onClick={handleToggleLike}
            disabled={likeBusy}
            aria-pressed={liked}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors tabular-nums disabled:opacity-65",
              liked
                ? "border-accent bg-accent-soft text-accent"
                : "border-border-strong bg-surface text-ink-secondary hover:border-accent hover:text-accent"
            )}
          >
            <span className="relative inline-flex items-center justify-center">
              <Heart
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-300",
                  liked && "fill-current text-accent",
                  bursting && "scale-125"
                )}
                aria-hidden="true"
              />
              {bursting && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1.5 animate-ping rounded-full bg-accent/35"
                />
              )}
            </span>
            <span>{liked ? "已心动" : "心动"}</span>
            {showLikesCount && (
              <span className="font-mono text-[11px]">
                {metrics!.likes.toLocaleString("zh-CN")}
              </span>
            )}
          </button>
        </AnimeTooltip>

        {showViewsCount && (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>阅读 {metrics!.views.toLocaleString("zh-CN")} 次</span>
          </span>
        )}
      </div>

      <AnimeTooltip
        content={copiedLink ? "链接已复制到剪贴板" : "复制文章链接分享"}
        hint="分享"
        side="top"
      >
        <button
          type="button"
          onClick={handleShare}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors",
            copiedLink
              ? "border-accent bg-accent-soft text-accent"
              : "border-border-strong bg-surface text-ink-secondary hover:border-accent hover:text-accent"
          )}
        >
          {copiedLink ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>已复制链接</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>复制链接</span>
            </>
          )}
        </button>
      </AnimeTooltip>
    </div>
  );
}
