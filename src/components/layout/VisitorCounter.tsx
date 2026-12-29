"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import type { SiteStatsSnapshot } from "@/lib/content/types";

const SESSION_KEY = "feimo-site-view-reported";

export function VisitorCounter() {
  const [stats, setStats] = useState<SiteStatsSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadAndReport = async () => {
      try {
        const alreadyReported = (() => {
          try {
            return window.sessionStorage.getItem(SESSION_KEY) === "1";
          } catch {
            return false;
          }
        })();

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

  if (!stats || typeof stats.totalViews !== "number") {
    return null;
  }

  return (
    <>
      <span
        aria-hidden="true"
        className="hidden h-3 w-px bg-border-strong/70 sm:inline-block"
      />
      <span
        aria-label={`累计访问 ${stats.totalViews} 次`}
        className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.04em] text-ink-muted tabular-nums"
      >
        <Eye className="h-3 w-3 text-accent/85" aria-hidden="true" />
        <span>
          访问量{" "}
          <strong className="font-semibold text-foreground">
            {stats.totalViews.toLocaleString("zh-CN")}
          </strong>
        </span>
      </span>
    </>
  );
}
