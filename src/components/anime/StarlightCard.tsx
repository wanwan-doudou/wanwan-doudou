"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface StarDot {
  top?: string;
  bottom?: string;
  left?: string;
  right?: string;
  size: number;
  delay: string;
  duration: string;
  tone: "sakura" | "white" | "lavender" | "gold";
}

const GLASS_STARS: readonly StarDot[] = [
  { top: "14px", right: "18px", size: 13, delay: "0s", duration: "2.8s", tone: "sakura" },
  { top: "30px", right: "42px", size: 8, delay: "0.9s", duration: "3.4s", tone: "lavender" },
  { top: "12px", right: "64px", size: 6, delay: "1.7s", duration: "2.5s", tone: "gold" },
  { bottom: "16px", left: "20px", size: 9, delay: "1.2s", duration: "3.6s", tone: "sakura" },
  { bottom: "32px", right: "26px", size: 7, delay: "2.1s", duration: "3.1s", tone: "lavender" },
];

const MEDIA_STARS: readonly StarDot[] = [
  { top: "12px", right: "14px", size: 13, delay: "0s", duration: "2.6s", tone: "white" },
  { top: "28px", right: "34px", size: 8, delay: "0.8s", duration: "3.2s", tone: "sakura" },
  { top: "11px", right: "50px", size: 6, delay: "1.6s", duration: "2.4s", tone: "gold" },
  { top: "16px", left: "16px", size: 9, delay: "1.1s", duration: "3.4s", tone: "white" },
  { bottom: "16px", right: "16px", size: 8, delay: "1.9s", duration: "2.9s", tone: "sakura" },
];

const TONE_COLOR: Record<StarDot["tone"], string> = {
  sakura: "#f47299",
  white: "#ffffff",
  lavender: "#a78bfa",
  gold: "#fcd34d",
};

interface StarlightSparklesProps {
  variant?: "glass" | "media";
  /** 默认仅在常态微闪、悬浮璀璨；设为 hoverOnly 时常态隐藏、悬浮点亮星群 */
  hoverOnly?: boolean;
  className?: string;
}

/**
 * GitHub 首页星辉灵感 + 日系二次元四角星芒装饰层：
 * 纯 SVG 凹面四角星 + GPU 合成层错落闪烁动画，替代生硬的直角取景角标。
 */
export function StarlightSparkles({
  variant = "glass",
  hoverOnly = false,
  className,
}: StarlightSparklesProps) {
  const stars = variant === "media" ? MEDIA_STARS : GLASS_STARS;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[inherit] transition-opacity duration-400",
        hoverOnly
          ? "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          : "opacity-55 group-hover:opacity-100 group-focus-within:opacity-100",
        className
      )}
    >
      {stars.map((star, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          width={star.size}
          height={star.size}
          fill={TONE_COLOR[star.tone]}
          className="anime-star-twinkle absolute"
          style={{
            top: star.top,
            bottom: star.bottom,
            left: star.left,
            right: star.right,
            animationDelay: star.delay,
            animationDuration: star.duration,
            filter:
              variant === "media"
                ? `drop-shadow(0 0 6px ${TONE_COLOR[star.tone]})`
                : `drop-shadow(0 0 5px color-mix(in srgb, ${TONE_COLOR[star.tone]} 75%, transparent))`,
          }}
        >
          <path d="M12 0C12.95 7.25 16.75 11.05 24 12C16.75 12.95 12.95 16.75 12 24C11.05 16.75 7.25 12.95 0 12C7.25 11.05 11.05 7.25 12 0Z" />
        </svg>
      ))}
    </span>
  );
}

interface StarlightCardProps {
  as?: "section" | "div" | "article" | "figure";
  variant?: "glass" | "media";
  hoverOnlyStars?: boolean;
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}

/**
 * GitHub Bento 光感卡片 + 日系星芒聚光容器：
 * - 通过 CSS 变量实时追踪光标（零 React 重渲染），在卡片表面与 1px 边缘投射柔和樱紫星光；
 * - 内置错落闪烁的四角星芒群与顶部星轨微光，悬浮时如银河折射般灵动。
 */
export function StarlightCard({
  as = "div",
  variant = "glass",
  hoverOnlyStars = false,
  ariaLabel,
  className,
  children,
}: StarlightCardProps) {
  const containerRef = useRef<HTMLElement>(null);

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--star-x", `${event.clientX - rect.left}px`);
    el.style.setProperty("--star-y", `${event.clientY - rect.top}px`);
  };

  const Tag = as;

  return (
    <Tag
      ref={containerRef as never}
      aria-label={ariaLabel}
      onPointerMove={handlePointerMove}
      className={cn(
        "starlight-card group relative overflow-hidden",
        variant === "glass" ? "starlight-card-glass" : "starlight-card-media",
        className
      )}
    >
      {/* 光标跟随星云柔光层（GitHub Bento 标志性局部打光） */}
      <span aria-hidden="true" className="starlight-spotlight" />
      {/* 光标跟随 1px 棱光边框高光层 */}
      <span aria-hidden="true" className="starlight-border-glow" />
      {/* 顶部细润星轨丝带 */}
      <span aria-hidden="true" className="anime-sparkle-line" />
      {/* 闪烁四角星芒群 */}
      <StarlightSparkles variant={variant} hoverOnly={hoverOnlyStars} />

      {children}
    </Tag>
  );
}
