"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import type { PostMetricsSnapshot } from "@/lib/content/types";

interface PostViewCounterProps {
  postId: string;
  showLeadingDot?: boolean;
}

/**
 * 文章页单篇实时阅读量组件：
 * - 首帧通过只读接口获取当前阅读数，停留 800ms 且页面可见时上报一次会话去重阅读；
 * - 服务端同步按访客 Cookie 与时间桶去重（Upstash Redis 持久化），防止刷新刷量。
 */
export function PostViewCounter({
  postId,
  showLeadingDot = true,
}: PostViewCounterProps) {
  const [views, setViews] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sessionKey = `aijiang-post-view:${postId}`;

    const loadCurrent = async () => {
      try {
        const res = await fetch(
          `/api/metrics/posts/${encodeURIComponent(postId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as PostMetricsSnapshot;
        if (!cancelled && typeof data.views === "number") {
          setViews(data.views);
        }
      } catch {
        // 统计接口不可用时保持静默，不影响正文阅读
      }
    };

    void loadCurrent();

    const alreadyReported = (() => {
      try {
        return window.sessionStorage.getItem(sessionKey) === "1";
      } catch {
        return false;
      }
    })();

    let reportTimer: number | null = null;
    if (!alreadyReported) {
      reportTimer = window.setTimeout(async () => {
        if (cancelled || document.visibilityState === "hidden") return;
        try {
          const res = await fetch("/api/metrics/view", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scope: "post", postId }),
          });
          if (!res.ok) return;
          try {
            window.sessionStorage.setItem(sessionKey, "1");
          } catch {
            // ignore storage errors
          }
          const data = (await res.json()) as PostMetricsSnapshot;
          if (!cancelled && typeof data.views === "number") {
            setViews(data.views);
          }
        } catch {
          // ignore network errors
        }
      }, 800);
    }

    return () => {
      cancelled = true;
      if (reportTimer !== null) {
        window.clearTimeout(reportTimer);
      }
    };
  }, [postId]);

  if (views === null) {
    return null;
  }

  return (
    <>
      {showLeadingDot && (
        <span aria-hidden="true" className="text-white/45 select-none">
          ·
        </span>
      )}
      <span
        aria-label={`本文阅读 ${views} 次`}
        className="inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.03em] text-white/90 [text-shadow:0_1px_10px_rgba(0,0,0,0.65)] tabular-nums"
      >
        <Eye className="h-3.5 w-3.5 text-[#ff9fb8]" aria-hidden="true" />
        <span>阅读 {views.toLocaleString("zh-CN")} 次</span>
      </span>
    </>
  );
}
