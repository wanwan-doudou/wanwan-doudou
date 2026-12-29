/* oxlint-disable nextjs/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import type { TagBubbleItem } from "@/lib/content/tag-avatars";
import type {
  AnimeAvatarResponse,
  OnlineAnimeAvatar,
} from "@/lib/security/anime-avatars";
import { getTagHref } from "@/lib/content/urls";

interface TagBubbleCloudProps {
  items: TagBubbleItem[];
  /** 在线高质量图源临时全部不可用时的站内兜底头像 */
  fallbackAvatar: string;
}

interface TagBubbleBadgeProps {
  item: TagBubbleItem;
  index: number;
  avatar: OnlineAnimeAvatar | null;
  remoteExhausted: boolean;
  fallbackAvatar: string;
}

const CROSSFADE_MS = 700;
const AVATAR_LOAD_TIMEOUT_MS = 8000;

function preloadAvatarImage(url: string): Promise<boolean> {
  if (!url) return Promise.resolve(false);
  return new Promise((resolve) => {
    const img = new window.Image();
    let settled = false;
    const done = (ok: boolean, abort = false) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (abort) img.src = "";
      resolve(ok);
    };
    const timer = window.setTimeout(
      () => done(false, true),
      AVATAR_LOAD_TIMEOUT_MS
    );
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.onload = () => done(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => done(false);
    img.src = url;
  });
}

async function resolveReadyAvatarSrc(
  avatar: OnlineAnimeAvatar
): Promise<string | null> {
  const candidates = [avatar.sampleUrl, avatar.url, avatar.thumbUrl].filter(
    (u, idx, arr): u is string => Boolean(u) && arr.indexOf(u) === idx
  );
  for (const url of candidates) {
    if (await preloadAvatarImage(url)) {
      return url;
    }
  }
  return null;
}

