"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { siteConfig } from "@/config/site";
import type { WallpaperItem, WallpaperResponse } from "@/lib/content/types";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type WallpaperVeil = "clear" | "balanced" | "focus";

export interface FavoriteWallpaper {
  id: string;
  url: string;
  title: string;
  category: string;
  thumbUrl?: string;
  width?: number;
  height?: number;
  resolution?: string;
  credit?: string;
  sourceUrl?: string;
}

export interface ActiveWallpaper {
  url: string;
  title: string;
  credit?: string;
  sourceUrl?: string;
  resolution?: string;
}

export interface AtmosphereBackgroundMeta {
  credit?: string;
  sourceUrl?: string;
  resolution?: string;
}

interface StoredPreferences {
  theme: ThemePreference;
  atmosphereEnabled: boolean;
  autoRotateWallpaper: boolean;
  autoRotateCovers: boolean;
  atmosphereImage: string;
  atmosphereTitle: string;
  atmosphereCredit: string | null;
  atmosphereSourceUrl: string | null;
  atmosphereResolution: string | null;
  lastRemoteWallpaper: ActiveWallpaper | null;
  particlesEnabled: boolean;
  wallpaperVeil: WallpaperVeil;
  sakanaEnabled: boolean;
  favoriteWallpapers: FavoriteWallpaper[];
}

const STORAGE_KEY = "aijiang-prefs-v5";
const LEGACY_KEYS = ["aijiang-prefs-v4", "aijiang-prefs-v3", "feimo-blog-prefs-v2"] as const;
export const WALLPAPER_ROTATE_INTERVAL_MS = 10_000;
const REDUCED_MOTION_ROTATE_INTERVAL_MS = 30_000;
const WALLPAPER_RETRY_DELAY_MS = 2_500;
const WALLPAPER_BATCH_SIZE = 12;
const QUEUE_REFILL_THRESHOLD = 5;
const MAX_HISTORY_LENGTH = 30;
const PRELOAD_CONCURRENCY = 2;
const PRELOAD_TIMEOUT_MS = 10_000;
const DECODE_TIMEOUT_MS = 1_500;
const MIN_REMOTE_WALLPAPER_WIDTH = 2560;
const MIN_REMOTE_WALLPAPER_HEIGHT = 1440;
const MIN_REMOTE_WALLPAPER_ASPECT = 1.35;
const MAX_DECODED_WALLPAPER_CACHE = 16;
const LOADING_WALLPAPER_TITLE = "画境加载中…";
const LEGACY_VENDOR_TITLE_PATTERN = /^(?:XXAPI|LoliAPI|ImgAPI|岁月小筑)\s*[·•]/i;

// 内存已解码 URL LRU 缓存（上限 16 条）：已通过 2K+ 横屏校验与位图解码的图片零延迟放行，同时控制内存占用
const decodedWallpaperCache = new Set<string>();

type WallpaperItemWithMeta = WallpaperItem & {
  thumbUrl?: string;
  width?: number;
  height?: number;
  resolution?: string;
};

const BLOCKED_ORB_IMAGE_HOSTS = new Set(["cdn.donmai.us", "konachan.net"]);

function isValidUpstreamUrl(url: unknown): url is string {
  if (
    typeof url !== "string" ||
    !/^https?:\/\//i.test(url) ||
    url.includes("/images/hero-anime")
  ) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return !BLOCKED_ORB_IMAGE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isValidHttpsUrl(url: unknown): url is string {
  return typeof url === "string" && /^https:\/\//i.test(url.trim());
}

function parseResolutionFromTitle(title: string): string | null {
  const match = title.match(/(\d{3,5})\s*[×xX]\s*(\d{3,5})/);
  return match ? `${match[1]}×${match[2]}` : null;
}

function meets2kResolutionString(resolution?: string | null): boolean {
  if (!resolution) return false;
  const match = resolution.match(/(\d{3,5})\s*[×xX]\s*(\d{3,5})/);
  if (!match) return false;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return (
    width >= MIN_REMOTE_WALLPAPER_WIDTH &&
    height >= MIN_REMOTE_WALLPAPER_HEIGHT &&
    width / height >= MIN_REMOTE_WALLPAPER_ASPECT
  );
}

function sanitizeDisplayTitle(raw: unknown, fallback = "高清二次元画境"): string {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (!LEGACY_VENDOR_TITLE_PATTERN.test(trimmed)) return trimmed;
  const res = parseResolutionFromTitle(trimmed);
  return res ? `${fallback} · ${res}` : fallback;
}

function sanitizeOptionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function sanitizePositiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : undefined;
}

function sanitizeActiveWallpaper(value: unknown): ActiveWallpaper | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<ActiveWallpaper>;
  if (!isValidUpstreamUrl(candidate.url)) return null;
  const title = sanitizeDisplayTitle(candidate.title, "高清二次元画境");
  const credit = sanitizeOptionalText(candidate.credit);
  const sourceUrl = isValidHttpsUrl(candidate.sourceUrl)
    ? candidate.sourceUrl.trim()
    : undefined;
  const resolution =
    sanitizeOptionalText(candidate.resolution) ??
    parseResolutionFromTitle(title) ??
    undefined;
  // 清洗旧版低于 2K（2560×1440）或缺少分辨率标识的遗留缓存，避免首屏闪现旧 1080p 图
  if (!meets2kResolutionString(resolution)) return null;
  return {
    url: candidate.url,
    title,
    ...(credit ? { credit } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(resolution ? { resolution } : {}),
  };
}

