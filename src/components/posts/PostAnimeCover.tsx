/* oxlint-disable nextjs/no-img-element */
"use client";

import { useEffect, useRef, useState } from "react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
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

type BatchListener = (list: CoverCandidate[]) => void;

const BATCH_RESET_DELAY_MS = 80;
const CROSSFADE_MS = 700;
const IMAGE_LOAD_TIMEOUT_MS = 8000;

let currentBatchCovers: CoverCandidate[] | null = null;
let prewarmedBatchCovers: CoverCandidate[] | null = null;
let inflightRequest: Promise<CoverCandidate[]> | null = null;
let prewarmRequest: Promise<CoverCandidate[]> | null = null;
let activeCoverMounts = 0;
let batchGeneration = 0;
let lastHandledSyncTick = -1;
let batchResetTimer: ReturnType<typeof setTimeout> | null = null;

const batchListeners = new Set<BatchListener>();

function preloadSingleImage(url: string): Promise<boolean> {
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
      IMAGE_LOAD_TIMEOUT_MS
    );
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.onload = () => done(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => done(false);
    img.src = url;
  });
}

async function resolveReadyCoverSrc(
  candidate: CoverCandidate
): Promise<string | null> {
  if (candidate.thumbUrl && (await preloadSingleImage(candidate.thumbUrl))) {
    return candidate.thumbUrl;
  }
  if (
    candidate.url &&
    candidate.url !== candidate.thumbUrl &&
    (await preloadSingleImage(candidate.url))
  ) {
    return candidate.url;
  }
  return null;
}

