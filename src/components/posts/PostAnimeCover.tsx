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

let cachedCovers: CoverCandidate[] | null = null;
let inflightRequest: Promise<CoverCandidate[]> | null = null;

function fetchSharedCovers(): Promise<CoverCandidate[]> {
  if (cachedCovers && cachedCovers.length > 0) {
    return Promise.resolve(cachedCovers);
  }
  if (inflightRequest) return inflightRequest;

  // 一次拉取 12 张 2K+ 富余池封面，满足整页 3×3（9 张）零重复分配
  inflightRequest = fetch("/api/wallpaper?count=12&category=all", {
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
      if (items.length > 0) {
        cachedCovers = items;
      }
      return items;
    })
    .catch(() => [] as CoverCandidate[])
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

/**
 * 无专属封面文章的二次元画报封面：
 * - 按当页顺序槽位（index + 2 避开首张全局背景）从 12 张池中顺序取图，彻底杜绝同页多卡撞图；
 * - 选中后在当前会话锁定，绝不随 10 秒背景轮播闪烁。
 */
export function PostAnimeCover({
  index = 0,
  alt,
}: PostAnimeCoverProps) {
  const [candidate, setCandidate] = useState<CoverCandidate | null>(() => {
    if (!cachedCovers || cachedCovers.length === 0) return null;
    const pick = (index + 2) % cachedCovers.length;
    return cachedCovers[pick] ?? null;
  });
  const [src, setSrc] = useState<string | null>(
    () => candidate?.thumbUrl ?? null
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    if (candidate) return;
    void fetchSharedCovers().then((list) => {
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
