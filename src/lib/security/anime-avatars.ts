import { randomInt } from "node:crypto";
import { fetchVerifiedJson } from "./url-guard";
import { NON_WALLPAPER_BLOCKED_TAGS, NSFW_BLOCKED_TAGS } from "./wallpaper";

export interface OnlineAnimeAvatar {
  id: string;
  /** 高清样本/压缩图（850px 左右，圆形吧唧加载快且锐利、零 ORB） */
  sampleUrl: string;
  /** 原图直链（样本图报错时回退） */
  url: string;
  /** 缩略图兜底 */
  thumbUrl: string;
  /** 柔和来源标签（用于 alt 描述） */
  label: string;
}

export interface AnimeAvatarResponse {
  items: OnlineAnimeAvatar[];
  asOf: string;
}

const SAFEBOORU_HOSTS = ["safebooru.org"] as const;
const NEKOSIA_HOSTS = ["api.nekosia.cat"] as const;

/** 现代日系萌系高质分类池（画风清透柔和，杜绝暗黑/惊悚/欧美/福瑞） */
const NEKOSIA_ANIME_CATEGORIES = [
  "cute",
  "catgirl",
  "foxgirl",
  "vtuber",
  "blue-archive",
  "girl",
] as const;

const POOL_TTL_MS = 180_000;
const REFILL_THRESHOLD = 24;
const MAX_POOL_SIZE = 72;
const REQUEST_TIMEOUT_MS = 6500;
const ADJACENT_ID_GAP = 40;
const NON_STATIC_EXT = /\.(?:mp4|webm|zip|swf|gif)(?:$|\?)/i;

/** 头像额外排除词：排除背影、白底素立绘、对话气泡与设定表，仅留高质量有光影氛围的彩绘二次元人像 */
const AVATAR_EXTRA_BLOCKED_TAGS = new Set([
  "from_behind",
  "back",
  "silhouette",
  "white_background",
  "simple_background",
  "transparent_background",
  "chibi_inset",
  "character_sheet",
  "reference_sheet",
  "turnaround",
  "dakimakura_(medium)",
  "bodypillow",
  "bed_sheet",
  "merchandise",
  "cover",
  "cover_page",
  "cd_cover",
  "speech_bubble",
  "japanese_text",
  "horror",
  "blood",
  "gore",
  "creepy",
  "yandere",
  "furry",
  "anthropomorphic",
  "swimwear",
  "dark",
]);

function hasBlockedAvatarTag(rawTags: unknown): boolean {
  if (typeof rawTags === "string") {
    const words = rawTags.toLowerCase().split(/\s+/);
    for (const word of words) {
      if (
        NSFW_BLOCKED_TAGS.has(word) ||
        NON_WALLPAPER_BLOCKED_TAGS.has(word) ||
        AVATAR_EXTRA_BLOCKED_TAGS.has(word)
      ) {
        return true;
      }
    }
    return false;
  }
  if (Array.isArray(rawTags)) {
    for (const entry of rawTags) {
      if (typeof entry !== "string") continue;
      const word = entry.trim().toLowerCase().replace(/\s+/g, "_");
      if (
        NSFW_BLOCKED_TAGS.has(word) ||
        NON_WALLPAPER_BLOCKED_TAGS.has(word) ||
        AVATAR_EXTRA_BLOCKED_TAGS.has(word)
      ) {
        return true;
      }
    }
  }
  return false;
}

function replaceExtWithJpg(filename: string): string {
  return filename.replace(/\.[^.]+$/, ".jpg");
}

function isSafeHttpsUrl(value: unknown): value is string {
  return typeof value === "string" && /^https:\/\/[^\s]+$/i.test(value.trim());
}

function shuffleInPlace<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = list[i]!;
    list[i] = list[j]!;
    list[j] = tmp;
  }
  return list;
}

/**
 * 解析并安全过滤 Safebooru.org 高分辨率彩绘二次元人像：
 * - 强制 rating: general/safe、宽高 >= 500px、比例 [0.55, 1.55]；
 * - 过滤白底立绘/对白文字/漫画/NSFW，并按上传目录与相邻 ID(±40) 去重避免同批差分撞图。
 */
