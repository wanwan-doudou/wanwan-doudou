"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { AnimeTooltip } from "@/components/anime/AnimeTooltip";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { cn } from "@/lib/utils";

const RING_RADIUS = 18;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BackToTop() {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { sakanaEnabled } = usePreferences();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const scrollTop = window.scrollY;
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        setVisible(scrollTop > 360);
        setProgress(Math.min(1, Math.max(0, scrollTop / maxScroll)));
        ticking = false;
      });
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  // 桌面端开启石蒜看板娘时上移停靠，与右下角看板娘保持安全间距无重叠
  const avoidSakana = isDesktop && sakanaEnabled;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <AnimeTooltip content="回到顶部" side="top">
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="回到页面顶部"
        className={cn(
          "fixed right-6 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface/95 text-ink-secondary shadow-[var(--shadow-soft)] backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-accent hover:text-accent",
          avoidSakana ? "bottom-[17rem]" : "bottom-6"
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 44 44"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        >
          <circle
            cx="22"
            cy="22"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.1"
            strokeWidth="1.5"
          />
          <circle
            cx="22"
            cy="22"
            r={RING_RADIUS}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <ArrowUp className="relative z-10 h-4 w-4" />
      </button>
    </AnimeTooltip>
  );
}