async function requestFreshCoverBatch(): Promise<CoverCandidate[]> {
  try {
    const res = await fetch("/api/wallpaper?count=12&category=all&refresh=1", {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as WallpaperResponse;
    return (data.items ?? [])
      .filter((item: WallpaperItem) => Boolean(item.url))
      .map((item) => ({
        thumbUrl: item.thumbUrl || item.url,
        url: item.url,
      }));
  } catch {
    return [];
  }
}

function broadcastBatch(items: CoverCandidate[]) {
  currentBatchCovers = items;
  for (const listener of batchListeners) {
    listener(items);
  }
}

/** 提前后台预热下一批封面，确保背景切图瞬间文章封面零延迟同步淡入 */
function prewarmNextBatch() {
  if (prewarmedBatchCovers || prewarmRequest || activeCoverMounts <= 0) return;
  const requestGen = batchGeneration;
  const work = requestFreshCoverBatch()
    .then((items) => {
      if (
        items.length > 0 &&
        activeCoverMounts > 0 &&
        requestGen === batchGeneration
      ) {
        prewarmedBatchCovers = items;
        // 后台静默预加载前几张轻缩略图，使同步切图真正零延迟
        for (const candidate of items.slice(0, 6)) {
          void preloadSingleImage(candidate.thumbUrl);
        }
      }
      return items;
    })
    .finally(() => {
      if (prewarmRequest === work) {
        prewarmRequest = null;
      }
    });
  prewarmRequest = work;
}

function fetchInitialBatch(shouldPrewarm: boolean): Promise<CoverCandidate[]> {
  if (currentBatchCovers && currentBatchCovers.length > 0) {
    if (shouldPrewarm) prewarmNextBatch();
    return Promise.resolve(currentBatchCovers);
  }
  if (inflightRequest) return inflightRequest;

  const requestGen = batchGeneration;
  const work = requestFreshCoverBatch()
    .then((items) => {
      if (
        items.length > 0 &&
        activeCoverMounts > 0 &&
        requestGen === batchGeneration
      ) {
        broadcastBatch(items);
        if (shouldPrewarm) {
          prewarmNextBatch();
        }
      }
      return items;
    })
    .finally(() => {
      if (inflightRequest === work) {
        inflightRequest = null;
      }
    });

  inflightRequest = work;
  return work;
}

/** 跟随全站背景切图节拍同步推进整页封面（同一 tick 全页只触发一次） */
function advanceBatchOnSyncTick(syncTick: number) {
  if (syncTick <= lastHandledSyncTick || activeCoverMounts <= 0) return;
  lastHandledSyncTick = syncTick;

  if (prewarmedBatchCovers && prewarmedBatchCovers.length > 0) {
    const next = prewarmedBatchCovers;
    prewarmedBatchCovers = null;
    broadcastBatch(next);
    prewarmNextBatch();
    return;
  }

  const requestGen = batchGeneration;
  const work = (prewarmRequest ?? requestFreshCoverBatch()).then((items) => {
    if (
      items.length > 0 &&
      activeCoverMounts > 0 &&
      requestGen === batchGeneration
    ) {
      prewarmedBatchCovers = null;
      broadcastBatch(items);
      prewarmNextBatch();
    }
    return items;
  });
  void work;
}

/**
 * 无专属封面文章的二次元画报封面：
 * - 每次进入首页或标签列表页切出全新一批封面，同页多卡共享单次请求且按顺序槽位零撞图；
 * - 开启「封面与吧唧同步轮换」时，与全站背景壁纸共享同一主节拍同步无闪烁交叉淡入。
 */
export function PostAnimeCover({
  index = 0,
  alt,
}: PostAnimeCoverProps) {
  const { autoRotateCovers, coverSyncTick } = usePreferences();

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

  const [displayedSrc, setDisplayedSrc] = useState<string | null>(null);
  const [incomingSrc, setIncomingSrc] = useState<string | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(false);

  const displayedSrcRef = useRef<string | null>(null);
  const autoRotateCoversRef = useRef(autoRotateCovers);
  const mountSyncTickRef = useRef<number>(coverSyncTick);
  useEffect(() => {
    displayedSrcRef.current = displayedSrc;
  }, [displayedSrc]);
  useEffect(() => {
    autoRotateCoversRef.current = autoRotateCovers;
  }, [autoRotateCovers]);

  // 维护存活卡片计数并订阅页面级封面批次广播
  useEffect(() => {
    if (batchResetTimer !== null) {
      clearTimeout(batchResetTimer);
      batchResetTimer = null;
    }
    activeCoverMounts += 1;

    const onBatchUpdate: BatchListener = (list) => {
      if (list.length === 0) return;
      const pick = (index + 2) % list.length;
      const chosen = list[pick] ?? list[0];
      if (chosen) {
        setCandidate(chosen);
      }
    };
    batchListeners.add(onBatchUpdate);

    void fetchInitialBatch(autoRotateCoversRef.current).then((list) => {
      if (list.length > 0) {
        onBatchUpdate(list);
      }
    });

    return () => {
      batchListeners.delete(onBatchUpdate);
      activeCoverMounts = Math.max(0, activeCoverMounts - 1);
      if (activeCoverMounts === 0) {
        batchResetTimer = setTimeout(() => {
          batchResetTimer = null;
          if (activeCoverMounts === 0) {
            batchGeneration += 1;
            currentBatchCovers = null;
            prewarmedBatchCovers = null;
            inflightRequest = null;
            prewarmRequest = null;
          }
        }, BATCH_RESET_DELAY_MS);
      }
    };
  }, [index]);

  // 开启同步轮换时预热下一批；每当背景切图递增 coverSyncTick 时严格同步换图
  useEffect(() => {
    if (!autoRotateCovers) {
      mountSyncTickRef.current = coverSyncTick;
      return;
    }
    prewarmNextBatch();
    if (coverSyncTick > mountSyncTickRef.current) {
      mountSyncTickRef.current = coverSyncTick;
      advanceBatchOnSyncTick(coverSyncTick);
    }
  }, [autoRotateCovers, coverSyncTick]);

  // 无闪烁交叉淡入：先预加载新封面图，就绪后覆盖在旧封面之上 700ms 平滑淡入
  useEffect(() => {
    if (!candidate) return;
    const current = displayedSrcRef.current;
    if (current && (current === candidate.thumbUrl || current === candidate.url)) {
      return;
    }

    let cancelled = false;
    let raf1: number | null = null;
    let raf2: number | null = null;
    let commitTimer: number | null = null;

    void resolveReadyCoverSrc(candidate).then((readySrc) => {
      if (cancelled || !readySrc) return;
      if (!displayedSrcRef.current) {
        setDisplayedSrc(readySrc);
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
  }, [candidate]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#2a1f36] via-[#3a2744] to-[#23253a]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_24%_22%,rgba(235,112,146,0.28),transparent_55%),radial-gradient(circle_at_78%_78%,rgba(147,130,235,0.26),transparent_58%)]"
      />
      {displayedSrc && (
        <img
          src={displayedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          decoding="async"
          loading={index < 3 ? "eager" : "lazy"}
          fetchPriority={index < 3 ? "high" : "auto"}
          className="relative z-[1] h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
        />
      )}
      {incomingSrc && (
        <img
          src={incomingSrc}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          className={`pointer-events-none absolute inset-0 z-[2] h-full w-full object-cover transition-[opacity,transform] duration-700 ease-in-out group-hover:scale-[1.045] ${
            incomingVisible ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}
