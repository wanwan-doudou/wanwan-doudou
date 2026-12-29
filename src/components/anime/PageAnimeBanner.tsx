"use client";

import type { ReactNode } from "react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { cn } from "@/lib/utils";

export interface PageAnimeBannerProps {
  /** 保留可选签名以兼容外部调用方，前台不展示偏后台感的纯英文眉标 */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** 兼容别名：未传或为空白字符串时不渲染副标题与左侧樱绯竖线 */
  description?: string;
  verticalLabel?: string;
  meta?: ReactNode;
  height?: "compact" | "full";
  children?: ReactNode;
}

/**
 * 全站共享日系画册通透全景标题区：
 * - 透出全局 AtmosphereCanvas 高清二次元画境，保留足够的顶部高度与暗色羽化确保透明顶栏白字清晰可读；
 * - 保留右侧优雅的日系竖排氛围装饰语，移除重复壁纸控制条与第三方接口商名称。
 */
export function PageAnimeBanner({
  title,
  subtitle,
  description,
  verticalLabel,
  meta,
  height = "compact",
  children,
}: PageAnimeBannerProps): ReactNode {
  const { atmosphereEnabled } = usePreferences();
  const resolvedSubtitle = (subtitle ?? description)?.trim() || undefined;
  const hasSecondaryContent = Boolean(resolvedSubtitle || meta || children);

  return (
    <section
      aria-label={title}
      className={cn(
        "relative w-full text-white",
        height === "full"
          ? "flex min-h-[100svh] flex-col justify-end"
          : hasSecondaryContent
            ? "pt-28 pb-10 sm:pt-32 sm:pb-12"
            : "pt-28 pb-8 sm:pt-32 sm:pb-9",
        !atmosphereEnabled && height === "full" && "bg-[#12151f]"
      )}
    >
      {/* 柔和可读顶部暗影羽化：保障透明顶栏白字在明暗双主题与纯色模式下均清晰可读 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            height === "full"
              ? "linear-gradient(180deg, rgba(10, 12, 18, 0.34) 0%, rgba(10, 12, 18, 0.08) 40%, rgba(10, 12, 18, 0.66) 100%)"
              : atmosphereEnabled
                ? "linear-gradient(180deg, rgba(10, 12, 18, 0.5) 0%, rgba(10, 12, 18, 0.34) 64%, rgba(10, 12, 18, 0) 100%)"
                : "linear-gradient(180deg, rgba(15, 18, 28, 0.78) 0%, rgba(15, 18, 28, 0.58) 68%, rgba(15, 18, 28, 0) 100%)",
        }}
      />

      {/* 右侧边缘日系竖排氛围装饰微标 */}
      {verticalLabel && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-7 top-1/2 z-10 hidden -translate-y-1/2 flex-col items-center gap-4 lg:flex"
        >
          <span className="writing-vertical text-[11px] tracking-[0.28em] text-white/75 [text-shadow:0_1px_10px_rgba(0,0,0,0.45)]">
            {verticalLabel}
          </span>
          <span className="h-12 w-px bg-white/35" />
        </div>
      )}

      {/* 主排印内容区（与全站 Header / 内容区统一 max-w-6xl px-6 sm:px-8 严格左对齐） */}
      <div
        className={cn(
          "relative z-10 mx-auto flex w-full max-w-6xl flex-col justify-end px-6 sm:px-8",
          height === "full" && "flex-1 pb-14 pt-28 sm:pb-20 sm:pt-32"
        )}
      >
        <div className="min-w-0 max-w-2xl space-y-3">
          <span
            aria-hidden="true"
            className="block h-[2px] w-7 bg-accent/90"
          />

          <h1 className="text-3xl font-semibold tracking-[0.12em] text-white [text-shadow:0_2px_20px_rgba(0,0,0,0.52)] sm:text-4xl">
            {title}
          </h1>

          {resolvedSubtitle && (
            <p className="border-l-2 border-accent pl-3.5 text-sm leading-relaxed tracking-[0.06em] text-white/92 [text-shadow:0_1px_14px_rgba(0,0,0,0.5)] sm:text-[15px]">
              {resolvedSubtitle}
            </p>
          )}

          {meta && (
            <div className="pt-0.5 text-xs tracking-[0.06em] text-white/82 [text-shadow:0_1px_10px_rgba(0,0,0,0.48)]">
              {meta}
            </div>
          )}

          {children && <div className="pt-2">{children}</div>}
        </div>
      </div>
    </section>
  );
}
