"use client";

import { useEffect, useState } from "react";
import type { SiteStatsSnapshot } from "@/lib/content/types";

const SESSION_KEY = "feimo-site-view-reported";

const MIN_VISIBLE_VIEWS = 100;

export function VisitorCounter() {
  const [stats, setStats] = useState<SiteStatsSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadAndReport = async () => {
      try {
        const alreadyReported =
          typeof window !== "undefined" &&
          window.sessionStorage.getItem(SESSION_KEY) === "1";

        if (!alreadyReported) {
          const postRes = await fetch("/api/metrics/view", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scope: "site" }),
          });
          if (postRes.ok) {
            try {
              window.sessionStorage.setItem(SESSION_KEY, "1");
            } catch {
              // ignore storage errors
            }
            const data = (await postRes.json()) as SiteStatsSnapshot;
            if (!cancelled) setStats(data);
            return;
          }
        }

        const res = await fetch("/api/visitor-count", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as SiteStatsSnapshot;
        if (!cancelled) {
          setStats(data);
        }
      } catch {
        // 统计接口不可用时保持静默占位，不阻断页面阅读
      }
    };

    void loadAndReport();
    return () => {
      cancelled = true;
    };
  }, []);

  // 冷启动阶段保留静默访问上报，但前台达到一定体量后再展示累计阅读
  if (!stats || stats.totalViews < MIN_VISIBLE_VIEWS) {
    return null;
  }

  return (
    <div className="pt-1">
      <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.06em] text-ink-muted tabular-nums">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-accent/80"
        />
        <span>
          累计阅读{" "}
          <strong className="font-medium text-ink-secondary">
            {stats.totalViews.toLocaleString("zh-CN")}
          </strong>
        </span>
      </span>
    </div>
  );
}
