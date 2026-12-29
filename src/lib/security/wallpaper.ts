import { createHash, randomBytes, randomInt } from "node:crypto";
import { siteConfig } from "@/config/site";
import type { WallpaperCategory, WallpaperItem, WallpaperResponse } from "@/lib/content/types";
import { abortable, fetchVerifiedJson, probeImageMeta, validateImageUrl } from "./url-guard";

const { remoteSources, allowedSourceHosts } = siteConfig.wallpaper;
const POOL_TTL_MS = 180_000;
const TARGET_BUFFER_SIZE = 36;
const MAX_CANDIDATES_PER_SOURCE = 36;
const BATCH_MERGE_GRACE_MS = 450;
const SLOW_ABORT_PENALTY_MS = 1000;

export const MIN_WALLPAPER_WIDTH = 2560;
export const MIN_WALLPAPER_HEIGHT = 1440;
export const MIN_WALLPAPER_ASPECT = 1.35;

/** 服务端严格擦边/NSFW 完整词黑名单（公开全年龄博客兜底） */
export const NSFW_BLOCKED_TAGS = new Set([
  "swimsuit",
  "swimwear",
  "bikini",
  "underwear",
  "panties",
  "cleavage",
  "lingerie",
  "see_through",
  "nude",
  "nipples",
  "uncensored",
  "ecchi",
  "bra",
  "thong",
  "cameltoe",
  "micro_bikini",
  "bodysuit",
  "leotard",
  "no_bra",
  "no_panties",
  "pantyshot",
  "upskirt",
  "ass",
  "pussy",
  "erotic",
  "hentai",
]);

/** 非彩绘/非唯美日系壁纸完整词黑名单（过滤漫画格、线稿、写实/3D/Cosplay/截图/黑边/水印/美漫与猎奇特写，保障全站纯正二次元审美） */
export const NON_WALLPAPER_BLOCKED_TAGS = new Set([
  "comic",
  "4koma",
  "monochrome",
  "greyscale",
  "grayscale",
  "sketch",
  "lineart",
  "meme",
  "3d",
  "realistic",
  "photorealistic",
  "cosplay",
  "photo",
  "western",
  "feet_focus",
  "foot_focus",
  "soles",
  "toes",
  "fetish",
  "street_fighter",
  "cgi",
  "blender",
  "mmd",
  "screenshot",
  "anime_screencap",
  "letterboxed",
  "black_bars",
  "border",
  "framed",
  "watermark",
  "logo",
  "text",
  "english_text",
  "chibi",
  "sprite",
  "pixel_art",
  "mario",
  "princess_peach",
  "split_screen",
  "2koma",
  "multiple_views",
  "inset",
  "horror",
  "blood",
  "gore",
  "guro",
  "creepy",
  "scary",
  "yandere",
  "skull",
  "zombie",
  "demon",
  "dark_persona",
  "furry",
  "anthropomorphic",
  "ai_generated",
  "stable_diffusion",
]);

const MIN_WALLHAVEN_FAVORITES = 20;
const MIN_SAFEBOORU_SCORE = 3;

const WALLHAVEN_ROLLING_TOPLISTS = [
  { topRange: "1M", maxPage: 2 },
  { topRange: "3M", maxPage: 4 },
  { topRange: "1y", maxPage: 10 },
] as const;

const NON_STATIC_IMAGE_EXT = /\.(?:mp4|webm|zip|swf|gif)(?:$|\?)/i;

export interface RemoteWallpaperSource {
  url: string;
  category: Exclude<WallpaperCategory, "all">;
  format: "json" | "redirect";
  title: string;
  /** 单次请求可返回多张壁纸（如 Safebooru.org / Nekosia / Wallhaven 批量接口） */
  batch?: boolean;
}

export interface ResolvedWallpaperCandidate {
  url: string;
  thumbUrl?: string;
  width?: number;
  height?: number;
  title?: string;
  credit?: string;
  sourceUrl?: string;
}

type RemoteCategory = WallpaperCategory;
export type LoadSourceCandidates = (
  source: RemoteWallpaperSource,
  hosts: readonly string[],
  signal: AbortSignal,
  options: { forceRefresh?: boolean },
) => Promise<ResolvedWallpaperCandidate[]>;

type Pool = {
  items: WallpaperItem[];
  cursor: number;
  consumed: number;
  requested: number;
  expires: number;
  buffered: boolean;
};

function getFailureBackoffMs(failures: number): number {
  if (failures < 2) return 0;
  if (failures < 4) return 60_000;
  if (failures < 6) return 300_000;
  return 900_000;
}

export function meetsWallpaperQuality(width?: number, height?: number): boolean {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return false;
  return (
    width >= MIN_WALLPAPER_WIDTH &&
    height >= MIN_WALLPAPER_HEIGHT &&
    width / height >= MIN_WALLPAPER_ASPECT
  );
}

