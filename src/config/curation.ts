export interface CategoryDefinition {
  slug: string;
  name: string;
  description: string;
  aliases: string[];
}

/**
 * 二次元个人博客四大规范分类：技术折腾、游戏评测、番剧二次元与日常随笔
 */
export const CATEGORY_DEFINITIONS: CategoryDefinition[] = [
  {
    slug: "tech",
    name: "技术折腾",
    description: "系统技巧、开发折腾、实用工具与问题排查手记",
    aliases: ["技术", "技术分享", "编程", "工具", "实用工具", "tools", "notes", "开发", "desktop", "frontend", "backend"],
  },
  {
    slug: "games",
    name: "游戏评测",
    description: "二次元与主机/PC 游戏评测、攻略心得与版本杂谈",
    aliases: ["游戏", "游戏游玩", "二次元游戏", "攻略", "评测", "game", "games"],
  },
  {
    slug: "acg",
    name: "番剧二次元",
    description: "追番手记、新番导视、动画赏析与二次元插画收藏",
    aliases: ["二次元", "番剧", "动漫", "动画", "追番", "acg", "anime", "manga"],
  },
  {
    slug: "daily-life",
    name: "日常随笔",
    description: "日常碎碎念、折腾心情、桌面美化与生活碎片",
    aliases: ["日常", "生活", "生活日常", "随笔", "杂谈", "life", "diary"],
  },
];

/**
 * 标签别名归一化映射：消除大小写与中英文同义碎片
 * key 均按小写匹配，value 为规范 { slug, name }
 */
export const TAG_NORMALIZATION_MAP: Record<string, { slug: string; name: string }> = {
  技术: { slug: "tech", name: "技术" },
  科技: { slug: "tech", name: "技术" },
  tech: { slug: "tech", name: "技术" },
  ai: { slug: "ai", name: "AI" },
  人工智能: { slug: "ai", name: "AI" },
  游戏: { slug: "games", name: "游戏" },
  games: { slug: "games", name: "游戏" },
  二次元: { slug: "acg", name: "二次元" },
  acg: { slug: "acg", name: "二次元" },
  番剧: { slug: "anime", name: "番剧" },
  动漫: { slug: "anime", name: "番剧" },
  anime: { slug: "anime", name: "番剧" },
  壁纸: { slug: "wallpaper", name: "壁纸" },
  wallpaper: { slug: "wallpaper", name: "壁纸" },
  日常: { slug: "daily-life", name: "日常" },
  随笔: { slug: "daily-life", name: "日常" },
  激活: { slug: "activation", name: "激活" },
  windows: { slug: "windows", name: "Windows" },
  win11: { slug: "windows", name: "Windows" },
  实用工具: { slug: "tools", name: "实用工具" },
};

/**
 * 精选文章 slug 列表
 */
export const FEATURED_POST_SLUGS = new Set<string>([]);

/**
 * 显式文章双向关联
 */
export const EXPLICIT_POST_LINKS: Array<{
  a: string;
  b: string;
  reason: string;
}> = [];
