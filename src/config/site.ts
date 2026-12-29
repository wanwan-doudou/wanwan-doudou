import type { WallpaperItem } from "@/lib/content/types";

const RAW_SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.SITE_URL ||
  "https://blog.wanwan-doudou.dev";

function normalizeSiteUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.origin;
  } catch {
    return "https://blog.wanwan-doudou.dev";
  }
}

export const siteConfig = {
  // ==================== 纯粹二次元个人小站身份 ====================
  title: "这个爱酱不太聪明",
  subtitle: "次元广播室 · 追番手记 / 游戏评测 / 技术折腾 / 壁纸画境",
  tagline: "二次元 · 番剧 · 游戏 · 技术折腾",
  description:
    "这个爱酱不太聪明的二次元个人小站：记录追番手记、游戏评测、技术折腾与日常随笔。",
  author: "这个爱酱不太聪明",
  authorRole: "二次元技术宅 · 追番党 · ACG 玩家",
  authorBio: "技术宅改变世界",
  siteId: process.env.SITE_ID || "aijiang-blog",
  url: normalizeSiteUrl(RAW_SITE_URL),
  locale: "zh-CN",
  authorImage: "/images/avatar.jpg",

  // ==================== 精简二次元导航结构（6 项核心入口） ====================
  menu: [
    { title: "首页", url: "/" },
    { title: "归档", url: "/archives" },
    { title: "标签", url: "/tags" },
    { title: "壁纸", url: "/wallpaper" },
    { title: "收藏", url: "/links" },
    { title: "关于", url: "/about" },
  ],

  // ==================== 社交与外部链接 ====================
  links: [
    {
      name: "GitHub",
      handle: "@wanwan-doudou",
      link: "https://github.com/wanwan-doudou",
      description: "站点源码与个人公开仓库",
    },
  ],

  // ==================== 友情链接 ====================
  friendLinks: [] as Array<{ name: string; link: string; desc?: string }>,

  // ==================== 二次元收藏导航 ====================
  bookmarks: [
    {
      title: "追番与番剧",
      description: "日常追新番、补老番与记录点格评分的二次元快乐老家",
      items: [
        {
          name: "哔哩哔哩",
          desc: "哔哩哔哩干杯，番剧、二次元创作、游戏与极客视频聚集地",
          link: "https://www.bilibili.com/",
          icon: "https://www.bilibili.com/favicon.ico",
          tag: "ACG",
        },
        {
          name: "Bangumi 番组计划",
          desc: "专注于动画、音乐与游戏条目整理、追番进度打卡与评分讨论的中文 ACG 数据库",
          link: "https://bgm.tv/",
          icon: "https://bgm.tv/img/favicon.ico",
          tag: "Database",
        },
        {
          name: "moefun",
          desc: "纯净清爽的在线追番与补番小站",
          link: "https://www.moefun.net/",
          icon: "",
          tag: "Anime",
        },
      ],
    },
    {
      title: "二次元插画与壁纸",
      description: "高分辨率动漫插画、横屏桌面壁纸与画师配色灵感图库",
      items: [
        {
          name: "Pixiv",
          desc: "全球插画师作品交流、同人创作与二次元灵感发现平台",
          link: "https://www.pixiv.net/",
          icon: "https://www.pixiv.net/favicon.ico",
          tag: "Illustration",
        },
        {
          name: "anime-pictures",
          desc: "高分辨率全年龄动漫插画与横屏桌面壁纸检索站",
          link: "https://anime-pictures.net/",
          icon: "https://anime-pictures.net/favicon.ico",
          tag: "Gallery",
        },
        {
          name: "Konachan",
          desc: "专注高清横屏二次元桌面壁纸与画师标签检索的全年龄图站",
          link: "https://konachan.net/",
          icon: "",
          tag: "Wallpaper",
        },
      ],
    },
    {
      title: "二次元社区与 ACG 工具",
      description: "角色设定百科、动画音乐原声资料与全球新番榜单查询",
      items: [
        {
          name: "萌娘百科",
          desc: "万物皆可萌的中文 ACG 百科全书，角色设定、声优与梗文化速查",
          link: "https://zh.moegirl.org.cn/",
          icon: "https://zh.moegirl.org.cn/favicon.ico",
          tag: "Wiki",
        },
        {
          name: "VGMdb",
          desc: "动画与游戏原声带（OST）唱片信息、曲目与作曲家资料库",
          link: "https://vgmdb.net/",
          icon: "",
          tag: "Music",
        },
        {
          name: "MyAnimeList",
          desc: "全球知名的动漫与漫画资料库、季度新番排行与爱好者社区",
          link: "https://myanimelist.net/",
          icon: "https://myanimelist.net/favicon.ico",
          tag: "Ranking",
        },
      ],
    },
  ],

  // ==================== 清透日系高热度 2K/4K 纯二次元横屏壁纸配置 ====================
  wallpaper: {
    /**
     * Wallhaven（历史高收藏 + 年度热榜 + 晴空风景）+ Safebooru 高分晴空 + Nekosia 精选：
     * - 聚焦明亮唯美日系二次元画风，按收藏/热度/评分排序而非随机盲抽，严厉排除暗黑/血腥/恐怖/黑白/极简/美漫；
     * - 服务端强制校验像素 ≥ 2560×1440 且横屏比例 ≥ 1.35，零 ORB 免代理直连。
     */
    remoteSources: [
      {
        url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440&ratios=16x9,16x10,21x9&sorting=favorites&order=desc&q=%2B%22anime%20girls%22+-horror+-blood+-gore+-creepy+-dark+-scary+-demon+-monster+-skull+-zombie+-yandere+-minimalism+-monochrome+-black_and_white+-text+-logo+-dragon_ball+-western+-chainsaw_man",
        category: "illustration" as const,
        format: "json" as const,
        title: "日系高人气原画",
        batch: true,
      },
      {
        url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440&ratios=16x9,16x10,21x9&sorting=toplist&topRange=1y&q=%2B%22anime%20girls%22+-horror+-blood+-gore+-creepy+-dark+-scary+-demon+-monster+-skull+-zombie+-yandere+-minimalism+-monochrome+-black_and_white+-text+-logo+-dragon_ball+-western+-chainsaw_man",
        category: "illustration" as const,
        format: "json" as const,
        title: "年度人气二次元",
        batch: true,
      },
      {
        url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440&ratios=16x9,16x10,21x9&sorting=favorites&order=desc&q=%2Bsky+-horror+-blood+-gore+-creepy+-dark+-scary+-demon+-monster+-skull+-zombie+-yandere+-minimalism+-monochrome+-black_and_white+-text+-logo+-dragon_ball+-western+-chainsaw_man",
        category: "scenery" as const,
        format: "json" as const,
        title: "日系晴空画境",
        batch: true,
      },
      {
        url: "https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=40&tags=1girl+scenery+sky+width:>=2560+height:>=1440+sort:score:desc+-comic+-monochrome+-greyscale+-3d+-screenshot+-blood+-horror+-gore+-dark+-creepy+-yandere+-furry+-ai_generated+-white_background",
        category: "illustration" as const,
        format: "json" as const,
        title: "日系精选原画",
        batch: true,
      },
      {
        url: "https://api.nekosia.cat/api/v1/images/random?count=20&additionalTags=wallpaper",
        category: "illustration" as const,
        format: "json" as const,
        title: "精选二次元原画",
        batch: true,
      },
    ],
    /** 允许的起始 API 主机白名单 */
    allowedSourceHosts: [
      "safebooru.org",
      "wallhaven.cc",
      "api.nekosia.cat",
    ],
    /** 纯上游高清模式：不注入任何本地默认兜底画作 */
    curatedFallback: [] as WallpaperItem[],
    defaultBatchSize: 8,
    minBatchSize: 1,
    maxBatchSize: 12,
    maxGalleryItems: 96,
  },

  // ==================== 分页与交互配置（3×3 满格画报排布） ====================
  postsPerPage: 9,

  // ==================== 二次元看板娘（默认开启，可随时在设置中收起） ====================
  sakanaWidget: {
    scriptSrc: "https://fastly.jsdelivr.net/npm/sakana-widget@4.0.0/lib/index.umd.min.js",
    defaultEnabled: true,
  },
} as const;

export type SiteConfig = typeof siteConfig;
