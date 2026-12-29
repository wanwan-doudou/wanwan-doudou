/* oxlint-disable nextjs/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import type { WallpaperItem, WallpaperResponse } from "@/lib/content/types";
import { AnimeTooltip } from "@/components/anime/AnimeTooltip";
import { StarlightCard } from "@/components/anime/StarlightCard";
import { cn } from "@/lib/utils";

const GALLERY_BATCH_SIZE = 9;
const REFRESH_COOLDOWN_MS = 350;

export function WallpaperGalleryClient() {
  const [items, setItems] = useState<WallpaperItem[]>([]);
  const [brokenUrls, setBrokenUrls] = useState<Set<string>>(() => new Set());
  const [failedThumbUrls, setFailedThumbUrls] = useState<Set<string>>(
    () => new Set()
  );
  const [loadedSrcs, setLoadedSrcs] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [lightboxLoadedUrl, setLightboxLoadedUrl] = useState<string | null>(null);

  const lastRefreshAtRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const markSrcLoaded = useCallback((src: string) => {
    setLoadedSrcs((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  }, []);

  const applyBatchResponse = useCallback(
    (data: WallpaperResponse, append: boolean) => {
      setDegraded(Boolean(data.degraded));
      if (!append) {
        const keepSrcs = new Set<string>();
        for (const item of data.items) {
          keepSrcs.add(item.url);
          if (item.thumbUrl) keepSrcs.add(item.thumbUrl);
        }
        setLoadedSrcs((prev) => {
          const next = new Set<string>();
          for (const src of prev) {
            if (keepSrcs.has(src)) next.add(src);
          }
          return next;
        });
      }
      setItems((prev) => {
        if (!append) return data.items;
        const existing = new Set(prev.map((p) => p.url));
        const merged = [...prev];
        for (const item of data.items) {
          if (!existing.has(item.url)) {
            existing.add(item.url);
            merged.push(item);
          }
        }
        return merged.slice(0, siteConfig.wallpaper.maxGalleryItems);
      });
    },
    []
  );

  // 每次进入壁纸画廊均带 refresh=1 从服务端富余缓冲池毫秒级切出全新一批 2K+ 画作
  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        const res = await fetch(
          `/api/wallpaper?count=${GALLERY_BATCH_SIZE}&category=all&refresh=1`,
          { cache: "no-store", signal: controller.signal }
        );
        if (!res.ok) throw new Error("API failed");
        const data = (await res.json()) as WallpaperResponse;
        if (!controller.signal.aborted) {
          applyBatchResponse(data, false);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setDegraded(true);
        setItems([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [applyBatchResponse]);

  const handleRefresh = useCallback(async () => {
    const now = Date.now();
    if (refreshing || loading || now - lastRefreshAtRef.current < REFRESH_COOLDOWN_MS) {
      return;
    }
    lastRefreshAtRef.current = now;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRefreshing(true);
    setActiveIndex(null);

    try {
      const res = await fetch(
        `/api/wallpaper?count=${GALLERY_BATCH_SIZE}&category=all&refresh=1`,
        { cache: "no-store", signal: controller.signal }
      );
      if (!res.ok) throw new Error("API failed");
      const data = (await res.json()) as WallpaperResponse;
      if (!controller.signal.aborted) {
        applyBatchResponse(data, false);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      setDegraded(true);
    } finally {
      if (!controller.signal.aborted) {
        setRefreshing(false);
        setLoading(false);
      }
    }
  }, [applyBatchResponse, loading, refreshing]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || refreshing || loading) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/wallpaper?count=${GALLERY_BATCH_SIZE}&category=all&refresh=1`,
        { cache: "no-store" }
      );
      if (!res.ok) throw new Error("API failed");
      const data = (await res.json()) as WallpaperResponse;
      applyBatchResponse(data, true);
    } catch {
      setDegraded(true);
    } finally {
      setLoadingMore(false);
    }
  }, [applyBatchResponse, loading, loadingMore, refreshing]);

  const displayedItems = items.filter((item) => !brokenUrls.has(item.url));

  const selectedItem =
    activeIndex !== null ? displayedItems[activeIndex] ?? null : null;
  const isLightboxFullReady = Boolean(
    selectedItem && lightboxLoadedUrl === selectedItem.url
  );
  const selectedPreviewSrc =
    selectedItem?.thumbUrl &&
    selectedItem.thumbUrl !== selectedItem.url &&
    !failedThumbUrls.has(selectedItem.thumbUrl)
      ? selectedItem.thumbUrl
      : null;

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveIndex(null);
      } else if (event.key === "ArrowRight" && displayedItems.length > 0) {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % displayedItems.length
        );
      } else if (event.key === "ArrowLeft" && displayedItems.length > 0) {
        setActiveIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + displayedItems.length) % displayedItems.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, displayedItems.length]);

  return (
    <div className="space-y-6">
      {/* 极简日系二次元单动作区：仅保留一枚精致「刷新」按钮 */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          disabled={loading || refreshing}
          onClick={() => void handleRefresh()}
          aria-label="刷新 2K 以上二次元壁纸"
          className="editorial-surface group inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-medium tracking-[0.14em] text-foreground transition-all duration-300 ease-out hover:-translate-y-0.5 hover:!border-[var(--accent)]/55 hover:text-[var(--accent)] hover:shadow-[0_10px_28px_-10px_color-mix(in_srgb,var(--accent)_38%,transparent)] active:translate-y-0 disabled:pointer-events-none disabled:opacity-55"
        >
          <RefreshCw
            className={cn(
              "h-3.5 w-3.5 text-[var(--accent)] transition-transform duration-500 ease-out",
              refreshing
                ? "animate-spin"
                : "group-hover:rotate-180"
            )}
          />
          <span>{refreshing ? "刷新中…" : "刷新"}</span>
        </button>
      </div>

      {/* 画源降级轻提示 */}
      {degraded && (
        <div className="editorial-surface rounded-xl px-4 py-3">
          <p className="border-l-2 border-accent pl-3 text-xs leading-relaxed text-ink-secondary">
            部分画源暂不可达，已自动由其余可用 2K+ 画源补齐，可随时点击「刷新」重试。
          </p>
        </div>
      )}

      {/* 纯画面 16:9 CG 展框网格（3×3 整齐满排） */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: GALLERY_BATCH_SIZE }).map((_, i) => (
            <div
              key={i}
              className="editorial-surface aspect-video overflow-hidden rounded-xl"
            >
              <div className="h-full w-full animate-pulse bg-surface-subtle/60" />
            </div>
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="editorial-surface rounded-xl px-6 py-16 text-center">
          <ImageIcon className="mx-auto h-7 w-7 text-ink-muted" />
          <p className="mt-4 text-sm font-medium text-foreground">
            当前暂无可展示的 2K+ 二次元画作
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">
            点击下方按钮重新拉取新一轮 2K/4K 横屏二次元画作。
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-4 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              刷新重试
            </button>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-6 transition-opacity duration-300 sm:grid-cols-2 lg:grid-cols-3",
            refreshing && "opacity-65"
          )}
        >
          {displayedItems.map((item, idx) => {
            const usingThumb = Boolean(
              item.thumbUrl &&
                item.thumbUrl !== item.url &&
                !failedThumbUrls.has(item.thumbUrl)
            );
            const gridImgSrc =
              usingThumb && item.thumbUrl ? item.thumbUrl : item.url;
            const altText = item.credit ?? item.title;
            const isLoaded = loadedSrcs.has(gridImgSrc);
            const isPriority = idx < 3;

            return (
              <StarlightCard
                key={`${item.id}-${idx}`}
                as="figure"
                variant="media"
                hoverOnlyStars
                className="editorial-surface aspect-video rounded-xl bg-surface-subtle transition-all duration-300 ease-out will-change-transform hover:-translate-y-1.5 hover:!border-[var(--accent)]/45 hover:shadow-[0_18px_40px_-14px_color-mix(in_srgb,var(--accent)_32%,transparent),0_0_0_1px_color-mix(in_srgb,var(--accent)_16%,transparent)]"
              >
                {/* 平滑骨架屏底衬（图片就绪后自动淡出） */}
                {!isLoaded && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-br from-surface-subtle via-surface/35 to-surface-subtle"
                  />
                )}

                {/* 整张纯画面点击直接打开全屏剧场灯箱 */}
                <button
                  type="button"
                  aria-label={`全屏鉴赏 ${altText}`}
                  onClick={() => setActiveIndex(idx)}
                  className="block h-full w-full cursor-zoom-in"
                >
                  <img
                    ref={(node) => {
                      if (node?.complete && node.naturalWidth > 0) {
                        markSrcLoaded(gridImgSrc);
                      }
                    }}
                    src={gridImgSrc}
                    alt={altText}
                    loading={isPriority ? "eager" : "lazy"}
                    fetchPriority={isPriority ? "high" : "auto"}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onLoad={() => markSrcLoaded(gridImgSrc)}
                    onError={() => {
                      if (usingThumb && item.thumbUrl) {
                        const badThumb = item.thumbUrl;
                        setFailedThumbUrls((prev) => {
                          const next = new Set(prev);
                          next.add(badThumb);
                          return next;
                        });
                        return;
                      }
                      setBrokenUrls((prev) => {
                        const next = new Set(prev);
                        next.add(item.url);
                        return next;
                      });
                    }}
                    className={cn(
                      "h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.045]",
                      isLoaded ? "opacity-100" : "opacity-0"
                    )}
                  />
                </button>

                {/* 极轻边缘光影衬托（仅悬浮时微显，衬托星芒微光而不遮挡画作） */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/22 via-transparent to-black/10 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
              </StarlightCard>
            );
          })}
        </div>
      )}

      {/* 加载更多（追加 9 张 2K+ 画作） */}
      {items.length > 0 && items.length < siteConfig.wallpaper.maxGalleryItems && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            disabled={loadingMore || refreshing}
            onClick={() => void handleLoadMore()}
            className="editorial-surface inline-flex items-center gap-2 rounded-full px-7 py-2.5 text-xs font-medium tracking-[0.12em] text-foreground transition-all duration-300 hover:-translate-y-0.5 hover:!border-[var(--accent)]/55 hover:text-[var(--accent)] hover:shadow-[0_10px_28px_-10px_color-mix(in_srgb,var(--accent)_32%,transparent)] disabled:opacity-45"
          >
            {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{loadingMore ? "加载中…" : "加载更多画作"}</span>
          </button>
        </div>
      )}

      {/* 纯净全屏剧场 Lightbox（Portal z-[60]，缩略图秒显 + 2K/4K 原画平滑淡入） */}
      {selectedItem &&
        activeIndex !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <dialog
            open
            aria-modal="true"
            aria-label="壁纸全屏鉴赏"
            className="fixed inset-0 z-[60] m-0 flex h-full max-h-none w-full max-w-none items-center justify-center border-0 bg-[#08090d]/95 p-4 backdrop-blur-sm"
          >
            <button
              type="button"
              aria-label="关闭全屏鉴赏"
              className="fixed inset-0 cursor-zoom-out"
              onClick={() => setActiveIndex(null)}
            />

            <div className="relative z-10 flex max-w-6xl flex-col items-center gap-4">
              <div className="flex w-full items-center justify-between gap-4 px-1 text-xs text-white/75">
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-white">
                    {String(activeIndex + 1).padStart(2, "0")} /{" "}
                    {String(displayedItems.length).padStart(2, "0")}
                  </span>
                  <span className="hidden text-white/40 sm:inline">
                    ← → 切换 · ESC 退出
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveIndex(null)}
                  aria-label="关闭"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85 transition-colors hover:border-white/35 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>关闭</span>
                </button>
              </div>

              <div className="flex items-center gap-2 sm:gap-4">
                <AnimeTooltip content="上一张" hint="←" side="top">
                  <button
                    type="button"
                    aria-label="上一张壁纸"
                    onClick={() =>
                      setActiveIndex(
                        (activeIndex - 1 + displayedItems.length) %
                          displayedItems.length
                      )
                    }
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/85 transition-colors hover:border-white/40 hover:text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                </AnimeTooltip>

                {/* 缩略图秒显 + 2K/4K 原画平滑淡入容器（零黑屏等待） */}
                <div className="relative flex max-h-[82vh] max-w-[78vw] items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-black/40 shadow-2xl sm:max-w-[84vw]">
                  {selectedPreviewSrc && !isLightboxFullReady && (
                    <img
                      src={selectedPreviewSrc}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="max-h-[82vh] w-auto max-w-[78vw] object-contain opacity-95 sm:max-w-[84vw]"
                    />
                  )}

                  <img
                    key={selectedItem.url}
                    ref={(node) => {
                      if (node?.complete && node.naturalWidth > 0) {
                        setLightboxLoadedUrl(selectedItem.url);
                      }
                    }}
                    src={selectedItem.url}
                    alt={selectedItem.credit ?? selectedItem.title}
                    decoding="async"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    onLoad={() => setLightboxLoadedUrl(selectedItem.url)}
                    className={cn(
                      "max-h-[82vh] w-auto max-w-[78vw] object-contain transition-opacity duration-300 sm:max-w-[84vw]",
                      selectedPreviewSrc && !isLightboxFullReady
                        ? "absolute inset-0 m-auto opacity-0"
                        : "relative opacity-100"
                    )}
                  />

                  {!isLightboxFullReady && (
                    <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[10px] tracking-wider text-white/85 backdrop-blur-xs">
                      <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />
                      加载原画中…
                    </span>
                  )}
                </div>

                <AnimeTooltip content="下一张" hint="→" side="top">
                  <button
                    type="button"
                    aria-label="下一张壁纸"
                    onClick={() =>
                      setActiveIndex((activeIndex + 1) % displayedItems.length)
                    }
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/85 transition-colors hover:border-white/40 hover:text-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </AnimeTooltip>
              </div>
            </div>
          </dialog>,
          document.body
        )}
    </div>
  );
}