function TagBubbleBadge({
  item,
  index,
  avatar,
  remoteExhausted,
  fallbackAvatar,
}: TagBubbleBadgeProps) {
  const [displayedSrc, setDisplayedSrc] = useState<string | null>(null);
  const [displayedLabel, setDisplayedLabel] = useState<string>(item.name);
  const [incomingSrc, setIncomingSrc] = useState<string | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(false);

  const displayedSrcRef = useRef<string | null>(null);
  useEffect(() => {
    displayedSrcRef.current = displayedSrc;
  }, [displayedSrc]);

  useEffect(() => {
    if (!avatar) {
      if (remoteExhausted && !displayedSrcRef.current) {
        setDisplayedSrc(fallbackAvatar);
        setDisplayedLabel(item.name);
      }
      return;
    }

    const current = displayedSrcRef.current;
    if (
      current &&
      (current === avatar.sampleUrl ||
        current === avatar.url ||
        current === avatar.thumbUrl)
    ) {
      return;
    }

    let cancelled = false;
    let raf1: number | null = null;
    let raf2: number | null = null;
    let commitTimer: number | null = null;

    void resolveReadyAvatarSrc(avatar).then((readySrc) => {
      if (cancelled) return;
      if (!readySrc) {
        if (!displayedSrcRef.current) {
          setDisplayedSrc(fallbackAvatar);
          setDisplayedLabel(item.name);
        }
        return;
      }

      const nextLabel = `${item.name} · ${avatar.label}`;

      // 首次加载直接显示；已有角色时在顶层与全站背景同步平滑交叉淡入
      if (!displayedSrcRef.current) {
        setDisplayedSrc(readySrc);
        setDisplayedLabel(nextLabel);
        setIncomingSrc(null);
        setIncomingVisible(false);
        return;
      }

      setIncomingSrc(readySrc);
      setIncomingVisible(false);
      raf1 = window.requestAnimationFrame(() => {
        raf1 = null;
        raf2 = window.requestAnimationFrame(() => {
          raf2 = null;
          if (!cancelled) {
            setIncomingVisible(true);
          }
        });
      });

      commitTimer = window.setTimeout(() => {
        commitTimer = null;
        if (cancelled) return;
        setDisplayedSrc(readySrc);
        setDisplayedLabel(nextLabel);
        setIncomingSrc(null);
        setIncomingVisible(false);
      }, CROSSFADE_MS);
    });

    return () => {
      cancelled = true;
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
      if (commitTimer !== null) window.clearTimeout(commitTimer);
    };
  }, [avatar, fallbackAvatar, item.name, remoteExhausted]);

  return (
    <div
      style={
        item.offsetY !== 0
          ? { transform: `translateY(${item.offsetY}px)` }
          : undefined
      }
    >
      <Link
        href={getTagHref(item.slug)}
        aria-label={`标签 ${item.name}，共 ${item.count} 篇文章`}
        className="group relative inline-flex select-none focus-visible:outline-none"
      >
        {/* 漂浮动画仅作用于内部视觉层，保持外层链接点击热区稳定 */}
        <div
          className="anime-tag-bubble-float relative inline-flex flex-col items-center"
          style={{
            animationDelay: `${item.floatDelaySec}s`,
            animationDuration: `${item.floatDurationSec}s`,
          }}
        >
          {/* 圆形二次元角色吧唧本体 */}
          <div
            className="relative"
            style={{ width: item.diameter, height: item.diameter }}
          >
            {/* 悬浮时外圈绽放的樱绯霞紫柔和光环 */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-2.5 rounded-full bg-[radial-gradient(circle,rgba(240,124,154,0.44)_0%,rgba(167,139,250,0.22)_48%,transparent_72%)] opacity-0 blur-md transition-opacity duration-400 group-hover:opacity-100 group-focus-visible:opacity-100"
            />

            {/* 极细外环星轨装饰圈 */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1.5 rounded-full border border-dashed border-white/35 opacity-0 transition-all duration-500 ease-out group-hover:rotate-45 group-hover:border-[#ff9fb8]/75 group-hover:opacity-100"
            />

            {/* 双层渐变高光吧唧金属/水晶外框 */}
            <div className="relative h-full w-full rounded-full bg-gradient-to-br from-white/90 via-[#ffd6e1]/80 to-[#c4b5fd]/80 p-[3px] shadow-[0_14px_34px_-10px_rgba(10,12,24,0.68),0_0_22px_-8px_rgba(240,124,154,0.4)] transition-all duration-400 ease-out group-hover:scale-[1.07] group-hover:from-[#ff8fab] group-hover:via-white group-hover:to-[#a78bfa] group-hover:shadow-[0_20px_42px_-10px_rgba(240,124,154,0.62),0_0_30px_-4px_rgba(167,139,250,0.42)] group-focus-visible:ring-2 group-focus-visible:ring-[#ff8fab]">
              {/* 二次元角色圆形视窗（object-[50%_20%] 精准框出高分彩绘人像面容） */}
              <div className="relative h-full w-full overflow-hidden rounded-full bg-gradient-to-br from-[#2a1f36] via-[#382745] to-[#1f2235] ring-1 ring-black/25">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(240,124,154,0.34),transparent_60%),radial-gradient(circle_at_75%_80%,rgba(167,139,250,0.28),transparent_58%)]"
                />

                {displayedSrc && (
                  <img
                    src={displayedSrc}
                    alt={displayedLabel}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    loading={index < 6 ? "eager" : "lazy"}
                    className="relative z-[1] h-full w-full object-cover object-[50%_20%] transition-transform duration-500 ease-out group-hover:scale-110"
                  />
                )}

                {incomingSrc && (
                  <img
                    src={incomingSrc}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    decoding="async"
                    className={`pointer-events-none absolute inset-0 z-[2] h-full w-full object-cover object-[50%_20%] transition-[opacity,transform] duration-700 ease-in-out group-hover:scale-110 ${
                      incomingVisible ? "opacity-100" : "opacity-0"
                    }`}
                  />
                )}

                {/* 吧唧曲面轻反光高光 */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 rounded-full bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.34)_0%,rgba(255,255,255,0.05)_36%,transparent_58%)]"
                />

                {/* 悬浮斜向玻璃扫光 */}
                <span aria-hidden="true" className="anime-sheen" />
              </div>
            </div>

            {/* 右上角星芒或篇数角标（仅多篇文章时显示数字，保持冷启动清爽） */}
            {item.count >= 2 ? (
              <span
                aria-hidden="true"
                className="absolute right-0.5 top-0.5 z-20 inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-white/45 bg-[#d95375]/92 px-1.5 font-mono text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(217,83,117,0.55)] backdrop-blur-sm tabular-nums transition-transform duration-300 group-hover:scale-110"
              >
                {item.count}
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-1 top-1 z-20 text-xs text-[#ffd6e1] opacity-0 drop-shadow-[0_0_8px_rgba(240,124,154,0.9)] transition-all duration-300 group-hover:scale-125 group-hover:opacity-100"
              >
                ✦
              </span>
            )}
          </div>

          {/* 压在圆圈底缘的日系角色名牌胶囊：完全不遮挡角色五官 */}
          <span className="relative z-20 -mt-3.5 inline-flex max-w-[168px] items-center gap-1 rounded-full border border-white/30 bg-black/58 px-3.5 py-1 text-xs font-medium tracking-[0.06em] text-white shadow-[0_8px_20px_-6px_rgba(0,0,0,0.68)] backdrop-blur-md transition-all duration-300 ease-out group-hover:-translate-y-0.5 group-hover:border-[#ff9fb8]/90 group-hover:bg-[#d95375]/88 group-hover:shadow-[0_10px_24px_-6px_rgba(217,83,117,0.65)] sm:text-[13px]">
            <span
              aria-hidden="true"
              className="font-mono text-[11px] text-[#ff9fb8] transition-colors duration-250 group-hover:text-white"
            >
              #
            </span>
            <span className="truncate">{item.name}</span>
          </span>
        </div>
      </Link>
    </div>
  );
}

