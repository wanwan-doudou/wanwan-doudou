"use client";

import { useEffect, useState } from "react";
import type { WallpaperItem, WallpaperResponse } from "@/lib/content/types";

interface PostAnimeCoverProps {
  postKey: string;
  index?: number;
  alt: string;
}

interface CoverCandidate {
  thumbUrl: string;
  url: string;
}

let currentBatchCovers: CoverCandidate[] | null = null;
let inflightRequest: Promise<CoverCandidate[]> | null = null;
let activeCoverMounts = 0;
let batchGeneration = 0;
let batchResetTimer: ReturnType<typeof setTimeout> | null = null;

// 离开文章列表页超过 80ms 后清空当前批次（既避开开发模式 StrictMode 瞬时双挂载，又保证每次回首页/标签页都换全新一批封面）
const BATCH_RESET_DELAY_MS = 80;

function fetchBatchCovers(): Promise<CoverCandidate[]> {
  if (currentBatchCovers && currentBatchCovers.length > 0) {
    return Promise.resolve(currentBatchCovers);
  }
  if (inflightRequest) return inflightRequest;

  const requestGen = batchGeneration;

  // 同屏所有文章卡片共享同一份 refresh=1 请求，1 次拉取 12 张 2K+ 富余池封面，保证每次进页换新且同页 3×3 零撞图
  const request = fetch("/api/wallpaper?count=12&category=all&refresh=1", {
    cache: "no-store",
  })
    .then(async (res) => {
      if (!res.ok) return [] as CoverCandidate[];
      const data = (await res.json()) as WallpaperResponse;
      const items = (data.items ?? [])
        .filter((item: WallpaperItem) => Boolean(item.url))
        .map((item) => ({
          thumbUrl: item.thumbUrl || item.url,
          url: item.url,
        }));
      if (
        items.length > 0 &&
        activeCoverMounts > 0 &&
        requestGen === batchGeneration
      ) {
        currentBatchCovers = items;
      }
      return items;
    })
    .catch(() => [] as CoverCandidate[])
    .finally(() => {
      if (inflightRequest === request) {
        inflightRequest = null;
      }
    });

  inflightRequest = request;
  return request;
}

/**
 * 无专属封面文章的二次元画报封面：
 * - 每次进入首页或标签列表页均从服务端富余池切出全新一批封面，同屏多卡共享单次请求且按顺序槽位零撞图；
 * - 停留在当前页浏览期间保持稳定，不随 10 秒背景轮播闪烁。
 */
export function PostAnimeCover({
  index = 0,
  alt,
}: PostAnimeCoverProps) {
  const [candidate, setCandidate] = useState<CoverCandidate | null>(() => {
    if (
      activeCoverMounts > 0 &&
      currentBatchCovers &&
      currentBatchCovers.length > 0
    ) {
      const pick = (index + 2) % currentBatchCovers.length;
      return currentBatchCovers[pick] ?? null;
    }
    return null;
  });
  const [src, setSrc] = useState<string | null>(
    () => candidate?.thumbUrl ?? null
  );
  const [loaded, setLoaded] = useState(false);

  // 维护当前列表页存活卡片计数：所有卡片均卸载并离开超过 80ms 后重置批次，下次进页自动换新
  useEffect(() => {
    if (batchResetTimer !== null) {
      clearTimeout(batchResetTimer);
      batchResetTimer = null;
    }
    activeCoverMounts += 1;

    return () => {
      activeCoverMounts = Math.max(0, activeCoverMounts - 1);
      if (activeCoverMounts === 0) {
        batchResetTimer = setTimeout(() => {
          batchResetTimer = null;
          if (activeCoverMounts === 0) {
            batchGeneration += 1;
            currentBatchCovers = null;
            inflightRequest = null;
          }
        }, BATCH_RESET_DELAY_MS);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (candidate) return;
    void fetchBatchCovers().then((list) => {
      if (!active || list.length === 0) return;
      const pick = (index + 2) % list.length;
      const chosen = list[pick] ?? list[0];
      if (!chosen) return;
      setCandidate(chosen);
      setSrc(chosen.thumbUrl);
    });
    return () => {
      active = false;
    };
  }, [candidate, index]);

  const handleError = () => {
    if (
      candidate &&
      src === candidate.thumbUrl &&
      candidate.url !== candidate.thumbUrl
    ) {
      setSrc(candidate.url);
      return;
    }
    setSrc(null);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#2a1f36] via-[#3a2744] to-[#23253a]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_24%_22%,rgba(235,112,146,0.28),transparent_55%),radial-gradient(circle_at_78%_78%,rgba(147,130,235,0.26),transparent_58%)]"
      />
      {src && (
        /* oxlint-disable-next-line nextjs/no-img-element -- 远程二次元壁纸直链，需 no-referrer 避免防盗链与图片代理开销 */
        <img
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0 && !loaded) {
              setLoaded(true);
            }
          }}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          decoding="async"
          loading={index < 3 ? "eager" : "lazy"}
          fetchPriority={index < 3 ? "high" : "auto"}
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`relative z-[1] h-full w-full object-cover transition-[transform,opacity] duration-700 ease-out group-hover:scale-[1.045] ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}
