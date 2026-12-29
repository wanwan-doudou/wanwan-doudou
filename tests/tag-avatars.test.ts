import { describe, expect, it } from "vitest";
import {
  buildTagBubbleItems,
  computeTagBubbleDiameter,
  TAG_BUBBLE_DEFAULT_DIAMETER,
  TAG_BUBBLE_MAX_DIAMETER,
  TAG_BUBBLE_MIN_DIAMETER,
} from "@/lib/content/tag-avatars";
import {
  parseNekosiaAnimeAvatars,
  parseSafebooruAnimeAvatars,
} from "@/lib/security/anime-avatars";
import type { TagWithCount } from "@/lib/content/types";

const sampleTags: TagWithCount[] = [
  { slug: "galgame", name: "Galgame", count: 16, aliases: ["柚子社"] },
  { slug: "anime", name: "追番", count: 5, aliases: [] },
  { slug: "activation", name: "激活", count: 1, aliases: [] },
];

describe("tag-avatars 全在线动态高清二次元角色气泡", () => {
  it("单标签或全等篇数时返回舒适默认直径，且单标签不做纵向偏移", () => {
    expect(computeTagBubbleDiameter(1, 1, 1, 1)).toBe(
      TAG_BUBBLE_DEFAULT_DIAMETER
    );
    expect(computeTagBubbleDiameter(4, 4, 4, 3)).toBe(
      TAG_BUBBLE_DEFAULT_DIAMETER
    );

    const single = buildTagBubbleItems([sampleTags[2]!]);
    expect(single).toHaveLength(1);
    expect(single[0]?.diameter).toBe(TAG_BUBBLE_DEFAULT_DIAMETER);
    expect(single[0]?.offsetY).toBe(0);
  });

  it("多标签按文章数量单调放大并平滑约束在 [88, 156] 区间内", () => {
    const items = buildTagBubbleItems(sampleTags);
    expect(items[0]?.diameter).toBe(TAG_BUBBLE_MAX_DIAMETER);
    expect(items[2]?.diameter).toBe(TAG_BUBBLE_MIN_DIAMETER);
    expect(items[1]!.diameter).toBeGreaterThan(items[2]!.diameter);
    expect(items[1]!.diameter).toBeLessThan(items[0]!.diameter);
  });

  it("Safebooru 严格过滤 NSFW、白底、对白、低分与相邻差分，保留高质量彩绘人像", () => {
    const payload = [
      {
        id: 8001,
        rating: "general",
        tags: "1girl solo portrait highres outdoors sunset",
        directory: "1122",
        image: "sunset_girl.png",
        sample: true,
        width: 1400,
        height: 1600,
      },
      {
        id: 8010,
        rating: "general",
        tags: "1girl solo portrait highres outdoors",
        directory: "1123",
        image: "adjacent_variant.jpg",
        sample: true,
        width: 1400,
        height: 1600,
      },
      {
        id: 8200,
        rating: "general",
        tags: "1girl solo portrait white_background",
        directory: "1200",
        image: "white_bg.jpg",
        sample: true,
        width: 1200,
        height: 1200,
      },
      {
        id: 8300,
        rating: "general",
        tags: "1girl solo portrait swimsuit",
        directory: "1300",
        image: "nsfw.jpg",
        sample: false,
        width: 1200,
        height: 1200,
      },
      {
        id: 8400,
        rating: "general",
        tags: "1girl solo portrait",
        directory: "1400",
        image: "lowres.jpg",
        sample: false,
        width: 300,
        height: 300,
      },
      {
        id: 8600,
        rating: "general",
        tags: "1girl solo upper_body looking_at_viewer sakura",
        directory: "1500",
        image: "sakura_portrait.jpg",
        sample: false,
        width: 1200,
        height: 1500,
      },
    ];

    const parsed = parseSafebooruAnimeAvatars(payload);
    expect(parsed.map((item) => item.id)).toEqual(["sb-8001", "sb-8600"]);
    expect(parsed[0]?.sampleUrl).toBe(
      "https://safebooru.org/samples/1122/sample_sunset_girl.jpg"
    );
    expect(parsed[1]?.sampleUrl).toBe(
      "https://safebooru.org/images/1500/sakura_portrait.jpg"
    );
  });

  it("Nekosia 解析安全高分插画并拦截 NSFW 与极端比例", () => {
    const payload = {
      images: [
        {
          id: "abc123",
          rating: "safe",
          tags: ["cute", "anime_girl", "portrait"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/orig.png" },
            compressed: { url: "https://cdn.nekosia.cat/images/comp.webp" },
          },
          metadata: { original: { width: 1200, height: 1400 } },
        },
        {
          id: "nsfw1",
          rating: "suggestive",
          tags: ["cute"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/bad.png" },
          },
          metadata: { original: { width: 1200, height: 1400 } },
        },
        {
          id: "wide1",
          rating: "safe",
          tags: ["cute"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/wide.png" },
          },
          metadata: { original: { width: 3200, height: 900 } },
        },
      ],
    };

    const parsed = parseNekosiaAnimeAvatars(payload);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: "nk-abc123",
      sampleUrl: "https://cdn.nekosia.cat/images/comp.webp",
      url: "https://cdn.nekosia.cat/images/orig.png",
    });
  });
});