/**
 * 全在线动态二次元角色徽章气泡云（零本地存图）：
 * - 每次进入或刷新页面均拉取全新一批高分彩绘二次元人像，文章越多圆形越大（88px ~ 156px）；
 * - 开启设置中的「封面与吧唧同步轮换」时，与全站背景壁纸严格同步在同一拍零延迟交叉淡换。
 */
export function TagBubbleCloud({
  items,
  fallbackAvatar,
}: TagBubbleCloudProps) {
  const { autoRotateCovers, coverSyncTick } = usePreferences();
  const [pool, setPool] = useState<OnlineAnimeAvatar[]>([]);
  const [remoteExhausted, setRemoteExhausted] = useState(false);
  const fetchCount = Math.max(12, Math.min(36, items.length));

  const nextPoolRef = useRef<OnlineAnimeAvatar[] | null>(null);
  const prewarmingRef = useRef(false);
  const lastSyncTickRef = useRef(coverSyncTick);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchAvatarBatch = useCallback(
    async (signal?: AbortSignal): Promise<OnlineAnimeAvatar[]> => {
      try {
        const res = await fetch(`/api/tag-avatars?count=${fetchCount}`, {
          cache: "no-store",
          signal,
        });
        if (!res.ok) return [];
        const data = (await res.json()) as AnimeAvatarResponse;
        return (data.items ?? []).filter((item) =>
          Boolean(item.sampleUrl || item.url)
        );
      } catch {
        return [];
      }
    },
    [fetchCount]
  );

  // 后台提前预热下一批角色头像并预解码前几张，保证背景切图瞬间吧唧零延迟同步淡入
  const prewarmNextPool = useCallback(() => {
    if (nextPoolRef.current || prewarmingRef.current) return;
    prewarmingRef.current = true;
    void fetchAvatarBatch()
      .then((list) => {
        if (!mountedRef.current || list.length === 0) return;
        nextPoolRef.current = list;
        for (const avatar of list.slice(0, Math.min(items.length, 8))) {
          void preloadAvatarImage(avatar.sampleUrl || avatar.url);
        }
      })
      .finally(() => {
        prewarmingRef.current = false;
      });
  }, [fetchAvatarBatch, items.length]);

  // 首次进入页面立即拉取一批高分角色头像
  useEffect(() => {
    const controller = new AbortController();
    void fetchAvatarBatch(controller.signal).then((list) => {
      if (controller.signal.aborted) return;
      if (list.length > 0) {
        setPool(list);
        setRemoteExhausted(false);
      } else {
        setRemoteExhausted(true);
      }
    });
    return () => controller.abort();
  }, [fetchAvatarBatch]);

  // 开启同步轮换时预热下一批；每当背景切图递增 coverSyncTick 时严格同步换新角色
  useEffect(() => {
    if (!autoRotateCovers) {
      lastSyncTickRef.current = coverSyncTick;
      return;
    }

    prewarmNextPool();

    if (coverSyncTick <= lastSyncTickRef.current) return;
    lastSyncTickRef.current = coverSyncTick;

    if (nextPoolRef.current && nextPoolRef.current.length > 0) {
      const next = nextPoolRef.current;
      nextPoolRef.current = null;
      setPool(next);
      setRemoteExhausted(false);
      prewarmNextPool();
      return;
    }

    void fetchAvatarBatch().then((list) => {
      if (!mountedRef.current || list.length === 0) return;
      setPool(list);
      setRemoteExhausted(false);
      prewarmNextPool();
    });
  }, [autoRotateCovers, coverSyncTick, fetchAvatarBatch, prewarmNextPool]);

  return (
    <div className="flex flex-wrap items-center gap-x-9 gap-y-10 pt-3 sm:gap-x-12 sm:gap-y-12">
      {items.map((item, index) => (
        <TagBubbleBadge
          key={item.slug}
          item={item}
          index={index}
          avatar={pool.length > 0 ? (pool[index % pool.length] ?? null) : null}
          remoteExhausted={remoteExhausted}
          fallbackAvatar={fallbackAvatar}
        />
      ))}
    </div>
  );
}
