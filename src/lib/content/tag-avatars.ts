import type { TagWithCount } from "./types";

export const TAG_BUBBLE_MIN_DIAMETER = 88;
export const TAG_BUBBLE_MAX_DIAMETER = 156;
export const TAG_BUBBLE_DEFAULT_DIAMETER = 122;

export interface TagBubbleItem {
  slug: string;
  name: string;
  count: number;
  diameter: number;
  /** 轻微高低错落位移（单标签时为 0） */
  offsetY: number;
  /** 柔和呼吸漂浮相位延迟（秒） */
  floatDelaySec: number;
  /** 柔和呼吸漂浮周期（秒） */
  floatDurationSec: number;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

/**
 * 按文章数平方根平滑映射气泡直径：
 * - 单标签或所有标签篇数一致时使用舒适基准尺寸 122px；
 * - 篇数拉开后平滑分布在 88px ~ 156px，兼顾视觉层次与角色头像清晰度。
 */
export function computeTagBubbleDiameter(
  count: number,
  minCount: number,
  maxCount: number,
  totalTags: number
): number {
  if (totalTags <= 1 || maxCount <= minCount) {
    return TAG_BUBBLE_DEFAULT_DIAMETER;
  }

  const safeCount = Math.max(minCount, Math.min(maxCount, count));
  const sqrtMin = Math.sqrt(Math.max(1, minCount));
  const sqrtMax = Math.sqrt(Math.max(1, maxCount));
  const span = sqrtMax - sqrtMin;
  if (span <= 0) return TAG_BUBBLE_DEFAULT_DIAMETER;

  const ratio = (Math.sqrt(Math.max(1, safeCount)) - sqrtMin) / span;
  return Math.round(
    TAG_BUBBLE_MIN_DIAMETER +
      ratio * (TAG_BUBBLE_MAX_DIAMETER - TAG_BUBBLE_MIN_DIAMETER)
  );
}

/**
 * 为全部标签生成确定性的气泡尺寸与呼吸漂浮参数（全在线头像由前端从 /api/tag-avatars 注入，零本地存图）。
 */
export function buildTagBubbleItems(tags: TagWithCount[]): TagBubbleItem[] {
  if (tags.length === 0) return [];

  const counts = tags.map((t) => t.count);
  const minCount = Math.min(...counts);
  const maxCount = Math.max(...counts);
  const staggerPattern = [-8, 10, -4, 12, -10, 6];

  return tags.map((tag, index) => {
    const hash = stableHash(tag.slug);
    const diameter = computeTagBubbleDiameter(
      tag.count,
      minCount,
      maxCount,
      tags.length
    );

    return {
      slug: tag.slug,
      name: tag.name,
      count: tag.count,
      diameter,
      offsetY:
        tags.length <= 1
          ? 0
          : (staggerPattern[index % staggerPattern.length] ?? 0),
      floatDelaySec: Number(((hash % 18) * 0.25).toFixed(2)),
      floatDurationSec: Number((5.2 + (hash % 5) * 0.45).toFixed(2)),
    };
  });
}