function sanitizeFavorites(value: unknown): FavoriteWallpaper[] {
  if (!Array.isArray(value)) return [];
  const items: FavoriteWallpaper[] = [];
  for (const raw of value) {
    if (
      !raw ||
      typeof raw !== "object" ||
      !isValidUpstreamUrl((raw as Partial<FavoriteWallpaper>).url) ||
      typeof (raw as Partial<FavoriteWallpaper>).title !== "string" ||
      typeof (raw as Partial<FavoriteWallpaper>).id !== "string"
    ) {
      continue;
    }
    const item = raw as Partial<FavoriteWallpaper>;
    const title = sanitizeDisplayTitle(item.title, "高清二次元画境");
    const thumbUrl = isValidUpstreamUrl(item.thumbUrl) ? item.thumbUrl : undefined;
    const width = sanitizePositiveNumber(item.width);
    const height = sanitizePositiveNumber(item.height);
    const resolution =
      sanitizeOptionalText(item.resolution) ??
      (width && height ? `${width}×${height}` : parseResolutionFromTitle(title) ?? undefined);
    const credit = sanitizeOptionalText(item.credit);
    const sourceUrl = isValidHttpsUrl(item.sourceUrl) ? item.sourceUrl.trim() : undefined;
    items.push({
      id: item.id!,
      url: item.url!,
      title,
      category: typeof item.category === "string" && item.category ? item.category : "illustration",
      ...(thumbUrl ? { thumbUrl } : {}),
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      ...(resolution ? { resolution } : {}),
      ...(credit ? { credit } : {}),
      ...(sourceUrl ? { sourceUrl } : {}),
    });
  }
  return items;
}

function resolveWallpaperResolution(item: WallpaperItemWithMeta): string | undefined {
  if (typeof item.resolution === "string" && item.resolution.trim().length > 0) {
    return item.resolution.trim().replace(/x/gi, "×");
  }
  if (
    typeof item.width === "number" &&
    typeof item.height === "number" &&
    item.width > 0 &&
    item.height > 0
  ) {
    return `${Math.round(item.width)}×${Math.round(item.height)}`;
  }
  return parseResolutionFromTitle(item.title) ?? undefined;
}

function formatWallpaperTitle(item: WallpaperItemWithMeta): string {
  const baseTitle = sanitizeDisplayTitle(item.title, "高清二次元画境");
  const resolution = resolveWallpaperResolution(item);
  if (!resolution || baseTitle.includes(resolution)) {
    return baseTitle;
  }
  return `${baseTitle} · ${resolution}`;
}

const DEFAULT_PREFERENCES: StoredPreferences = {
  theme: "light",
  atmosphereEnabled: true,
  autoRotateWallpaper: true,
  autoRotateCovers: true,
  atmosphereImage: "",
  atmosphereTitle: LOADING_WALLPAPER_TITLE,
  atmosphereCredit: null,
  atmosphereSourceUrl: null,
  atmosphereResolution: null,
  lastRemoteWallpaper: null,
  particlesEnabled: true,
  wallpaperVeil: "clear",
  sakanaEnabled: siteConfig.sakanaWidget.defaultEnabled,
  favoriteWallpapers: [],
};

interface PreferencesContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
  atmosphereEnabled: boolean;
  atmosphereImage: string;
  atmosphereTitle: string;
  atmosphereCredit: string | null;
  atmosphereSourceUrl: string | null;
  atmosphereResolution: string | null;
  autoRotateWallpaper: boolean;
  autoRotateCovers: boolean;
  /** 全站背景每次完成切图时递增，供文章封面与标签吧唧严格同步换图 */
  coverSyncTick: number;
  wallpaperSwitching: boolean;
  setAtmosphereEnabled: (enabled: boolean) => void;
  setAutoRotateWallpaper: (enabled: boolean) => void;
  setAutoRotateCovers: (enabled: boolean) => void;
  setAtmosphereBackground: (
    url: string,
    title?: string,
    meta?: AtmosphereBackgroundMeta
  ) => void;
  nextWallpaper: () => Promise<void>;
  prevWallpaper: () => void;
  canPrevWallpaper: boolean;
  particlesEnabled: boolean;
  setParticlesEnabled: (enabled: boolean) => void;
  wallpaperVeil: WallpaperVeil;
  setWallpaperVeil: (mode: WallpaperVeil) => void;
  sakanaEnabled: boolean;
  setSakanaEnabled: (enabled: boolean) => void;
  favoriteWallpapers: FavoriteWallpaper[];
  toggleFavoriteWallpaper: (item: FavoriteWallpaper) => void;
  isFavoriteWallpaper: (url: string) => boolean;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function isWallpaperVeil(value: unknown): value is WallpaperVeil {
  return value === "clear" || value === "balanced" || value === "focus";
}

function writeStoredPreferences(next: StoredPreferences) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式或存储受限时忽略持久化异常
  }
}