export function parseSafebooruAnimeAvatars(
  payload: unknown
): OnlineAnimeAvatar[] {
  if (!Array.isArray(payload)) return [];

  const usedDirs = new Set<string>();
  const keptIds: number[] = [];
  const results: OnlineAnimeAvatar[] = [];

  for (const raw of payload) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;

    const rating =
      typeof item.rating === "string" ? item.rating.toLowerCase() : "";
    if (rating !== "general" && rating !== "safe") continue;
    if (hasBlockedAvatarTag(item.tags)) continue;

    const id = item.id !== undefined ? String(item.id) : "";
    const numericId = Number(item.id);
    const directory =
      typeof item.directory === "string" || typeof item.directory === "number"
        ? String(item.directory).trim()
        : "";
    const image = typeof item.image === "string" ? item.image.trim() : "";
    if (!id || !directory || !image || NON_STATIC_EXT.test(image)) continue;

    if (
      !/^[a-zA-Z0-9/_-]+$/.test(directory) ||
      !/^[a-zA-Z0-9._-]+$/.test(image)
    ) {
      continue;
    }

    const width = Number(item.width);
    const height = Number(item.height);
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width < 500 ||
      height < 500
    ) {
      continue;
    }
    const aspect = width / height;
    if (aspect < 0.55 || aspect > 1.55) continue;

    if (usedDirs.has(directory)) continue;
    if (
      Number.isFinite(numericId) &&
      numericId > 0 &&
      keptIds.some((prev) => Math.abs(prev - numericId) <= ADJACENT_ID_GAP)
    ) {
      continue;
    }
    usedDirs.add(directory);
    if (Number.isFinite(numericId) && numericId > 0) keptIds.push(numericId);

    const baseUrl = `https://safebooru.org/images/${directory}/${image}`;
    const jpgName = replaceExtWithJpg(image);
    const sampleUrl = item.sample
      ? `https://safebooru.org/samples/${directory}/sample_${jpgName}`
      : baseUrl;
    const thumbUrl = `https://safebooru.org/thumbnails/${directory}/thumbnail_${jpgName}`;

    results.push({
      id: `sb-${id}`,
      sampleUrl,
      url: baseUrl,
      thumbUrl,
      label: "二次元角色人像",
    });
  }

  return results;
}

/**
 * 解析并安全过滤 Nekosia API v1（零 ORB、现代高饱和二次元插画）：
 * - 强制 rating: safe 且排除 NSFW/非彩绘标签，校验分辨率 >= 500px 且比例适合圆形头像裁切。
 */
export function parseNekosiaAnimeAvatars(
  payload: unknown
): OnlineAnimeAvatar[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const rawList = Array.isArray(root.images)
    ? root.images
    : root.image
      ? [root]
      : [];

  const results: OnlineAnimeAvatar[] = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;

    const rating =
      typeof item.rating === "string" ? item.rating.toLowerCase() : "safe";
    if (rating !== "safe" && rating !== "general") continue;
    if (hasBlockedAvatarTag(item.tags)) continue;

    const imageObj = item.image as Record<string, unknown> | undefined;
    const original = imageObj?.original as Record<string, unknown> | undefined;
    const compressed = imageObj?.compressed as
      | Record<string, unknown>
      | undefined;

    const origUrl = original?.url;
    const compUrl = compressed?.url;
    if (!isSafeHttpsUrl(origUrl) || NON_STATIC_EXT.test(origUrl)) continue;

    const meta = item.metadata as Record<string, unknown> | undefined;
    const origMeta = meta?.original as Record<string, unknown> | undefined;
    const width = Number(origMeta?.width);
    const height = Number(origMeta?.height);
    if (
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      if (width < 500 || height < 500) continue;
      const aspect = width / height;
      if (aspect < 0.55 || aspect > 1.55) continue;
    }

    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : origUrl.slice(-16);
    const sampleUrl = isSafeHttpsUrl(compUrl) ? compUrl.trim() : origUrl.trim();

    results.push({
      id: `nk-${id}`,
      sampleUrl,
      url: origUrl.trim(),
      thumbUrl: sampleUrl,
      label: "二次元角色插画",
    });
  }

  return results;
}

interface AvatarPoolState {
  items: OnlineAnimeAvatar[];
  cursor: number;
  expiresAt: number;
  inflight: Promise<void> | null;
}

const POOL_KEY = Symbol.for("aijiang.animeTagAvatarsPool.v1");

function getPoolState(): AvatarPoolState {
  const g = globalThis as Record<symbol, AvatarPoolState | undefined>;
  if (!g[POOL_KEY]) {
    g[POOL_KEY] = { items: [], cursor: 0, expiresAt: 0, inflight: null };
  }
  return g[POOL_KEY]!;
}