export function formatResolution(width?: number, height?: number): string | undefined {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return undefined;
  return `${Math.round(width)}×${Math.round(height)}`;
}

function normalizeCandidateUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith("//") ? "https:" + trimmed : trimmed;
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * 规范化作品出处链接：仅放行标准 HTTPS 地址，并将 Pixiv 原图直链转为可直达的作品页避免访客 403。
 */
function normalizeSourceUrl(raw: unknown): string | undefined {
  const safe = normalizeCandidateUrl(raw);
  if (!safe) return undefined;
  try {
    const parsed = new URL(safe);
    if (parsed.hostname === "i.pximg.net") {
      const match = parsed.pathname.match(/\/(\d+)_p\d+/);
      if (match) return `https://www.pixiv.net/artworks/${match[1]}`;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

function isStaticImageUrl(url: string): boolean {
  return !NON_STATIC_IMAGE_EXT.test(url);
}

function parsePositiveInt(value: unknown): number | undefined {
  const num = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(num) && num > 0 ? num : undefined;
}

function formatSimpleCredit(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/_/g, " ").trim();
  return cleaned || undefined;
}

/**
 * 从作品出处 URL 提炼简洁可读的画师/作品署名，避免直接展示冗长域名。
 */
function extractCreditFromSourceUrl(sourceUrl?: string): string | undefined {
  if (!sourceUrl) return undefined;
  try {
    const parsed = new URL(sourceUrl);
    if (parsed.hostname === "www.pixiv.net" || parsed.hostname === "pixiv.net") {
      const match = parsed.pathname.match(/\/artworks\/(\d+)/);
      if (match) return `Pixiv #${match[1]}`;
    }
    if (parsed.hostname === "x.com" || parsed.hostname === "twitter.com") {
      const match = parsed.pathname.match(/^\/([A-Za-z0-9_]{1,30})\/status\/\d+/);
      if (match) return `@${match[1]}`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeTagTokens(rawTags: unknown): string[] {
  if (typeof rawTags === "string") {
    return rawTags
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .map(t => t.replace(/-/g, "_"));
  }
  if (Array.isArray(rawTags)) {
    return rawTags
      .filter((t): t is string => typeof t === "string")
      .map(t => t.trim().toLowerCase().replace(/-/g, "_"))
      .filter(Boolean);
  }
  return [];
}

function hasBlockedTag(rawTags: unknown, includeNonWallpaper = false): boolean {
  const tokens = normalizeTagTokens(rawTags);
  for (const token of tokens) {
    if (NSFW_BLOCKED_TAGS.has(token)) return true;
    if (includeNonWallpaper && NON_WALLPAPER_BLOCKED_TAGS.has(token)) return true;
  }
  return false;
}

function parseTopLevelArrayEntry(entry: unknown): ResolvedWallpaperCandidate | null {
  if (typeof entry === "string") {
    const url = normalizeCandidateUrl(entry);
    return url && isStaticImageUrl(url) ? { url } : null;
  }
  if (!entry || typeof entry !== "object") return null;
  const item = entry as Record<string, unknown>;

  // 1. Safebooru.org（Gelbooru 0.2 DAPI JSON 顶层数组结构）
  const isSafebooruOrg =
    "file_url" in item &&
    !("image_width" in item) &&
    !("jpeg_url" in item) &&
    ("directory" in item || "rating" in item);
  if (isSafebooruOrg) {
    if (item.rating !== "general" && item.rating !== "safe") return null;
    if (hasBlockedTag(item.tags, true)) return null;
    const rawScore = item.score;
    const score =
      typeof rawScore === "number"
        ? rawScore
        : typeof rawScore === "string" && rawScore.trim() !== ""
          ? Number(rawScore)
          : undefined;
    if (typeof score === "number" && Number.isFinite(score) && score < MIN_SAFEBOORU_SCORE) {
      return null;
    }

    const url = normalizeCandidateUrl(item.file_url);
    if (!url || !isStaticImageUrl(url)) return null;

    const sampleUrl = normalizeCandidateUrl(item.sample_url);
    const previewUrl = normalizeCandidateUrl(item.preview_url);
    const thumbUrl =
      (sampleUrl && sampleUrl !== url && isStaticImageUrl(sampleUrl) ? sampleUrl : undefined) ??
      (previewUrl && previewUrl !== url && isStaticImageUrl(previewUrl) ? previewUrl : undefined);
    const width = parsePositiveInt(item.width);
    const height = parsePositiveInt(item.height);
    const id = parsePositiveInt(item.id);
    const sourceUrl =
      normalizeSourceUrl(item.source) ??
      (id ? `https://safebooru.org/index.php?page=post&s=view&id=${id}` : undefined);
    const credit = extractCreditFromSourceUrl(sourceUrl);

    return { url, thumbUrl, width, height, credit, sourceUrl };
  }

  // 2. 兼容通用数组条目
  const url = normalizeCandidateUrl(item.path ?? item.url ?? item.imgurl);
  if (!url || !isStaticImageUrl(url)) return null;
  const width = parsePositiveInt(item.dimension_x ?? item.width);
  const height = parsePositiveInt(item.dimension_y ?? item.height);
  const thumbUrl = normalizeCandidateUrl(item.thumbUrl) ?? undefined;
  const title = typeof item.title === "string" && item.title.trim() ? item.title.trim() : undefined;
  const credit = formatSimpleCredit(item.credit);
  const sourceUrl = normalizeSourceUrl(item.sourceUrl ?? item.source);
  return { url, thumbUrl, width, height, title, credit, sourceUrl };
}

function parseNekosiaEntry(entry: unknown): ResolvedWallpaperCandidate | null {
  if (!entry || typeof entry !== "object") return null;
  const item = entry as Record<string, unknown>;
  if (item.rating !== "safe") return null;
  if (hasBlockedTag(item.tags, true)) return null;

  const imageObj = item.image && typeof item.image === "object"
    ? (item.image as Record<string, unknown>)
    : undefined;
  const originalImg = imageObj?.original && typeof imageObj.original === "object"
    ? (imageObj.original as Record<string, unknown>)
    : undefined;
  const compressedImg = imageObj?.compressed && typeof imageObj.compressed === "object"
    ? (imageObj.compressed as Record<string, unknown>)
    : undefined;

  const url = normalizeCandidateUrl(originalImg?.url);
  if (!url || !isStaticImageUrl(url)) return null;
  const compressedUrl = normalizeCandidateUrl(compressedImg?.url);
  const thumbUrl =
    compressedUrl && compressedUrl !== url && isStaticImageUrl(compressedUrl)
      ? compressedUrl
      : undefined;

  const metaObj = item.metadata && typeof item.metadata === "object"
    ? (item.metadata as Record<string, unknown>)
    : undefined;
  const originalMeta = metaObj?.original && typeof metaObj.original === "object"
    ? (metaObj.original as Record<string, unknown>)
    : undefined;
  const width = parsePositiveInt(originalMeta?.width);
  const height = parsePositiveInt(originalMeta?.height);

  const sourceObj = item.source && typeof item.source === "object"
    ? (item.source as Record<string, unknown>)
    : undefined;
  const sourceUrl = normalizeSourceUrl(sourceObj?.url);

  const attribution = item.attribution && typeof item.attribution === "object"
    ? (item.attribution as Record<string, unknown>)
    : undefined;
  const artist = attribution?.artist && typeof attribution.artist === "object"
    ? (attribution.artist as Record<string, unknown>)
    : undefined;
  const credit =
    formatSimpleCredit(artist?.username) ??
    extractCreditFromSourceUrl(sourceUrl);

  return { url, thumbUrl, width, height, credit, sourceUrl };
}

/**
 * 解析主流高分壁纸 JSON 响应（支持 Safebooru.org 顶层数组、Nekosia API v1、Wallhaven v1、精选 Manifest 及兼容单图结构）。
 */
export function parseJsonCandidates(payload: unknown): ResolvedWallpaperCandidate[] {
  if (!payload || typeof payload !== "object") return [];

  // 0. 顶层 JSON 数组（Safebooru.org）：按同目录相邻 ID (±20) 去重避免同画师表情差分连出
  if (Array.isArray(payload)) {
    const items: ResolvedWallpaperCandidate[] = [];
    const seenSafebooruDirs = new Map<string, number[]>();
    for (const entry of payload) {
      const parsed = parseTopLevelArrayEntry(entry);
      if (!parsed) continue;
      if (entry && typeof entry === "object" && "directory" in entry && "id" in entry) {
        const rec = entry as Record<string, unknown>;
        const dir = String(rec.directory ?? "");
        const numId = Number(rec.id);
        if (dir && Number.isFinite(numId) && numId > 0) {
          const prevIds = seenSafebooruDirs.get(dir) ?? [];
          if (prevIds.some((prev) => Math.abs(prev - numId) <= 20)) continue;
          prevIds.push(numId);
          seenSafebooruDirs.set(dir, prevIds);
        }
      }
      items.push(parsed);
    }
    return items;
  }

  const record = payload as Record<string, unknown>;

  // 1. Nekosia API v1: { success: true, images: [{ image: { original, compressed }, metadata, attribution, source, rating, tags }] }
  if (Array.isArray(record.images)) {
    const items: ResolvedWallpaperCandidate[] = [];
    for (const entry of record.images) {
      const parsed = parseNekosiaEntry(entry);
      if (parsed) items.push(parsed);
    }
    return items;
  }

  // 2. Wallhaven API v1 及精选清单格式: { data: [{ path, url, thumbs: { large }, dimension_x, dimension_y, id }] }
  if (Array.isArray(record.data)) {
    const items: ResolvedWallpaperCandidate[] = [];
    for (const entry of record.data) {
      if (typeof entry === "string") {
        const url = normalizeCandidateUrl(entry);
        if (url && isStaticImageUrl(url)) items.push({ url });
        continue;
      }
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      // 线上 Wallhaven 热度接口附带 favorites 时强制剔除低人气杂图，仅留高热度精品
      if (
        typeof item.favorites === "number" &&
        Number.isFinite(item.favorites) &&
        item.favorites < MIN_WALLHAVEN_FAVORITES
      ) {
        continue;
      }
      const hasWallhavenPath = typeof item.path === "string" && item.path.trim().length > 0;
      const url = normalizeCandidateUrl(item.path ?? item.url ?? item.imgurl);
      if (!url || !isStaticImageUrl(url)) continue;
      const thumbs = item.thumbs && typeof item.thumbs === "object"
        ? (item.thumbs as Record<string, unknown>)
        : undefined;
      const thumbUrl = normalizeCandidateUrl(thumbs?.large ?? thumbs?.original ?? item.thumbUrl) ?? undefined;
      const width = parsePositiveInt(item.dimension_x ?? item.width);
      const height = parsePositiveInt(item.dimension_y ?? item.height);
      const id = typeof item.id === "string" && item.id ? item.id : undefined;
      const credit = formatSimpleCredit(item.credit) ?? (id ? `Wallhaven #${id}` : undefined);
      const sourceUrl =
        normalizeSourceUrl(
          hasWallhavenPath
            ? (item.url ?? item.sourceUrl ?? item.source)
            : (item.sourceUrl ?? item.source),
        ) ?? (hasWallhavenPath && id ? `https://wallhaven.cc/w/${id}` : undefined);
      items.push({
        url,
        thumbUrl,
        width,
        height,
        title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : undefined,
        credit,
        sourceUrl,
      });
    }
    return items;
  }

  // 3. 批量图片数组格式: { pic: string[] }
  if (Array.isArray(record.pic)) {
    return record.pic
      .map(entry => normalizeCandidateUrl(entry))
      .filter((url): url is string => Boolean(url && isStaticImageUrl(url)))
      .map(url => ({ url }));
  }

  // 4. 单图 JSON 对象兼容格式
  const url = normalizeCandidateUrl(
    record.url ?? record.imgurl ?? record.img ?? record.acgurl ?? record.data,
  );
  if (!url || !isStaticImageUrl(url)) return [];
  const width = parsePositiveInt(record.width ?? record.dimension_x);
  const height = parsePositiveInt(record.height ?? record.dimension_y);
  const thumbUrl = normalizeCandidateUrl(record.thumbUrl) ?? undefined;
  const credit = formatSimpleCredit(record.credit);
  const sourceUrl = normalizeSourceUrl(record.sourceUrl ?? record.source);
  return [{ url, thumbUrl, width, height, credit, sourceUrl }];
}

export function buildRequestUrl(source: RemoteWallpaperSource, forceRefresh?: boolean): string {
  const parsed = new URL(source.url);
  if (parsed.hostname === "safebooru.org" && parsed.pathname === "/index.php") {
    if (forceRefresh || !parsed.searchParams.has("pid")) {
      const tags = (parsed.searchParams.get("tags") ?? "").toLowerCase();
      // 高分排序源仅取最高分前 3 页避免落入低分区；常规源维持原安全页范围
      const maxPidExclusive = tags.includes("sort:score:desc")
        ? 3
        : tags.includes("scenery")
          ? 15
          : 17;
      parsed.searchParams.set("pid", String(randomInt(0, maxPidExclusive)));
    }
    return parsed.href;
  }
  if (parsed.hostname === "wallhaven.cc" && parsed.pathname.startsWith("/api/v1/search")) {
    const sorting = (parsed.searchParams.get("sorting") ?? "").toLowerCase();
    if (sorting === "toplist") {
      // 在本月 / 季度 / 年度热榜间动态轮换，持续引入当季新番与画师新作活水
      const windowCfg =
        WALLHAVEN_ROLLING_TOPLISTS[randomInt(0, WALLHAVEN_ROLLING_TOPLISTS.length)]!;
      parsed.searchParams.set("topRange", windowCfg.topRange);
      parsed.searchParams.set("page", String(randomInt(1, windowCfg.maxPage + 1)));
      return parsed.href;
    }
    if (sorting === "favorites") {
      // 保留收藏排行并拉宽深池：日系少女前 120 页（2,880 张 ★50+），日系晴空前 45 页（1,080 张 ★45+）
      const q = (parsed.searchParams.get("q") ?? "").toLowerCase();
      const maxPage = q.includes("sky") ? 45 : 120;
      parsed.searchParams.set("page", String(randomInt(1, maxPage + 1)));
      return parsed.href;
    }
    if (forceRefresh) {
      parsed.searchParams.set("sorting", "random");
      parsed.searchParams.set("seed", randomBytes(3).toString("hex"));
    }
    return parsed.href;
  }
  return source.url;
}

/**
 * 默认上游加载器：严格执行 SSRF 校验（批内同域名去重），并对未附带可信分辨率的图源流式读取头部像素尺寸。
 */
export async function loadRemoteSourceCandidates(
  source: RemoteWallpaperSource,
  hosts: readonly string[],
  signal: AbortSignal,
  options: { forceRefresh?: boolean } = {},
): Promise<ResolvedWallpaperCandidate[]> {
  if (source.format === "redirect") {
    const probed = await probeImageMeta(source.url, hosts, signal);
    return [{ url: probed.url, width: probed.width, height: probed.height }];
  }

  const requestUrl = buildRequestUrl(source, options.forceRefresh);
  const payload = await fetchVerifiedJson(requestUrl, hosts, signal);
  const parsed = parseJsonCandidates(payload);
  if (!parsed.length) throw new Error("上游未返回可用壁纸条目");

  const verified: ResolvedWallpaperCandidate[] = [];
  const verifiedHosts = new Set<string>();

  const ensureSafeImageUrl = async (rawUrl: string): Promise<string> => {
    const parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password || parsedUrl.port) {
      throw new Error("图源需要使用标准 HTTPS 地址");
    }
    if (!verifiedHosts.has(parsedUrl.hostname)) {
      await validateImageUrl(parsedUrl, signal);
      verifiedHosts.add(parsedUrl.hostname);
    }
    return parsedUrl.href;
  };

  for (const candidate of parsed) {
    if (verified.length >= MAX_CANDIDATES_PER_SOURCE) break;
    signal.throwIfAborted();
    if (candidate.width && candidate.height) {
      // JSON 已携带明确分辨率时先过 2K+ 门槛，再校验公网 HTTPS 地址避免 SSRF。
      if (!meetsWallpaperQuality(candidate.width, candidate.height)) continue;
      try {
        const safeUrl = await ensureSafeImageUrl(candidate.url);
        let safeThumb: string | undefined;
        if (candidate.thumbUrl) {
          safeThumb = await ensureSafeImageUrl(candidate.thumbUrl);
        }
        verified.push({ ...candidate, url: safeUrl, thumbUrl: safeThumb });
      } catch {
        continue;
      }
    } else {
      // JSON 未提供分辨率时，流式读取图片头部真实宽高（≤128KB）并执行严格像素门槛拦截。
      try {
        const probed = await probeImageMeta(candidate.url, null, signal);
        if (!meetsWallpaperQuality(probed.width, probed.height)) continue;
        verified.push({
          ...candidate,
          url: probed.url,
          width: probed.width,
          height: probed.height,
        });
      } catch {
        continue;
      }
    }
  }
  return verified;
}

function toWallpaperItem(
  candidate: ResolvedWallpaperCandidate,
  source: RemoteWallpaperSource,
): WallpaperItem {
  return {
    id: "remote-" + createHash("sha256").update(candidate.url).digest("hex").slice(0, 20),
    url: candidate.url,
    ...(candidate.thumbUrl ? { thumbUrl: candidate.thumbUrl } : {}),
    source: "remote",
    category: source.category,
    title: candidate.title || source.title,
    ...(candidate.credit ? { credit: candidate.credit } : {}),
    ...(candidate.sourceUrl ? { sourceUrl: candidate.sourceUrl } : {}),
    width: candidate.width,
    height: candidate.height,
    resolution: formatResolution(candidate.width, candidate.height),
  };
}

function interleaveByHost(sources: readonly RemoteWallpaperSource[]): RemoteWallpaperSource[] {
  const byHost = new Map<string, RemoteWallpaperSource[]>();
  for (const s of sources) {
    const host = new URL(s.url).hostname;
    const list = byHost.get(host) ?? [];
    list.push(s);
    byHost.set(host, list);
  }
  const groups = [...byHost.values()];
  if (groups.length > 1) {
    const shift = randomInt(0, groups.length);
    const rotated = [...groups.slice(shift), ...groups.slice(0, shift)];
    groups.length = 0;
    groups.push(...rotated);
  }
  const ordered: RemoteWallpaperSource[] = [];
  let depth = 0;
  for (;;) {
    let pushed = false;
    for (const group of groups) {
      if (depth < group.length) {
        ordered.push(group[depth]);
        pushed = true;
      }
    }
    if (!pushed) break;
    depth++;
  }
  return ordered;
}

function mergeBucketsInterleaved(buckets: readonly WallpaperItem[][], limit: number): WallpaperItem[] {
  const merged: WallpaperItem[] = [];
  const seen = new Set<string>();
  let depth = 0;
  while (merged.length < limit) {
    let anyAtDepth = false;
    for (const bucket of buckets) {
      if (depth < bucket.length) {
        anyAtDepth = true;
        const item = bucket[depth];
        if (!seen.has(item.url)) {
          seen.add(item.url);
          merged.push(item);
          if (merged.length >= limit) break;
        }
      }
    }
    if (!anyAtDepth) break;
    depth++;
  }
  return merged;
}

function response(items: WallpaperItem[], sourceMode: WallpaperResponse["sourceMode"], degraded: boolean): WallpaperResponse {
  return { items, images: items.map(item => item.url), sourceMode, degraded, asOf: new Date().toISOString() };
}

export class WallpaperGallery {
  private readonly pools = new Map<RemoteCategory, Pool>();
  private readonly pending = new Map<RemoteCategory, Promise<Pool>>();
  private readonly failures = new Map<string, { count: number; retryAt: number }>();
  private active = 0;
  private readonly waiting = new Set<() => void>();

  constructor(
    private readonly load: LoadSourceCandidates = loadRemoteSourceCandidates,
    private readonly sources: readonly RemoteWallpaperSource[] = remoteSources,
    private readonly hosts: readonly string[] = allowedSourceHosts,
  ) {}

  private async acquire(signal: AbortSignal) {
    while (this.active >= 4) {
      let wake!: () => void;
      const slot = new Promise<void>(resolve => { wake = resolve; });
      this.waiting.add(wake);
      try { await abortable(slot, signal); }
      finally { this.waiting.delete(wake); }
    }
    signal.throwIfAborted();
    this.active++;
  }

  private async fetchBatchPool(
    sources: readonly RemoteWallpaperSource[],
    count: number,
    batch: AbortSignal,
    forceRefresh?: boolean,
  ): Promise<WallpaperItem[]> {
    const ordered = interleaveByHost(sources);
    const uniqueHostCount = new Set(ordered.map(s => new URL(s.url).hostname)).size;
    const workerCount = Math.min(ordered.length, uniqueHostCount > 1 ? Math.min(uniqueHostCount, 3) : 1, 4);
    const buckets: WallpaperItem[][] = [];
    const collectedUrls = new Set<string>();
    const failedHosts = new Set<string>();
    const graceController = new AbortController();
    let graceTimer: ReturnType<typeof setTimeout> | null = null;
    let cursor = 0;
    let failedAttempts = 0;
    let qualitySkips = 0;
    let activeWorkers = 0;
    const maxFailedAttempts = ordered.length * 2;
    const maxQualitySkips = Math.max(count * 2, ordered.length * 2);

    const recordFailure = (sourceUrl: string) => {
      const failures = (this.failures.get(sourceUrl)?.count ?? 0) + 1;
      const backoff = getFailureBackoffMs(failures);
      this.failures.set(sourceUrl, { count: failures, retryAt: backoff > 0 ? Date.now() + backoff : 0 });
    };

    const pickHealthySource = () => {
      const now = Date.now();
      for (let i = 0; i < ordered.length; i++) {
        const candidate = ordered[cursor++ % ordered.length];
        const host = new URL(candidate.url).hostname;
        // 多主机场景下本批已失败的主机立即避让，避免重复撞死超时源；单主机允许按配额重试直至触发熔断
        if (uniqueHostCount > 1 && failedHosts.has(host)) continue;
        if ((this.failures.get(candidate.url)?.retryAt ?? 0) <= now) {
          return candidate;
        }
      }
      return null;
    };

    const worker = async () => {
      while (
        failedAttempts < maxFailedAttempts &&
        qualitySkips < maxQualitySkips &&
        !batch.aborted &&
        !graceController.signal.aborted
      ) {
        if (collectedUrls.size >= count && (buckets.length >= workerCount || cursor >= ordered.length)) {
          break;
        }
        // 第一轮并发每条不同主机先各执行一次；已有足量结果则不再新开轮次
        if (collectedUrls.size >= count && cursor >= workerCount) {
          break;
        }
        const source = pickHealthySource();
        if (!source) break;

        const host = new URL(source.url).hostname;
        const attemptSignal = AbortSignal.any([batch, graceController.signal]);
        try { await this.acquire(attemptSignal); }
        catch { break; }

        activeWorkers++;
        const startedAt = Date.now();
        try {
          const signal = AbortSignal.any([batch, graceController.signal, AbortSignal.timeout(3500)]);
          const candidates = await abortable(
            this.load(source, this.hosts, signal, { forceRefresh }),
            signal,
          );
          this.failures.delete(source.url);
          const bucket: WallpaperItem[] = [];
          for (const candidate of candidates) {
            if (!meetsWallpaperQuality(candidate.width, candidate.height)) continue;
            if (collectedUrls.has(candidate.url)) continue;
            collectedUrls.add(candidate.url);
            bucket.push(toWallpaperItem(candidate, source));
          }
          if (bucket.length > 0) {
            buckets.push(bucket);
            if (
              collectedUrls.size >= count &&
              uniqueHostCount > 1 &&
              activeWorkers > 1 &&
              graceTimer === null
            ) {
              // 已有足量图时给其余并发主机 450ms 合并宽限，兼顾海外多源混合与国内极速返回
              graceTimer = setTimeout(() => {
                graceTimer = null;
                graceController.abort(new Error("batch-grace-elapsed"));
              }, BATCH_MERGE_GRACE_MS);
            }
          } else {
            qualitySkips++;
          }
          // 单源批量模式拿到首批后如已满立即结束；多主机并发时本 worker 完成一轮即交还控制权
          if (collectedUrls.size >= count) break;
        } catch {
          if (graceController.signal.aborted && !batch.aborted) {
            // 因宽限结束被主动取消的慢挂起主机：耗时超过阈值才记失败，防止国内持续拖慢
            if (Date.now() - startedAt >= SLOW_ABORT_PENALTY_MS) {
              failedHosts.add(host);
              recordFailure(source.url);
            }
            break;
          }
          failedAttempts++;
          failedHosts.add(host);
          recordFailure(source.url);
        } finally {
          activeWorkers--;
          this.active--;
          const waiting = this.waiting.values().next().value;
          if (waiting) {
            this.waiting.delete(waiting);
            waiting();
          }
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: workerCount }, worker));
    } finally {
      if (graceTimer !== null) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
    }
    return mergeBucketsInterleaved(buckets, Math.max(count, TARGET_BUFFER_SIZE));
  }

  private async fetchPool(category: RemoteCategory, count: number, forceRefresh?: boolean): Promise<Pool> {
    const batch = AbortSignal.timeout(6000);
    const sources = this.sources.filter(s => category === "all" || s.category === category);

    if (sources.length && sources.every(s => s.batch)) {
      const results = await this.fetchBatchPool(sources, count, batch, forceRefresh);
      const pool: Pool = {
        items: results,
        cursor: 0,
        consumed: 0,
        requested: count,
        // 空池/全失败时使用 60s 短 TTL 与首个熔断窗口对齐，避免 60s 恢复后仍命中空缓存
        expires: Date.now() + (results.length > 0 ? POOL_TTL_MS : 60_000),
        buffered: true,
      };
      this.pools.set(category, pool);
      return pool;
    }

    const offset = Math.floor(Math.random() * Math.max(1, sources.length));
    const results: WallpaperItem[] = [];
    let cursor = 0;
    let inFlight = 0;
    let failedAttempts = 0;
    let qualitySkips = 0;
    const maxFailedAttempts = sources.length * 2;
    const maxQualitySkips = Math.max(count * 2, sources.length * 2);

    const pickHealthySource = () => {
      const now = Date.now();
      for (let i = 0; i < sources.length; i++) {
        const candidate = sources[(offset + cursor++) % sources.length];
        if ((this.failures.get(candidate.url)?.retryAt ?? 0) <= now) {
          return candidate;
        }
      }
      return null;
    };

    const worker = async () => {
      while (
        results.length + inFlight < count &&
        failedAttempts < maxFailedAttempts &&
        qualitySkips < maxQualitySkips &&
        !batch.aborted
      ) {
        const source = pickHealthySource();
        if (!source) break;
        inFlight++;
        try { await this.acquire(batch); }
        catch {
          inFlight--;
          break;
        }
        try {
          if (results.length >= count) break;
          const signal = AbortSignal.any([batch, AbortSignal.timeout(3500)]);
          const candidates = await abortable(
            this.load(source, this.hosts, signal, { forceRefresh }),
            signal,
          );
          this.failures.delete(source.url);
          let added = 0;
          for (const candidate of candidates) {
            if (results.length >= count) break;
            if (!meetsWallpaperQuality(candidate.width, candidate.height)) continue;
            if (results.some(item => item.url === candidate.url)) continue;
            results.push(toWallpaperItem(candidate, source));
            added++;
          }
          // 上游响应正常但返回低清/重复图：只消耗过滤重试配额，不误触发故障熔断。
          if (added === 0) qualitySkips++;
        } catch {
          failedAttempts++;
          const failures = (this.failures.get(source.url)?.count ?? 0) + 1;
          const backoff = getFailureBackoffMs(failures);
          this.failures.set(source.url, { count: failures, retryAt: backoff > 0 ? Date.now() + backoff : 0 });
        } finally {
          inFlight--;
          this.active--;
          const waiting = this.waiting.values().next().value;
          if (waiting) {
            this.waiting.delete(waiting);
            waiting();
          }
        }
      }
    };

    const workerCount = Math.min(count, 4);
    if (sources.length) await Promise.all(Array.from({ length: workerCount }, worker));
    const pool: Pool = {
      items: results,
      cursor: 0,
      consumed: 0,
      requested: count,
      expires: Date.now() + (results.length > 0 ? POOL_TTL_MS : 60_000),
      buffered: false,
    };
    this.pools.set(category, pool);
    return pool;
  }

  /**
   * 富余缓冲池余量不足时后台静默补货（不阻塞当前刷新响应，吞掉异常避免 unhandledRejection）。
   * 补货成功后将新图去重追加到尚未消费的余量之后，确保后续刷新连续毫秒级出新图且不重复。
   */
  private triggerBackgroundRefill(category: RemoteCategory, count: number) {
    if (this.pending.has(category)) return;
    const prevPool = this.pools.get(category);
    const work = (async (): Promise<Pool> => {
      const batch = AbortSignal.timeout(6000);
      const sources = this.sources.filter(s => category === "all" || s.category === category);
      const fetched = sources.length && sources.every(s => s.batch)
        ? await this.fetchBatchPool(sources, count, batch, true)
        : [];
      const current = this.pools.get(category);
      const activePool = current ?? prevPool;
      const now = Date.now();
      if (!fetched.length && activePool && activePool.expires > now) {
        return activePool;
      }
      const unread = activePool && activePool.expires > now
        ? activePool.items.slice(activePool.consumed)
        : [];
      const recentUrls = new Set(activePool?.items.map(i => i.url) ?? []);
      const merged = [...unread];
      const mergedUrls = new Set(unread.map(i => i.url));
      // 优先追加未出现过的全新 2K+ 图片，必要时补足
      for (const item of fetched) {
        if (!recentUrls.has(item.url) && !mergedUrls.has(item.url)) {
          mergedUrls.add(item.url);
          merged.push(item);
        }
      }
      for (const item of fetched) {
        if (merged.length >= TARGET_BUFFER_SIZE) break;
        if (!mergedUrls.has(item.url)) {
          mergedUrls.add(item.url);
          merged.push(item);
        }
      }
      const nextPool: Pool = {
        items: merged.slice(0, TARGET_BUFFER_SIZE * 2),
        cursor: 0,
        consumed: 0,
        requested: Math.max(count, activePool?.requested ?? count),
        expires: now + (merged.length > 0 ? POOL_TTL_MS : 60_000),
        buffered: true,
      };
      this.pools.set(category, nextPool);
      return nextPool;
    })();
    this.pending.set(category, work);
    void work
      .catch(() => undefined)
      .finally(() => {
        if (this.pending.get(category) === work) this.pending.delete(category);
      });
  }

  async get(
    category: WallpaperCategory,
    count: number,
    options: { forceRefresh?: boolean } = {},
  ): Promise<WallpaperResponse> {
    const now = Date.now();
    const existing = this.pools.get(category);

    // 毫秒级刷新路径：富余批量缓冲池未过期且剩余未消费图片 >= count，直接切出全新不重复批次
    if (options.forceRefresh && existing && existing.buffered && existing.expires > now) {
      const nextCursor = existing.consumed;
      if (existing.items.length - nextCursor >= count) {
        const slice = existing.items.slice(nextCursor, nextCursor + count);
        existing.cursor = nextCursor;
        existing.consumed = nextCursor + slice.length;
        existing.requested = Math.max(existing.requested, count);
        // 切完后剩余不足一批时异步静默补货，确保下一次刷新依然毫秒级出新图
        if (existing.items.length - existing.consumed < count) {
          this.triggerBackgroundRefill(category, count);
        }
        return response(slice, "remote", slice.length < count);
      }
    }

    let pool: Pool | undefined = options.forceRefresh ? undefined : existing;
    if (pool && (pool.expires <= now || (pool.items.length - pool.cursor < count && pool.requested < count))) {
      pool = undefined;
    }

    if (!pool) {
      const pending = options.forceRefresh && !existing?.buffered
        ? undefined
        : this.pending.get(category);
      if (pending) {
        pool = await pending;
      } else {
        const work = this.fetchPool(category, count, options.forceRefresh);
        this.pending.set(category, work);
        try { pool = await work; }
        finally {
          if (this.pending.get(category) === work) this.pending.delete(category);
        }
      }
    }

    const start = pool.buffered ? pool.cursor : 0;
    const remote = pool.items.slice(start, start + count);
    if (pool.buffered) {
      pool.consumed = Math.max(pool.consumed, start + remote.length);
      pool.requested = Math.max(pool.requested, count);
      // 富余池存在未满一批的尾巴余量时，后台静默追加补货，确保下一次刷新直接毫秒级命中
      if (pool.items.length > count && pool.items.length - pool.consumed < count) {
        this.triggerBackgroundRefill(category, count);
      }
    }
    return response(remote, "remote", remote.length < count);
  }
}

const GALLERY_SINGLETON_KEY = Symbol.for("aijiang.wallpaperGallery");
const globalForWallpaper = globalThis as typeof globalThis & {
  [GALLERY_SINGLETON_KEY]?: WallpaperGallery;
};

export const wallpaperGallery =
  globalForWallpaper[GALLERY_SINGLETON_KEY] ??
  (globalForWallpaper[GALLERY_SINGLETON_KEY] = new WallpaperGallery());