function readStoredPreferences(): StoredPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
      const rawAtmosphereImage = isValidUpstreamUrl(parsed.atmosphereImage)
        ? parsed.atmosphereImage
        : "";
      const rawSanitizedTitle = rawAtmosphereImage
        ? sanitizeDisplayTitle(parsed.atmosphereTitle, "高清二次元画境")
        : LOADING_WALLPAPER_TITLE;
      const rawResolution = rawAtmosphereImage
        ? sanitizeOptionalText(parsed.atmosphereResolution) ??
          parseResolutionFromTitle(rawSanitizedTitle)
        : null;
      const atmosphereImage =
        rawAtmosphereImage && meets2kResolutionString(rawResolution)
          ? rawAtmosphereImage
          : "";
      const sanitizedTitle = atmosphereImage
        ? rawSanitizedTitle
        : LOADING_WALLPAPER_TITLE;
      const atmosphereCredit = atmosphereImage
        ? sanitizeOptionalText(parsed.atmosphereCredit) ?? null
        : null;
      const atmosphereSourceUrl =
        atmosphereImage && isValidHttpsUrl(parsed.atmosphereSourceUrl)
          ? parsed.atmosphereSourceUrl.trim()
          : null;
      const atmosphereResolution = atmosphereImage ? rawResolution : null;
      const lastRemoteWallpaper =
        sanitizeActiveWallpaper(parsed.lastRemoteWallpaper) ??
        (atmosphereImage
          ? {
              url: atmosphereImage,
              title: sanitizedTitle,
              ...(atmosphereCredit ? { credit: atmosphereCredit } : {}),
              ...(atmosphereSourceUrl ? { sourceUrl: atmosphereSourceUrl } : {}),
              ...(atmosphereResolution ? { resolution: atmosphereResolution } : {}),
            }
          : null);

      const normalized: StoredPreferences = {
        theme: "light",
        atmosphereEnabled:
          typeof parsed.atmosphereEnabled === "boolean"
            ? parsed.atmosphereEnabled
            : DEFAULT_PREFERENCES.atmosphereEnabled,
        autoRotateWallpaper:
          typeof parsed.autoRotateWallpaper === "boolean"
            ? parsed.autoRotateWallpaper
            : DEFAULT_PREFERENCES.autoRotateWallpaper,
        autoRotateCovers:
          typeof parsed.autoRotateCovers === "boolean"
            ? parsed.autoRotateCovers
            : DEFAULT_PREFERENCES.autoRotateCovers,
        atmosphereImage,
        atmosphereTitle: atmosphereImage
          ? sanitizedTitle
          : lastRemoteWallpaper?.title ?? LOADING_WALLPAPER_TITLE,
        atmosphereCredit: atmosphereImage
          ? atmosphereCredit
          : lastRemoteWallpaper?.credit ?? null,
        atmosphereSourceUrl: atmosphereImage
          ? atmosphereSourceUrl
          : lastRemoteWallpaper?.sourceUrl ?? null,
        atmosphereResolution: atmosphereImage
          ? atmosphereResolution
          : lastRemoteWallpaper?.resolution ?? null,
        lastRemoteWallpaper,
        particlesEnabled:
          typeof parsed.particlesEnabled === "boolean"
            ? parsed.particlesEnabled
            : DEFAULT_PREFERENCES.particlesEnabled,
        wallpaperVeil: isWallpaperVeil(parsed.wallpaperVeil)
          ? parsed.wallpaperVeil
          : DEFAULT_PREFERENCES.wallpaperVeil,
        sakanaEnabled:
          typeof parsed.sakanaEnabled === "boolean"
            ? parsed.sakanaEnabled
            : DEFAULT_PREFERENCES.sakanaEnabled,
        favoriteWallpapers: sanitizeFavorites(parsed.favoriteWallpapers),
      };
      if (parsed.theme !== "light") {
        writeStoredPreferences(normalized);
      }
      return normalized;
    }

    // 迁移旧版本存储：自动剔除任何本地默认壁纸路径与旧本地收藏项
    for (const legacyKey of LEGACY_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const prev = JSON.parse(legacyRaw) as Partial<StoredPreferences>;
      const rawLegacyImage = isValidUpstreamUrl(prev.atmosphereImage)
        ? prev.atmosphereImage
        : "";
      const rawLegacyTitle = rawLegacyImage
        ? sanitizeDisplayTitle(prev.atmosphereTitle, "高清二次元画境")
        : LOADING_WALLPAPER_TITLE;
      const rawLegacyResolution = rawLegacyImage
        ? parseResolutionFromTitle(rawLegacyTitle)
        : null;
      const validImage =
        rawLegacyImage && meets2kResolutionString(rawLegacyResolution)
          ? rawLegacyImage
          : "";
      const validTitle = validImage ? rawLegacyTitle : LOADING_WALLPAPER_TITLE;
      const validResolution = validImage ? rawLegacyResolution : null;
      const lastRemoteWallpaper = validImage
        ? {
            url: validImage,
            title: validTitle,
            ...(validResolution ? { resolution: validResolution } : {}),
          }
        : null;

      const migrated: StoredPreferences = {
        theme: "light",
        atmosphereEnabled:
          typeof prev.atmosphereEnabled === "boolean"
            ? prev.atmosphereEnabled
            : DEFAULT_PREFERENCES.atmosphereEnabled,
        autoRotateWallpaper:
          typeof prev.autoRotateWallpaper === "boolean"
            ? prev.autoRotateWallpaper
            : DEFAULT_PREFERENCES.autoRotateWallpaper,
        autoRotateCovers:
          typeof prev.autoRotateCovers === "boolean"
            ? prev.autoRotateCovers
            : DEFAULT_PREFERENCES.autoRotateCovers,
        atmosphereImage: validImage,
        atmosphereTitle: validTitle,
        atmosphereCredit: null,
        atmosphereSourceUrl: null,
        atmosphereResolution: validResolution,
        lastRemoteWallpaper,
        particlesEnabled:
          typeof prev.particlesEnabled === "boolean"
            ? prev.particlesEnabled
            : DEFAULT_PREFERENCES.particlesEnabled,
        wallpaperVeil:
          legacyKey === "aijiang-prefs-v4" && isWallpaperVeil(prev.wallpaperVeil)
            ? prev.wallpaperVeil
            : "clear",
        sakanaEnabled:
          typeof prev.sakanaEnabled === "boolean"
            ? prev.sakanaEnabled
            : DEFAULT_PREFERENCES.sakanaEnabled,
        favoriteWallpapers: sanitizeFavorites(prev.favoriteWallpapers),
      };
      writeStoredPreferences(migrated);
      return migrated;
    }

    return DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/**
 * 预加载并完成位图解码，确保像素准备就绪后再交给三阶段状态机淡入，杜绝闪白与撕裂；
 * 对远端壁纸强制校验真 2K+ 横屏门槛（≥2560×1440 且宽高比 ≥1.35），自动拦截低清小图与竖屏图
 */