async function fetchFreshAvatarBatch(): Promise<OnlineAnimeAvatar[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  // 随机抽取 3 个现代日系萌系分类并发拉取，彻底避开暗黑/恐怖/福瑞/欧美杂风
  const pickedCategories = shuffleInPlace([...NEKOSIA_ANIME_CATEGORIES]).slice(0, 3);
  const nekosiaUrls = pickedCategories.map(
    (category) =>
      `https://api.nekosia.cat/api/v1/images/random?count=20&category=${encodeURIComponent(category)}`
  );

  try {
    const settled = await Promise.allSettled(
      nekosiaUrls.map((url) =>
        fetchVerifiedJson(url, NEKOSIA_HOSTS, controller.signal).then(
          parseNekosiaAnimeAvatars
        )
      )
    );

    const seen = new Set<string>();
    const combined: OnlineAnimeAvatar[] = [];
    for (const res of settled) {
      if (res.status !== "fulfilled") continue;
      for (const item of res.value) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        combined.push(item);
      }
    }

    // 仅当 Nekosia 全线异常不可达时，兜底回退到 Safebooru 最高分清透日系人像前 3 页
    if (combined.length === 0) {
      const pid = randomInt(0, 3);
      const sbFallbackUrl = `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=36&pid=${pid}&tags=1girl+solo+portrait+smile+highres+rating%3Ageneral+sort%3Ascore%3Adesc+-comic+-monochrome+-greyscale+-white_background+-text+-japanese_text+-speech_bubble+-3d+-blood+-horror+-gore+-yandere+-dark+-furry+-ai_generated`;
      const fallback = await fetchVerifiedJson(
        sbFallbackUrl,
        SAFEBOORU_HOSTS,
        controller.signal
      )
        .then(parseSafebooruAnimeAvatars)
        .catch(() => [] as OnlineAnimeAvatar[]);
      for (const item of fallback) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        combined.push(item);
      }
    }

    return shuffleInPlace(combined);
  } finally {
    clearTimeout(timer);
  }
}

function triggerRefill(state: AvatarPoolState): Promise<void> {
  if (state.inflight) return state.inflight;

  state.inflight = fetchFreshAvatarBatch()
    .then((fresh) => {
      if (fresh.length === 0) return;
      const existingIds = new Set(state.items.slice(state.cursor).map((i) => i.id));
      const uniqueFresh = fresh.filter((item) => !existingIds.has(item.id));
      const remaining = state.items.slice(state.cursor);
      state.items = [...remaining, ...uniqueFresh].slice(0, MAX_POOL_SIZE);
      state.cursor = 0;
      state.expiresAt = Date.now() + POOL_TTL_MS;
    })
    .catch(() => undefined)
    .finally(() => {
      state.inflight = null;
    });

  return state.inflight;
}

/**
 * 动态获取一批全新的高质量二次元头像：
 * - 从服务端富余缓冲池按消费游标切出全新批次（毫秒级返回，每次刷新页面都换新角色）；
 * - 余量不足或过期时后台静默补货，兼顾极速响应与永不枯竭。
 */
export async function getDynamicAnimeAvatars(
  requestedCount = 16
): Promise<AnimeAvatarResponse> {
  const count = Math.max(1, Math.min(36, Math.floor(requestedCount)));
  const state = getPoolState();
  const now = Date.now();
  const remaining = state.items.length - state.cursor;

  if (remaining < count) {
    await triggerRefill(state);
  } else if (remaining < REFILL_THRESHOLD || state.expiresAt <= now) {
    void triggerRefill(state);
  }

  if (state.items.length === 0) {
    return { items: [], asOf: new Date().toISOString() };
  }

  // 从当前游标顺序取出 count 个未消费头像；若超出池长则回绕洗牌续取
  const batch: OnlineAnimeAvatar[] = [];
  const usedInBatch = new Set<string>();

  for (let i = 0; i < count && batch.length < state.items.length; i++) {
    if (state.cursor >= state.items.length) {
      shuffleInPlace(state.items);
      state.cursor = 0;
      void triggerRefill(state);
    }
    const candidate = state.items[state.cursor++];
    if (candidate && !usedInBatch.has(candidate.id)) {
      usedInBatch.add(candidate.id);
      batch.push(candidate);
    }
  }

  if (state.items.length - state.cursor < REFILL_THRESHOLD) {
    void triggerRefill(state);
  }

  return {
    items: batch,
    asOf: new Date().toISOString(),
  };
}
