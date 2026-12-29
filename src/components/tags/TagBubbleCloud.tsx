"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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

function TagBubbleBadge({
  item,
  index,
  avatar,
  remoteExhausted,
  fallbackAvatar,
}: TagBubbleBadgeProps) {
  // 0: 高清样本图  1: 原图重试  2: 缩略图重试  3: 兜底头像
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);
  const [loaded, setLoaded] = useState(false);

  let activeSrc: string | null = null;
  if (avatar) {
    if (stage === 0) activeSrc = avatar.sampleUrl;
    else if (stage === 1) activeSrc = avatar.url;
    else if (stage === 2) activeSrc = avatar.thumbUrl;
    else activeSrc = fallbackAvatar;
  } else if (remoteExhausted) {
    activeSrc = fallbackAvatar;
  }

  const handleError = () => {
    if (!avatar) return;
    if (stage === 0 && avatar.url !== avatar.sampleUrl) {
      setStage(1);
    } else if (stage < 2 && avatar.thumbUrl && avatar.thumbUrl !== activeSrc) {
      setStage(2);
    } else if (stage < 3) {
      setStage(3);
    }
  };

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

                {activeSrc && (
                  /* oxlint-disable-next-line nextjs/no-img-element -- 在线高清二次元人像直链，需 no-referrer 避免代理损耗 */
                  <img
                    ref={(el) => {
                      if (el && el.complete && el.naturalWidth > 0 && !loaded) {
                        setLoaded(true);
                      }
                    }}
                    src={activeSrc}
                    alt={avatar ? `${item.name} · ${avatar.label}` : item.name}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    loading={index < 6 ? "eager" : "lazy"}
                    onLoad={() => setLoaded(true)}
                    onError={handleError}
                    className={`relative z-[1] h-full w-full object-cover object-[50%_20%] transition-[transform,opacity] duration-500 ease-out group-hover:scale-110 ${
                      loaded ? "opacity-100" : "opacity-0"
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
 * - 每次进入或刷新页面均向服务端富余缓冲池拉取全新一批高分彩绘二次元人像；
 * - 文章越多圆形越大（88px ~ 156px 平滑映射），同屏按序一对一分配，零重复。
 */
export function TagBubbleCloud({
  items,
  fallbackAvatar,
}: TagBubbleCloudProps) {
  const [pool, setPool] = useState<OnlineAnimeAvatar[]>([]);
  const [remoteExhausted, setRemoteExhausted] = useState(false);
  const fetchCount = Math.max(12, Math.min(36, items.length));

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/tag-avatars?count=${fetchCount}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return [] as OnlineAnimeAvatar[];
        const data = (await res.json()) as AnimeAvatarResponse;
        return (data.items ?? []).filter((item) =>
          Boolean(item.sampleUrl || item.url)
        );
      })
      .then((list) => {
        if (controller.signal.aborted) return;
        if (list.length > 0) {
          setPool(list);
        } else {
          setRemoteExhausted(true);
        }
      })
      .catch((err: unknown) => {
        if ((err as Error)?.name === "AbortError") return;
        setRemoteExhausted(true);
      });

    return () => controller.abort();
  }, [fetchCount]);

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