export function preloadWallpaperImage(
  url: string,
  timeoutMs = PRELOAD_TIMEOUT_MS
): Promise<boolean> {
  if (!url) return Promise.resolve(false);
  if (decodedWallpaperCache.has(url)) {
    // LRU 命中保活：移至队尾
    decodedWallpaperCache.delete(url);
    decodedWallpaperCache.add(url);
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    let settled = false;
    const isRemote = /^https?:\/\//i.test(url);
    const finish = (ok: boolean, abortDownload = false) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      // 超时中止挂起中的巨图下载，避免多张 10MB+ 大图挤爆连接池
      if (abortDownload) {
        img.src = "";
      }
      if (ok) {
        if (decodedWallpaperCache.has(url)) {
          decodedWallpaperCache.delete(url);
        } else if (decodedWallpaperCache.size >= MAX_DECODED_WALLPAPER_CACHE) {
          const oldest = decodedWallpaperCache.values().next().value;
          if (typeof oldest === "string") decodedWallpaperCache.delete(oldest);
        }
        decodedWallpaperCache.add(url);
      }
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false, true), timeoutMs);
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        finish(false);
        return;
      }
      if (
        isRemote &&
        (img.naturalWidth < MIN_REMOTE_WALLPAPER_WIDTH ||
          img.naturalHeight < MIN_REMOTE_WALLPAPER_HEIGHT ||
          img.naturalWidth / img.naturalHeight < MIN_REMOTE_WALLPAPER_ASPECT)
      ) {
        finish(false);
        return;
      }
      if (typeof img.decode === "function") {
        // 对已下载完成的 2K+ 原画给 decode() 单独短兜底，避免解码稍慢被外层超时误杀
        let decodeSettled = false;
        const decodeDone = () => {
          if (decodeSettled) return;
          decodeSettled = true;
          window.clearTimeout(decodeTimer);
          finish(true);
        };
        const decodeTimer = window.setTimeout(decodeDone, DECODE_TIMEOUT_MS);
        void img
          .decode()
          .catch(() => undefined)
          .finally(decodeDone);
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

function subscribeReducedMotion(callback: () => void) {
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function subscribeHydrated() {
  return () => {};
}

interface WallpaperHistoryState {
  items: ActiveWallpaper[];
  index: number;
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(
    subscribeHydrated,
    () => true,
    () => false
  );
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const [prefs, setPrefs] = useState<StoredPreferences>(DEFAULT_PREFERENCES);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [liveWallpaper, setLiveWallpaper] = useState<ActiveWallpaper | null>(null);
  const [coverSyncTick, setCoverSyncTick] = useState(0);
  const [wallpaperSwitching, setWallpaperSwitching] = useState(false);
  const [historyState, setHistoryState] = useState<WallpaperHistoryState>({
    items: [],
    index: -1,
  });

  // 全站上游高清壁纸轮播队列（跨路由常驻，12 张大批补货 + 双图并发竞速预解码）
  const queueRef = useRef<WallpaperItem[]>([]);
  const seenRef = useRef<string[]>([]);
  const hasFetchedBatchRef = useRef(false);
  const fetchingRef = useRef<Promise<void> | null>(null);
  const advancingRef = useRef(false);
  const preloadedNextRef = useRef<ActiveWallpaper | null>(null);
  const preloadingPromiseRef = useRef<Promise<ActiveWallpaper | null> | null>(null);
  const lastCommittedAtRef = useRef<number>(0);
  const historyRef = useRef<WallpaperHistoryState>(historyState);
  const resetTimerRef = useRef<((delayMs?: number) => void) | null>(null);

  useEffect(() => {
    historyRef.current = historyState;
  }, [historyState]);

  // 客户端水合后读取一次用户本地偏好，待 prefsLoaded 为 true 后再启动轮播，彻底消除首帧竞态抢跑
  useEffect(() => {
    if (!hydrated) return;
    // oxlint-disable-next-line react/set-state-in-effect
    setPrefs(readStoredPreferences());
    setPrefsLoaded(true);
  }, [hydrated]);

  const resolvedTheme: ResolvedTheme = "light";

  const activeEntry: ActiveWallpaper | null = prefs.autoRotateWallpaper
    ? liveWallpaper ?? prefs.lastRemoteWallpaper
    : isValidUpstreamUrl(prefs.atmosphereImage)
      ? {
          url: prefs.atmosphereImage,
          title: prefs.atmosphereTitle || "已锁定画境",
          ...(prefs.atmosphereCredit ? { credit: prefs.atmosphereCredit } : {}),
          ...(prefs.atmosphereSourceUrl ? { sourceUrl: prefs.atmosphereSourceUrl } : {}),
          ...(prefs.atmosphereResolution
            ? { resolution: prefs.atmosphereResolution }
            : {}),
        }
      : prefs.lastRemoteWallpaper;

  const activeImage = activeEntry?.url ?? "";
  const activeTitle = activeEntry?.title ?? LOADING_WALLPAPER_TITLE;
  const activeCredit = activeEntry?.credit ?? null;
  const activeSourceUrl = activeEntry?.sourceUrl ?? null;
  const activeResolution =
    activeEntry?.resolution ??
    (activeImage ? parseResolutionFromTitle(activeTitle) : null);

  const currentWallpaperRef = useRef<ActiveWallpaper>({
    url: activeImage,
    title: activeTitle,
    ...(activeCredit ? { credit: activeCredit } : {}),
    ...(activeSourceUrl ? { sourceUrl: activeSourceUrl } : {}),
    ...(activeResolution ? { resolution: activeResolution } : {}),
  });

  useEffect(() => {
    currentWallpaperRef.current = {
      url: activeImage,
      title: activeTitle,
      ...(activeCredit ? { credit: activeCredit } : {}),
      ...(activeSourceUrl ? { sourceUrl: activeSourceUrl } : {}),
      ...(activeResolution ? { resolution: activeResolution } : {}),
    };
  }, [activeImage, activeTitle, activeCredit, activeSourceUrl, activeResolution]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark");
    root.dataset.theme = "light";
    root.style.colorScheme = "light";
  }, []);

  const updatePrefs = useCallback(
    (updater: (current: StoredPreferences) => StoredPreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        writeStoredPreferences(next);
        return next;
      });
    },
    []
  );

  // 将真实上游壁纸压入浏览历史栈，不写入空地址
  const pushToHistory = useCallback((entry: ActiveWallpaper) => {
    if (!isValidUpstreamUrl(entry.url)) return;
    setHistoryState((prev) => {
      let baseItems = prev.items;
      if (baseItems.length === 0) {
        const current = currentWallpaperRef.current;
        if (isValidUpstreamUrl(current.url) && current.url !== entry.url) {
          baseItems = [current];
        }
      } else if (prev.index >= 0 && prev.index < baseItems.length - 1) {
        baseItems = baseItems.slice(0, prev.index + 1);
      }

      if (baseItems[baseItems.length - 1]?.url === entry.url) {
        return { items: baseItems, index: baseItems.length - 1 };
      }

      const nextItems = [...baseItems, entry].slice(-MAX_HISTORY_LENGTH);
      return { items: nextItems, index: nextItems.length - 1 };
    });
  }, []);

  const refillQueue = useCallback(async (forceRefresh: boolean) => {
    if (fetchingRef.current) {
      await fetchingRef.current;
      return;
    }
    const work = (async () => {
      try {
        // 除首次冷启动外一律带 refresh=1 推进服务端富余池游标，杜绝在旧慢图批次中原地打转
        const shouldRefresh = forceRefresh || hasFetchedBatchRef.current;
        hasFetchedBatchRef.current = true;
        const query = shouldRefresh
          ? `/api/wallpaper?count=${WALLPAPER_BATCH_SIZE}&category=all&refresh=1`
          : `/api/wallpaper?count=${WALLPAPER_BATCH_SIZE}&category=all`;
        const res = await fetch(query, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as WallpaperResponse;
        const recent = new Set(seenRef.current);
        const queued = new Set(queueRef.current.map((item) => item.url));
        if (currentWallpaperRef.current.url) {
          recent.add(currentWallpaperRef.current.url);
        }
        if (preloadedNextRef.current?.url) {
          queued.add(preloadedNextRef.current.url);
        }
        const validRemote = data.items.filter((item) => isValidUpstreamUrl(item.url));
        const fresh = validRemote.filter(
          (item) => !recent.has(item.url) && !queued.has(item.url)
        );
        const usable =
          fresh.length > 0
            ? fresh
            : validRemote.filter((item) => !queued.has(item.url));
        queueRef.current.push(...usable);
      } catch {
        // 网络异常时保留当前已展示壁纸，不打断浏览
      } finally {
        fetchingRef.current = null;
      }
    })();
    fetchingRef.current = work;
    await work;
  }, []);

  // 前瞻双图并发竞速预加载：两张候选同时预解码，先到先得避免单张大 PNG 卡死整条轮播队列；亚军已解码图回填队头供下轮秒切
  const warmNextWallpaper = useCallback(
    async (forceRefreshBatch: boolean): Promise<ActiveWallpaper | null> => {
      if (preloadedNextRef.current) {
        return preloadedNextRef.current;
      }
      if (preloadingPromiseRef.current) {
        return preloadingPromiseRef.current;
      }

      const toEntry = (item: WallpaperItemWithMeta): ActiveWallpaper => {
        const resolution = resolveWallpaperResolution(item);
        const credit = sanitizeOptionalText(item.credit);
        const sourceUrl = isValidHttpsUrl(item.sourceUrl)
          ? item.sourceUrl.trim()
          : undefined;
        return {
          url: item.url,
          title: formatWallpaperTitle(item),
          ...(credit ? { credit } : {}),
          ...(sourceUrl ? { sourceUrl } : {}),
          ...(resolution ? { resolution } : {}),
        };
      };

      const work = (async (): Promise<ActiveWallpaper | null> => {
        try {
          if (queueRef.current.length <= QUEUE_REFILL_THRESHOLD) {
            await refillQueue(forceRefreshBatch || hasFetchedBatchRef.current);
          }

          for (let round = 0; round < 3; round++) {
            if (queueRef.current.length < PRELOAD_CONCURRENCY) {
              await refillQueue(true);
            }

            const batch: WallpaperItemWithMeta[] = [];
            const pickedUrls = new Set<string>();
            while (batch.length < PRELOAD_CONCURRENCY && queueRef.current.length > 0) {
              const candidate = queueRef.current.shift() as WallpaperItemWithMeta | undefined;
              if (!candidate) break;
              if (!isValidUpstreamUrl(candidate.url)) continue;
              if (candidate.url === currentWallpaperRef.current.url) continue;
              if (pickedUrls.has(candidate.url)) continue;
              pickedUrls.add(candidate.url);
              batch.push(candidate);
            }

            if (batch.length === 0) break;

            const winner = await new Promise<WallpaperItemWithMeta | null>((resolve) => {
              let resolved = false;
              let remaining = batch.length;

              for (const item of batch) {
                void preloadWallpaperImage(item.url).then((ok) => {
                  remaining -= 1;
                  if (ok) {
                    if (!resolved) {
                      resolved = true;
                      resolve(item);
                    } else if (
                      item.url !== currentWallpaperRef.current.url &&
                      !queueRef.current.some((q) => q.url === item.url)
                    ) {
                      // 已解码成功的亚军候选放回队头，下一轮直接命中内存缓存零延迟切换
                      queueRef.current.unshift(item);
                    }
                    return;
                  }
                  if (!resolved && remaining === 0) {
                    resolved = true;
                    resolve(null);
                  }
                });
              }
            });

            if (winner) {
              const entry = toEntry(winner);
              preloadedNextRef.current = entry;
              if (queueRef.current.length <= QUEUE_REFILL_THRESHOLD) {
                void refillQueue(true);
              }
              return entry;
            }
          }
          return null;
        } finally {
          preloadingPromiseRef.current = null;
        }
      })();

      preloadingPromiseRef.current = work;
      return work;
    },
    [refillQueue]
  );

  const commitWallpaper = useCallback(
    (entry: ActiveWallpaper) => {
      const hadPrevious = Boolean(currentWallpaperRef.current.url);
      lastCommittedAtRef.current = Date.now();
      seenRef.current = [...seenRef.current.slice(-49), entry.url];
      pushToHistory(entry);
      setLiveWallpaper(entry);
      if (hadPrevious) {
        setCoverSyncTick((v) => v + 1);
      }
      updatePrefs((prev) => ({ ...prev, lastRemoteWallpaper: entry }));
    },
    [pushToHistory, updatePrefs]
  );

  const advanceWallpaper = useCallback(
    async (
      forceRefreshBatch: boolean,
      preferHistoryForward = false
    ): Promise<boolean> => {
      if (advancingRef.current) return false;
      advancingRef.current = true;
      setWallpaperSwitching(true);
      try {
        // 若用户刚通过「上一张」回看历史，点「下一张」优先前进到历史下一项
        if (preferHistoryForward) {
          const snapshot = historyRef.current;
          if (snapshot.index >= 0 && snapshot.index < snapshot.items.length - 1) {
            const nextIndex = snapshot.index + 1;
            const target = snapshot.items[nextIndex];
            if (target && isValidUpstreamUrl(target.url)) {
              const ok = await preloadWallpaperImage(target.url);
              if (ok) {
                lastCommittedAtRef.current = Date.now();
                setHistoryState((prev) => ({
                  ...prev,
                  index: Math.min(nextIndex, prev.items.length - 1),
                }));
                setLiveWallpaper(target);
                updatePrefs((prev) => ({ ...prev, lastRemoteWallpaper: target }));
                resetTimerRef.current?.();
                return true;
              }
            }
          }
        }

        // 优先零延迟消费已提前解码的下一张高清原画
        let ready = preloadedNextRef.current;
        if (ready && ready.url !== currentWallpaperRef.current.url) {
          preloadedNextRef.current = null;
          commitWallpaper(ready);
          void warmNextWallpaper(false);
          return true;
        }

        preloadedNextRef.current = null;
        ready = await warmNextWallpaper(forceRefreshBatch);
        if (ready) {
          preloadedNextRef.current = null;
          commitWallpaper(ready);
          void warmNextWallpaper(false);
          return true;
        }
        return false;
      } finally {
        advancingRef.current = false;
        setWallpaperSwitching(false);
      }
    },
    [commitWallpaper, updatePrefs, warmNextWallpaper]
  );

  // 开启全站壁纸且开启自动轮播时：仅依赖稳定开关状态运行链式自愈调度，不因换图反复拆建定时器
  useEffect(() => {
    if (!prefsLoaded || !prefs.atmosphereEnabled || !prefs.autoRotateWallpaper) return;

    const intervalMs = prefersReducedMotion
      ? REDUCED_MOTION_ROTATE_INTERVAL_MS
      : WALLPAPER_ROTATE_INTERVAL_MS;

    let cancelled = false;
    let timerId: number | null = null;

    const clearPending = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNext = (delayMs = intervalMs) => {
      clearPending();
      if (cancelled || document.visibilityState === "hidden") return;
      timerId = window.setTimeout(() => {
        timerId = null;
        if (cancelled || document.visibilityState === "hidden") return;
        void (async () => {
          const switched = await advanceWallpaper(false, false);
          if (cancelled) return;
          // 网络抖动或慢图未拿到时 2.5 秒后自动静默重试，不再傻等下一整轮
          scheduleNext(switched ? intervalMs : WALLPAPER_RETRY_DELAY_MS);
        })();
      }, delayMs);
    };

    const bootstrap = async () => {
      const currentUrl = currentWallpaperRef.current.url;
      if (currentUrl) {
        lastCommittedAtRef.current = Date.now();
        void preloadWallpaperImage(currentUrl);
        void warmNextWallpaper(false);
        scheduleNext(intervalMs);
      } else {
        // 首次无缓存冷启动：先拉取首张高清原画，再按正常 10 秒节拍轮播
        const switched = await advanceWallpaper(false, false);
        if (!cancelled) {
          scheduleNext(switched ? intervalMs : WALLPAPER_RETRY_DELAY_MS);
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearPending();
      } else {
        const elapsed = Date.now() - lastCommittedAtRef.current;
        if (!preloadedNextRef.current) {
          void warmNextWallpaper(false);
        }
        // 切回页面时若距上次换图已满周期，1.2 秒后轻柔接力换图
        const resumeDelay =
          lastCommittedAtRef.current > 0 && elapsed >= intervalMs
            ? 1200
            : Math.max(1500, intervalMs - Math.max(0, elapsed));
        scheduleNext(resumeDelay);
      }
    };

    resetTimerRef.current = scheduleNext;
    document.addEventListener("visibilitychange", onVisibilityChange);
    void bootstrap();

    return () => {
      cancelled = true;
      resetTimerRef.current = null;
      clearPending();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    prefsLoaded,
    prefs.atmosphereEnabled,
    prefs.autoRotateWallpaper,
    prefersReducedMotion,
    advanceWallpaper,
    warmNextWallpaper,
  ]);

  const setTheme = useCallback(
    (_theme: ThemePreference) => {
      updatePrefs((prev) => ({ ...prev, theme: "light" }));
    },
    [updatePrefs]
  );

  const toggleTheme = useCallback(() => {
    updatePrefs((prev) => ({ ...prev, theme: "light" }));
  }, [updatePrefs]);

  const setAtmosphereEnabled = useCallback(
    (atmosphereEnabled: boolean) => {
      updatePrefs((prev) => ({ ...prev, atmosphereEnabled }));
    },
    [updatePrefs]
  );

  const setAutoRotateWallpaper = useCallback(
    (autoRotateWallpaper: boolean) => {
      updatePrefs((prev) => ({
        ...prev,
        atmosphereEnabled: autoRotateWallpaper ? true : prev.atmosphereEnabled,
        autoRotateWallpaper,
      }));
      if (autoRotateWallpaper) {
        resetTimerRef.current?.();
      }
    },
    [updatePrefs]
  );

  const setAutoRotateCovers = useCallback(
    (autoRotateCovers: boolean) => {
      updatePrefs((prev) => ({ ...prev, autoRotateCovers }));
    },
    [updatePrefs]
  );

  const setAtmosphereBackground = useCallback(
    (
      url: string,
      title = "自定义锁定画境",
      meta?: AtmosphereBackgroundMeta
    ) => {
      if (!isValidUpstreamUrl(url)) return;
      const cleanTitle = sanitizeDisplayTitle(title, "自定义锁定画境");
      const credit = sanitizeOptionalText(meta?.credit);
      const sourceUrl = isValidHttpsUrl(meta?.sourceUrl)
        ? meta.sourceUrl.trim()
        : undefined;
      const resolution =
        sanitizeOptionalText(meta?.resolution) ??
        parseResolutionFromTitle(cleanTitle) ??
        undefined;
      const entry: ActiveWallpaper = {
        url,
        title: cleanTitle,
        ...(credit ? { credit } : {}),
        ...(sourceUrl ? { sourceUrl } : {}),
        ...(resolution ? { resolution } : {}),
      };
      pushToHistory(entry);
      setLiveWallpaper(entry);
      updatePrefs((prev) => ({
        ...prev,
        atmosphereEnabled: true,
        autoRotateWallpaper: false,
        atmosphereImage: url,
        atmosphereTitle: cleanTitle,
        atmosphereCredit: credit ?? null,
        atmosphereSourceUrl: sourceUrl ?? null,
        atmosphereResolution: resolution ?? null,
        lastRemoteWallpaper: entry,
      }));
    },
    [pushToHistory, updatePrefs]
  );

  const nextWallpaper = useCallback(async () => {
    updatePrefs((prev) => ({
      ...prev,
      atmosphereEnabled: true,
      autoRotateWallpaper: true,
    }));
    resetTimerRef.current?.();
    await advanceWallpaper(true, true);
  }, [updatePrefs, advanceWallpaper]);

  const prevWallpaper = useCallback(() => {
    const snapshot = historyRef.current;
    if (snapshot.index <= 0) return;
    const prevIndex = snapshot.index - 1;
    const target = snapshot.items[prevIndex];
    if (!target || !isValidUpstreamUrl(target.url)) return;

    setHistoryState((prev) => ({
      ...prev,
      index: Math.max(0, prev.index - 1),
    }));
    setLiveWallpaper(target);
    resetTimerRef.current?.();
    updatePrefs((prev) => ({
      ...prev,
      atmosphereEnabled: true,
      atmosphereImage: target.url,
      atmosphereTitle: target.title,
      atmosphereCredit: target.credit ?? null,
      atmosphereSourceUrl: target.sourceUrl ?? null,
      atmosphereResolution:
        target.resolution ?? parseResolutionFromTitle(target.title),
      lastRemoteWallpaper: target,
    }));
  }, [updatePrefs]);

  const setParticlesEnabled = useCallback(
    (particlesEnabled: boolean) => {
      updatePrefs((prev) => ({ ...prev, particlesEnabled }));
    },
    [updatePrefs]
  );

  const setWallpaperVeil = useCallback(
    (wallpaperVeil: WallpaperVeil) => {
      updatePrefs((prev) => ({ ...prev, wallpaperVeil }));
    },
    [updatePrefs]
  );

  const setSakanaEnabled = useCallback(
    (sakanaEnabled: boolean) => {
      updatePrefs((prev) => ({ ...prev, sakanaEnabled }));
    },
    [updatePrefs]
  );

  const toggleFavoriteWallpaper = useCallback(
    (item: FavoriteWallpaper) => {
      if (!isValidUpstreamUrl(item.url)) return;
      const sanitizedItem: FavoriteWallpaper = {
        id: item.id,
        url: item.url,
        title: sanitizeDisplayTitle(item.title, "高清二次元画境"),
        category: item.category || "illustration",
        ...(isValidUpstreamUrl(item.thumbUrl) ? { thumbUrl: item.thumbUrl } : {}),
        ...(sanitizePositiveNumber(item.width) ? { width: sanitizePositiveNumber(item.width) } : {}),
        ...(sanitizePositiveNumber(item.height) ? { height: sanitizePositiveNumber(item.height) } : {}),
        ...(sanitizeOptionalText(item.resolution) ? { resolution: sanitizeOptionalText(item.resolution) } : {}),
        ...(sanitizeOptionalText(item.credit) ? { credit: sanitizeOptionalText(item.credit) } : {}),
        ...(isValidHttpsUrl(item.sourceUrl) ? { sourceUrl: item.sourceUrl.trim() } : {}),
      };
      updatePrefs((prev) => {
        const exists = prev.favoriteWallpapers.some((fav) => fav.url === sanitizedItem.url);
        const nextFavs = exists
          ? prev.favoriteWallpapers.filter((fav) => fav.url !== sanitizedItem.url)
          : [sanitizedItem, ...prev.favoriteWallpapers].slice(0, 60);
        return { ...prev, favoriteWallpapers: nextFavs };
      });
    },
    [updatePrefs]
  );

  const isFavoriteWallpaper = useCallback(
    (url: string) => prefs.favoriteWallpapers.some((fav) => fav.url === url),
    [prefs.favoriteWallpapers]
  );

  const canPrevWallpaper = hydrated && historyState.index > 0;

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme: "light",
      resolvedTheme,
      setTheme,
      toggleTheme,
      atmosphereEnabled: hydrated ? prefs.atmosphereEnabled : true,
      atmosphereImage: hydrated ? activeImage : "",
      atmosphereTitle: hydrated ? activeTitle : LOADING_WALLPAPER_TITLE,
      atmosphereCredit: hydrated ? activeCredit : null,
      atmosphereSourceUrl: hydrated ? activeSourceUrl : null,
      atmosphereResolution: hydrated ? activeResolution : null,
      autoRotateWallpaper: hydrated ? prefs.autoRotateWallpaper : true,
      autoRotateCovers: hydrated ? prefs.autoRotateCovers : true,
      coverSyncTick,
      wallpaperSwitching,
      setAtmosphereEnabled,
      setAutoRotateWallpaper,
      setAutoRotateCovers,
      setAtmosphereBackground,
      nextWallpaper,
      prevWallpaper,
      canPrevWallpaper,
      particlesEnabled: hydrated ? prefs.particlesEnabled : true,
      setParticlesEnabled,
      wallpaperVeil: hydrated ? prefs.wallpaperVeil : "clear",
      setWallpaperVeil,
      sakanaEnabled: hydrated ? prefs.sakanaEnabled : false,
      setSakanaEnabled,
      favoriteWallpapers: hydrated ? prefs.favoriteWallpapers : [],
      toggleFavoriteWallpaper,
      isFavoriteWallpaper,
    }),
    [
      prefs,
      resolvedTheme,
      setTheme,
      toggleTheme,
      hydrated,
      activeImage,
      activeTitle,
      activeCredit,
      activeSourceUrl,
      activeResolution,
      coverSyncTick,
      wallpaperSwitching,
      setAtmosphereEnabled,
      setAutoRotateWallpaper,
      setAutoRotateCovers,
      setAtmosphereBackground,
      nextWallpaper,
      prevWallpaper,
      canPrevWallpaper,
      setParticlesEnabled,
      setWallpaperVeil,
      setSakanaEnabled,
      toggleFavoriteWallpaper,
      isFavoriteWallpaper,
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return ctx;
}
