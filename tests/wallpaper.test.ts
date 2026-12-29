import { afterEach, describe, expect, it, vi } from "vitest";
import { siteConfig } from "@/config/site";
import { GET } from "@/app/api/wallpaper/route";
import {
  fetchVerifiedJson,
  isPublicAddress,
  parseImageDimensions,
  probeImageMeta,
  resolveImageUrl,
} from "@/lib/security/url-guard";
import {
  buildRequestUrl,
  formatResolution,
  meetsWallpaperQuality,
  parseJsonCandidates,
  type RemoteWallpaperSource,
  WallpaperGallery,
  wallpaperGallery,
} from "@/lib/security/wallpaper";

const start = "https://images.example/start";
const allowed = ["images.example"];
const signal = () => new AbortController().signal;
const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];
const ok = { status: 200, contentType: "image/png; charset=binary" };
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("逐跳图源校验与二进制头解析", () => {
  it.each(["0.0.0.0","10.0.2.4","100.64.1.1","127.0.0.1","169.254.1.2","172.31.1.2","192.168.2.3",
    "192.0.2.10","198.18.1.1","198.51.100.2","203.0.113.2","224.0.0.5","255.255.255.255",
    "::1","::","fe80::8","fd00::2","fc00::1","ff02::1","::ffff:8.8.8.8","::ffff:127.0.0.1",
    "2002::1","2001:db8::1","2001::1","3fff::1","64:ff9b::1","invalid"])("拒绝非公网地址 %s", addr => {
    expect(isPublicAddress(addr)).toBe(false);
  });

  it("DNS 混合应答整体拒绝，起始白名单及 HTTPS 校验发生在连接前", async () => {
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
    const connect = vi.fn(async () => ok);
    const dns = vi.fn(async () => [...await publicDns(), { address: "10.0.0.1", family: 4 }]);
    for (const url of ["https://other.example/", "http://images.example/", "https://u@images.example/", "https://images.example:444/"]) {
      await expect(resolveImageUrl(url, allowed, signal(), dns, connect)).rejects.toThrow();
    }
    expect(dns).not.toHaveBeenCalled();
    await expect(resolveImageUrl(start, allowed, signal(), dns, connect)).rejects.toThrow();
    expect(connect).not.toHaveBeenCalled();
  });

  it("逐跳重新解析并绑定已验证 IP，重定向至非公网时停止连接", async () => {
    const dns = vi.fn(async (host: string) => host === "cdn.example" ? [{ address: "10.0.0.1", family: 4 }] : publicDns());
    const connect = vi.fn(async () => ({ status: 302, location: "https://cdn.example/a.png" }));
    await expect(resolveImageUrl(start, allowed, signal(), dns, connect)).rejects.toThrow(/公网/);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledWith(new URL(start), { address: "93.184.216.34", family: 4 }, expect.any(AbortSignal));
    expect(dns.mock.calls.map(([host]) => host)).toEqual(["images.example", "cdn.example"]);
    const chain = vi.fn().mockResolvedValueOnce({ status: 301, location: "/two" }).mockResolvedValueOnce({ status: 307, location: "https://cdn.example/three" })
      .mockResolvedValueOnce({ status: 308, location: "/four" }).mockResolvedValueOnce(ok);
    expect(await resolveImageUrl(start, allowed, signal(), publicDns, chain)).toBe("https://cdn.example/four");
    const loop = vi.fn(async () => ({ status: 302, location: "/again" }));
    await expect(resolveImageUrl(start, allowed, signal(), publicDns, loop)).rejects.toThrow(/超限/);
    expect(loop).toHaveBeenCalledTimes(4);
  });

  it("非图片、错误状态、未标明 Location 的跳转与中止的 DNS 均无法返回图源", async () => {
    for (const headers of [{ status: 200, contentType: "text/html" }, { status: 404, contentType: "image/jpeg" }, { status: 302 }]) {
      await expect(resolveImageUrl(start, allowed, signal(), publicDns, async () => headers)).rejects.toThrow();
    }
    const controller = new AbortController();
    const connect = vi.fn(async () => ok);
    const work = resolveImageUrl(start, allowed, controller.signal, () => new Promise(() => {}), connect);
    controller.abort();
    await expect(work).rejects.toThrow();
    expect(connect).not.toHaveBeenCalled();
  });

  it("正确解析 PNG、JPEG、WebP(VP8/VP8L/VP8X) 头部真实像素尺寸并拒绝异常数据", () => {
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(3840, 16);
    png.writeUInt32BE(2160, 20);
    expect(parseImageDimensions(png)).toEqual({ width: 3840, height: 2160 });

    // JPEG with APP1 segment followed by SOF0 (2560x1440)
    const jpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66,
      0xff, 0xc0, 0x00, 0x11, 0x08, 0x05, 0xa0, 0x0a, 0x00, 0x03,
    ]);
    expect(parseImageDimensions(jpeg)).toEqual({ width: 2560, height: 1440 });

    // WebP VP8X (4908x3232)
    const webp = Buffer.alloc(30);
    webp.write("RIFF", 0, "ascii");
    webp.write("WEBP", 8, "ascii");
    webp.write("VP8X", 12, "ascii");
    const w = 4908 - 1, h = 3232 - 1;
    webp[24] = w & 0xff; webp[25] = (w >> 8) & 0xff; webp[26] = (w >> 16) & 0xff;
    webp[27] = h & 0xff; webp[28] = (h >> 8) & 0xff; webp[29] = (h >> 16) & 0xff;
    expect(parseImageDimensions(webp)).toEqual({ width: 4908, height: 3232 });

    expect(parseImageDimensions(Buffer.from("not-an-image"))).toBeNull();
  });

  it("JSON 拉取与图片像素嗅探均强制执行主机白名单和公网地址校验", async () => {
    const jsonTransport = vi.fn(async () => ({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
    await expect(fetchVerifiedJson("https://blocked.example/api", allowed, signal(), publicDns, jsonTransport)).rejects.toThrow(/未配置/);
    expect(jsonTransport).not.toHaveBeenCalled();
    expect(await fetchVerifiedJson(start, allowed, signal(), publicDns, jsonTransport)).toEqual({ ok: true });

    const probeTransport = vi.fn(async () => ({
      status: 200,
      contentType: "image/webp",
      dimensions: { width: 3840, height: 2160 },
    }));
    expect(await probeImageMeta(start, allowed, signal(), publicDns, probeTransport)).toEqual({
      url: start,
      width: 3840,
      height: 2160,
    });
    await expect(
      probeImageMeta(start, allowed, signal(), publicDns, async () => ({ status: 200, contentType: "image/jpeg", dimensions: null })),
    ).rejects.toThrow(/像素分辨率/);
  });
});

describe("高分 JSON 元数据解析、SFW 过滤与真 2K+ 画质门槛", () => {
  it("严格执行 ≥ 2560×1440 且横屏比例 ≥ 1.35 的真 2K+ 画质门槛（淘汰 1080p 与非宽屏）", () => {
    expect(meetsWallpaperQuality(2560, 1440)).toBe(true);
    expect(meetsWallpaperQuality(3840, 2160)).toBe(true);
    expect(meetsWallpaperQuality(5120, 2880)).toBe(true);
    expect(meetsWallpaperQuality(1920, 1080)).toBe(false);
    expect(meetsWallpaperQuality(2559, 1440)).toBe(false);
    expect(meetsWallpaperQuality(2560, 1439)).toBe(false);
    expect(meetsWallpaperQuality(1600, 900)).toBe(false);
    expect(meetsWallpaperQuality(1440, 2560)).toBe(false);
    expect(meetsWallpaperQuality(4000, 3000)).toBe(false); // 4:3 比例 1.333 < 1.35
    expect(meetsWallpaperQuality(undefined, 1440)).toBe(false);
    expect(formatResolution(3840, 2160)).toBe("3840×2160");
    expect(formatResolution(undefined, 1440)).toBeUndefined();
  });

  it("解析 Safebooru.org 顶层数组：校验 rating=general/safe、擦边与非彩绘壁纸黑名单、Pixiv/X 出处识别", () => {
    const parsed = parseJsonCandidates([
      {
        id: 7466994,
        width: 2800,
        height: 2000,
        directory: 3941,
        rating: "general",
        tags: "scenery sky clouds highres grass brass_instrument",
        file_url: "https://safebooru.org/images/3941/scenery.png",
        sample_url: "https://safebooru.org/samples/3941/sample_scenery.jpg",
        preview_url: "https://safebooru.org/thumbnails/3941/thumb_scenery.jpg",
        source: "https://i.pximg.net/img-original/img/2020/11/04/23/54/10/85465224_p0.png",
      },
      {
        id: 7147284,
        width: 2400,
        height: 1350,
        directory: 847,
        rating: "safe",
        tags: "wallpaper sunset skyline",
        file_url: "https://safebooru.org/images/847/city.jpg",
        sample_url: "",
        preview_url: "https://safebooru.org/thumbnails/847/thumb_city.jpg",
        source: "https://x.com/Oshel_357/status/2088897850063425810",
      },
      {
        // 非全年龄 rating=questionable 必须丢弃
        id: 2,
        width: 3840,
        height: 2160,
        directory: 1,
        rating: "questionable",
        tags: "wallpaper sky",
        file_url: "https://safebooru.org/images/1/q.jpg",
      },
      {
        // 命中擦边词 bikini 必须丢弃
        id: 3,
        width: 3840,
        height: 2160,
        directory: 1,
        rating: "general",
        tags: "wallpaper beach bikini",
        file_url: "https://safebooru.org/images/1/bikini.jpg",
      },
      {
        // 命中非彩绘壁纸词 comic / monochrome / lineart 必须丢弃
        id: 4,
        width: 2560,
        height: 1440,
        directory: 1,
        rating: "general",
        tags: "wallpaper 4koma monochrome",
        file_url: "https://safebooru.org/images/1/comic.jpg",
      },
      {
        // 命中 sketch / meme 必须丢弃
        id: 5,
        width: 2560,
        height: 1440,
        directory: 1,
        rating: "general",
        tags: "wallpaper sketch meme",
        file_url: "https://safebooru.org/images/1/sketch.jpg",
      },
      {
        // 命中写实/3D/Cosplay/美漫格斗/足控特写等非唯美二次元画风词必须丢弃
        id: 6,
        width: 3840,
        height: 2160,
        directory: 1,
        rating: "general",
        tags: "wallpaper realistic street_fighter feet_focus soles toes",
        file_url: "https://safebooru.org/images/1/sf-feet.jpg",
      },
      {
        id: 7,
        width: 3840,
        height: 2160,
        directory: 1,
        rating: "general",
        tags: "wallpaper 3d photorealistic cosplay photo western foot_focus fetish",
        file_url: "https://safebooru.org/images/1/realistic-3d.jpg",
      },
      {
        // 无合法 https source 回退至 Safebooru.org 作品页且不塞冗长域名作 credit
        id: 4001,
        width: 2560,
        height: 1440,
        directory: 99,
        rating: "general",
        tags: "scenery clouds",
        file_url: "https://safebooru.org/images/99/clouds.jpg",
        sample_url: "https://safebooru.org/samples/99/sample_clouds.jpg",
        source: "http://insecure.example/post",
      },
    ]);

    expect(parsed).toEqual([
      {
        url: "https://safebooru.org/images/3941/scenery.png",
        thumbUrl: "https://safebooru.org/samples/3941/sample_scenery.jpg",
        width: 2800,
        height: 2000,
        credit: "Pixiv #85465224",
        sourceUrl: "https://www.pixiv.net/artworks/85465224",
      },
      {
        url: "https://safebooru.org/images/847/city.jpg",
        thumbUrl: "https://safebooru.org/thumbnails/847/thumb_city.jpg",
        width: 2400,
        height: 1350,
        credit: "@Oshel_357",
        sourceUrl: "https://x.com/Oshel_357/status/2088897850063425810",
      },
      {
        url: "https://safebooru.org/images/99/clouds.jpg",
        thumbUrl: "https://safebooru.org/samples/99/sample_clouds.jpg",
        width: 2560,
        height: 1440,
        credit: undefined,
        sourceUrl: "https://safebooru.org/index.php?page=post&s=view&id=4001",
      },
    ]);

    // 逐词验证写实/美漫/3D/截图/暗黑/恐怖/血腥/福瑞/AI 等过滤词均能独立拦截
    for (const blockedTag of [
      "3d", "realistic", "photorealistic", "cosplay", "photo", "western",
      "feet_focus", "foot_focus", "soles", "toes", "fetish", "street_fighter",
      "cgi", "blender", "mmd", "screenshot", "anime_screencap", "letterboxed",
      "black_bars", "border", "framed", "watermark", "logo", "text",
      "english_text", "chibi", "sprite", "pixel_art", "mario", "princess_peach",
      "horror", "blood", "gore", "creepy", "yandere", "furry", "ai_generated",
    ]) {
      expect(
        parseJsonCandidates([
          {
            id: 9000,
            width: 3840,
            height: 2160,
            directory: 1,
            rating: "general",
            tags: `wallpaper sky ${blockedTag}`,
            file_url: "https://safebooru.org/images/1/blocked.jpg",
          },
        ]),
      ).toEqual([]);
    }
  });

  it("解析 Nekosia API v1（{ images: [...] }）：校验 rating=safe、连字符擦边词过滤、画师与 Pixiv 出处", () => {
    const parsed = parseJsonCandidates({
      success: true,
      status: 200,
      count: 4,
      images: [
        {
          id: "66d2579eb795cead1a90424e",
          rating: "safe",
          tags: ["catgirl", "wallpaper", "sakura", "cherry-blossoms"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/catgirl/demo.png" },
            compressed: { url: "https://cdn.nekosia.cat/images/catgirl/demo-compressed.jpg" },
          },
          metadata: {
            original: { width: 3840, height: 2160 },
            compressed: { width: 1920, height: 1080 },
          },
          source: {
            url: "https://www.pixiv.net/en/artworks/69568638",
          },
          attribution: {
            artist: { username: "AyomiCat" },
          },
        },
        {
          // artist.username 为 null 时尝试从 source.url 识别简洁出处
          id: "66d2579eb795cead1a90424f",
          rating: "safe",
          tags: ["scenery", "sunset"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/scenery/sunset.jpg" },
            compressed: { url: "https://cdn.nekosia.cat/images/scenery/sunset-compressed.jpg" },
          },
          metadata: {
            original: { width: 2560, height: 1440 },
          },
          source: {
            url: "https://x.com/mfy_le/status/1811012585157967883",
          },
          attribution: {
            artist: { username: null },
          },
        },
        {
          // 连字符擦边词与写实/猎奇词（see-through / micro-bikini / street-fighter / feet-focus）必须过滤
          id: "blocked-1",
          rating: "safe",
          tags: ["wallpaper", "see-through", "micro-bikini"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/catgirl/blocked.jpg" },
          },
          metadata: {
            original: { width: 3840, height: 2160 },
          },
        },
        {
          id: "blocked-style",
          rating: "safe",
          tags: ["wallpaper", "street-fighter", "feet-focus"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/catgirl/blocked-style.jpg" },
          },
          metadata: {
            original: { width: 3840, height: 2160 },
          },
        },
        {
          // 非 rating=safe 必须过滤
          id: "blocked-2",
          rating: "suggestive",
          tags: ["wallpaper"],
          image: {
            original: { url: "https://cdn.nekosia.cat/images/catgirl/suggestive.jpg" },
          },
          metadata: {
            original: { width: 3840, height: 2160 },
          },
        },
      ],
    });

    expect(parsed).toEqual([
      {
        url: "https://cdn.nekosia.cat/images/catgirl/demo.png",
        thumbUrl: "https://cdn.nekosia.cat/images/catgirl/demo-compressed.jpg",
        width: 3840,
        height: 2160,
        credit: "AyomiCat",
        sourceUrl: "https://www.pixiv.net/en/artworks/69568638",
      },
      {
        url: "https://cdn.nekosia.cat/images/scenery/sunset.jpg",
        thumbUrl: "https://cdn.nekosia.cat/images/scenery/sunset-compressed.jpg",
        width: 2560,
        height: 1440,
        credit: "@mfy_le",
        sourceUrl: "https://x.com/mfy_le/status/1811012585157967883",
      },
    ]);
  });

  it("解析 Wallhaven v1（含 sourceUrl）及精选清单 / 兼容单图 JSON 结构", () => {
    const wallhaven = parseJsonCandidates({
      data: [
        {
          id: "ab12cd",
          url: "https://wallhaven.cc/w/ab12cd",
          path: "https://w.wallhaven.cc/full/ab/wallhaven-ab12cd.png",
          thumbs: { large: "https://th.wallhaven.cc/lg/ab/ab12cd.jpg" },
          dimension_x: 3840,
          dimension_y: 2160,
        },
      ],
    });
    expect(wallhaven).toEqual([
      {
        url: "https://w.wallhaven.cc/full/ab/wallhaven-ab12cd.png",
        thumbUrl: "https://th.wallhaven.cc/lg/ab/ab12cd.jpg",
        width: 3840,
        height: 2160,
        title: undefined,
        credit: "Wallhaven #ab12cd",
        sourceUrl: "https://wallhaven.cc/w/ab12cd",
      },
    ]);

    // 精选 OSS Manifest 格式兼容
    expect(parseJsonCandidates({
      data: [
        {
          url: "https://oss.example/wallpapers/01.webp",
          thumbUrl: "https://oss.example/wallpapers/01-thumb.webp",
          width: 2560,
          height: 1440,
          title: "晴空云海",
          credit: "画师A",
          sourceUrl: "https://www.pixiv.net/artworks/999",
        },
      ],
    })).toEqual([
      {
        url: "https://oss.example/wallpapers/01.webp",
        thumbUrl: "https://oss.example/wallpapers/01-thumb.webp",
        width: 2560,
        height: 1440,
        title: "晴空云海",
        credit: "画师A",
        sourceUrl: "https://www.pixiv.net/artworks/999",
      },
    ]);

    // 单图 JSON 兼容并拒绝非 HTTPS
    expect(parseJsonCandidates({
      url: "https://cdn.example/demo.webp",
      width: 3700,
      height: 2200,
    })).toEqual([
      {
        url: "https://cdn.example/demo.webp",
        thumbUrl: undefined,
        width: 3700,
        height: 2200,
        credit: undefined,
        sourceUrl: undefined,
      },
    ]);
    expect(parseJsonCandidates({ url: "http://insecure.example/a.jpg" })).toEqual([]);
  });

  it("buildRequestUrl 为 Safebooru.org 按 2K+ 频道注入随机 pid，为 Wallhaven 刷新注入 random seed", () => {
    const sbIllusUrl = new URL(
      buildRequestUrl(
        {
          url: "https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=40&tags=wallpaper+width:>=2560+height:>=1440",
          category: "illustration",
          format: "json",
          title: "二次元原画",
          batch: true,
        },
        true,
      ),
    );
    const illusPid = Number(sbIllusUrl.searchParams.get("pid"));
    expect(illusPid).toBeGreaterThanOrEqual(0);
    expect(illusPid).toBeLessThanOrEqual(16);

    const sbSceneryUrl = new URL(
      buildRequestUrl(
        {
          url: "https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=40&tags=1girl+scenery+width:>=2560+height:>=1440",
          category: "illustration",
          format: "json",
          title: "二次元画境",
          batch: true,
        },
        true,
      ),
    );
    const sceneryPid = Number(sbSceneryUrl.searchParams.get("pid"));
    expect(sceneryPid).toBeGreaterThanOrEqual(0);
    expect(sceneryPid).toBeLessThanOrEqual(14);

    const whUrl = new URL(
      buildRequestUrl(
        {
          url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440",
          category: "illustration",
          format: "json",
          title: "2K/4K 二次元壁纸",
          batch: true,
        },
        true,
      ),
    );
    expect(whUrl.searchParams.get("sorting")).toBe("random");
    expect(whUrl.searchParams.get("seed")).toMatch(/^[a-f0-9]{6}$/);

    // 热度/收藏榜配置必须保留热度排序并抽取头部热门页码，同时过滤低收藏与低分杂图
    const whFavUrl = new URL(
      buildRequestUrl(
        {
          url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440&sorting=favorites&order=desc&q=%2B%22anime%20girls%22",
          category: "illustration",
          format: "json",
          title: "日系高人气原画",
          batch: true,
        },
        true,
      ),
    );
    expect(whFavUrl.searchParams.get("sorting")).toBe("favorites");
    const favPage = Number(whFavUrl.searchParams.get("page"));
    expect(favPage).toBeGreaterThanOrEqual(1);
    expect(favPage).toBeLessThanOrEqual(120);

    const whSkyUrl = new URL(
      buildRequestUrl(
        {
          url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440&sorting=favorites&order=desc&q=%2Bsky",
          category: "scenery",
          format: "json",
          title: "日系晴空画境",
          batch: true,
        },
        true,
      ),
    );
    const skyPage = Number(whSkyUrl.searchParams.get("page"));
    expect(skyPage).toBeGreaterThanOrEqual(1);
    expect(skyPage).toBeLessThanOrEqual(45);

    const whTopUrl = new URL(
      buildRequestUrl(
        {
          url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440&sorting=toplist&topRange=1y&q=%2B%22anime%20girls%22",
          category: "illustration",
          format: "json",
          title: "年度人气二次元",
          batch: true,
        },
        true,
      ),
    );
    expect(whTopUrl.searchParams.get("sorting")).toBe("toplist");
    expect(["1M", "3M", "1y"]).toContain(whTopUrl.searchParams.get("topRange"));
    const topPage = Number(whTopUrl.searchParams.get("page"));
    expect(topPage).toBeGreaterThanOrEqual(1);
    expect(topPage).toBeLessThanOrEqual(10);

    const sbTopScoreUrl = new URL(
      buildRequestUrl(
        {
          url: "https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=40&tags=1girl+scenery+sky+width:>=2560+height:>=1440+sort:score:desc",
          category: "illustration",
          format: "json",
          title: "日系精选原画",
          batch: true,
        },
        true,
      ),
    );
    const topScorePid = Number(sbTopScoreUrl.searchParams.get("pid"));
    expect(topScorePid).toBeGreaterThanOrEqual(0);
    expect(topScorePid).toBeLessThanOrEqual(2);

    expect(
      parseJsonCandidates({
        data: [
          {
            id: "lowfav",
            path: "https://w.wallhaven.cc/full/lo/wallhaven-lowfav.jpg",
            dimension_x: 3840,
            dimension_y: 2160,
            favorites: 5,
          },
          {
            id: "highfav",
            path: "https://w.wallhaven.cc/full/hi/wallhaven-highfav.jpg",
            dimension_x: 3840,
            dimension_y: 2160,
            favorites: 420,
          },
        ],
      }).map((i) => i.credit),
    ).toEqual(["Wallhaven #highfav"]);

    expect(
      parseJsonCandidates([
        {
          id: 9100,
          width: 3840,
          height: 2160,
          directory: 1,
          rating: "general",
          score: 1,
          tags: "1girl scenery sky",
          file_url: "https://safebooru.org/images/1/lowscore.jpg",
        },
        {
          id: 9101,
          width: 3840,
          height: 2160,
          directory: 1,
          rating: "general",
          score: 12,
          tags: "1girl scenery sky",
          file_url: "https://safebooru.org/images/1/highscore.jpg",
        },
      ]).map((i) => i.url),
    ).toEqual(["https://safebooru.org/images/1/highscore.jpg"]);
  });
});

describe("壁纸接口与 2K+ 富余缓冲池调度", () => {
  it("新 5 条 2K+ 纯二次元批量源均使用 HTTPS、中性标题、零 ORB 坏源且无本地兜底", () => {
    expect(siteConfig.wallpaper.remoteSources.length).toBeGreaterThanOrEqual(4);
    expect(siteConfig.wallpaper.remoteSources).toHaveLength(5);
    expect(siteConfig.wallpaper.curatedFallback).toEqual([]);
    expect(siteConfig.wallpaper.allowedSourceHosts).toEqual([
      "safebooru.org",
      "wallhaven.cc",
      "api.nekosia.cat",
    ]);

    const illustrationSources = siteConfig.wallpaper.remoteSources.filter(s => s.category === "illustration");
    const scenerySources = siteConfig.wallpaper.remoteSources.filter(s => s.category === "scenery");
    expect(illustrationSources).toHaveLength(4);
    expect(scenerySources).toHaveLength(1);

    for (const source of siteConfig.wallpaper.remoteSources) {
      const parsed = new URL(source.url);
      expect(parsed.protocol).toBe("https:");
      expect(source.batch).toBe(true);
      expect(siteConfig.wallpaper.allowedSourceHosts).toContain(parsed.hostname);
      expect(parsed.hostname).not.toMatch(/donmai\.us|konachan\.net|xxapi|loliapi|imgapi|xjh\.me|mtyqx\.cn|paulzzh\.com/);
      expect(source.title).not.toMatch(/XXAPI|LoliAPI|ImgAPI|岁月小筑|Safebooru|Nekosia|Wallhaven|Konachan/i);
      if (parsed.hostname === "safebooru.org") {
        expect(source.url).toContain("width:>=2560");
        expect(source.url).toContain("height:>=1440");
      }
      if (parsed.hostname === "wallhaven.cc") {
        expect(source.url).toContain("atleast=2560x1440");
      }
    }
  });

  it("非法十进制数、已移除的 showcase 类别或重复参数在出站前返回 400", async () => {
    const gallery = vi.spyOn(wallpaperGallery, "get").mockResolvedValue({
      items: [
        {
          id: "remote-1",
          url: "https://cdn.example/demo.jpg",
          source: "remote",
          category: "illustration",
          title: "二次元原画",
          credit: "wlop",
          sourceUrl: "https://www.pixiv.net/artworks/1",
          width: 3840,
          height: 2160,
          resolution: "3840×2160",
        },
      ],
      images: ["https://cdn.example/demo.jpg"],
      sourceMode: "remote",
      degraded: false,
      asOf: "2026-12-25T00:00:00.000Z",
    });
    for (const query of ["count=", "count=0", "count=13", "count=1.5", "count=-1", "count=2x", "count=0x1", "count=1e1",
      "count=%202", "count=01", "count=1&count=2", "category=", "category=invalid", "category=showcase",
      "category=all&category=scenery", "refresh=", "refresh=0", "refresh=true", "refresh=1&refresh=1"]) {
      expect((await GET(new Request("https://blog.example/api/wallpaper?" + query))).status).toBe(400);
    }
    expect(gallery).not.toHaveBeenCalled();
    const data = await (await GET(new Request("https://blog.example/api/wallpaper?category=illustration"))).json();
    expect(gallery).toHaveBeenCalledWith("illustration", 8, undefined);
    expect(data).toMatchObject({ sourceMode: "remote", degraded: false });
    expect(data.images).toEqual(data.items.map((i: { url: string }) => i.url));
    await GET(new Request("https://blog.example/api/wallpaper?category=scenery&refresh=1"));
    expect(gallery).toHaveBeenCalledWith("scenery", 8, { forceRefresh: true });
  });

  it("自动剔除低于 1080p 或竖屏候选，保留真 2K/4K 元数据、缩略图与出处链接", async () => {
    const whSource: RemoteWallpaperSource = {
      url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100",
      category: "illustration",
      format: "json",
      title: "高清二次元壁纸",
      batch: true,
    };
    const load = vi.fn(async () => [
      { url: "https://cdn.example/fhd.jpg", width: 1920, height: 1080 },
      { url: "https://cdn.example/portrait.jpg", width: 1440, height: 2560 },
      {
        url: "https://w.wallhaven.cc/full/01/wallhaven-01.png",
        thumbUrl: "https://th.wallhaven.cc/lg/01/01.jpg",
        width: 3840,
        height: 2160,
        credit: "Wallhaven #01",
        sourceUrl: "https://wallhaven.cc/w/01",
      },
      {
        url: "https://w.wallhaven.cc/full/02/wallhaven-02.jpg",
        thumbUrl: "https://th.wallhaven.cc/lg/02/02.jpg",
        width: 2560,
        height: 1440,
        credit: "Wallhaven #02",
        sourceUrl: "https://wallhaven.cc/w/02",
      },
    ]);
    const gallery = new WallpaperGallery(load, [whSource], ["wallhaven.cc"]);
    const result = await gallery.get("illustration", 2);
    expect(load).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ sourceMode: "remote", degraded: false });
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      url: "https://w.wallhaven.cc/full/01/wallhaven-01.png",
      thumbUrl: "https://th.wallhaven.cc/lg/01/01.jpg",
      width: 3840,
      height: 2160,
      resolution: "3840×2160",
      credit: "Wallhaven #01",
      sourceUrl: "https://wallhaven.cc/w/01",
    });
    expect(result.items[1]).toMatchObject({
      width: 2560,
      height: 1440,
      resolution: "2560×1440",
      sourceUrl: "https://wallhaven.cc/w/02",
    });
  });

  it("多主机批量源并发均衡混合；部分主机失败/挂起时仍由健康主机快速填满", async () => {
    // 1. 三主机同时健康 -> 交错混合返回
    const mixedLoad = vi.fn(async (source: RemoteWallpaperSource) => {
      const host = new URL(source.url).hostname;
      return Array.from({ length: 4 }, (_, i) => ({
        url: `https://cdn.example/${host}/${i}.jpg`,
        thumbUrl: `https://cdn.example/${host}/thumb-${i}.jpg`,
        width: 3840,
        height: 2160,
        credit: `${host}-artist-${i}`,
      }));
    });
    const mixedGallery = new WallpaperGallery(mixedLoad);
    const mixed = await mixedGallery.get("illustration", 6);
    expect(mixed).toMatchObject({ sourceMode: "remote", degraded: false });
    expect(mixed.items).toHaveLength(6);
    const representedHosts = new Set(mixed.items.map(i => i.url.split("/")[3]));
    expect(representedHosts.size).toBe(3);

    // 2. 模拟国内直连：Wallhaven 持续挂起，Safebooru.org + Nekosia 两个直连主机交错混合并快速填满
    vi.useFakeTimers();
    const cnLoad = vi.fn(async (source: RemoteWallpaperSource, _hosts: readonly string[], sig: AbortSignal) => {
      const host = new URL(source.url).hostname;
      if (host === "wallhaven.cc") {
        return new Promise<never>((_, reject) => {
          sig.addEventListener("abort", () => reject(sig.reason), { once: true });
        });
      }
      if (host === "api.nekosia.cat") {
        return Array.from({ length: 3 }, (_, i) => ({
          url: `https://cdn.nekosia.cat/images/wallpaper/${i}.jpg`,
          thumbUrl: `https://cdn.nekosia.cat/images/wallpaper/${i}-compressed.jpg`,
          width: 2560,
          height: 1440,
          credit: `nekosia_artist_${i}`,
        }));
      }
      return Array.from({ length: 10 }, (_, i) => ({
        url: `https://safebooru.org/images/100/${i}.jpg`,
        thumbUrl: `https://safebooru.org/samples/100/sample_${i}.jpg`,
        width: 3840,
        height: 2160,
        credit: `Pixiv #${1000 + i}`,
      }));
    });
    const cnGallery = new WallpaperGallery(cnLoad);
    const work = cnGallery.get("illustration", 8);
    await vi.advanceTimersByTimeAsync(500);
    const res = await work;
    expect(res).toMatchObject({ sourceMode: "remote", degraded: false });
    expect(res.items).toHaveLength(8);
    expect(res.items.some(i => i.url.startsWith("https://safebooru.org/"))).toBe(true);
    expect(res.items.some(i => i.url.startsWith("https://cdn.nekosia.cat/"))).toBe(true);
  });

  it("富余缓冲池支持毫秒级无重复刷新，余量不足时触发后台静默补货", async () => {
    const batchSource: RemoteWallpaperSource = {
      url: "https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=40&tags=wallpaper+width:>=2560+height:>=1440",
      category: "illustration",
      format: "json",
      title: "二次元原画",
      batch: true,
    };
    let round = 0;
    const load = vi.fn(async () => {
      round++;
      return Array.from({ length: 27 }, (_, i) => ({
        url: `https://safebooru.org/images/r${round}/${i}.jpg`,
        thumbUrl: `https://safebooru.org/samples/r${round}/sample_${i}.jpg`,
        width: 3840,
        height: 2160,
      }));
    });
    const gallery = new WallpaperGallery(load, [batchSource], ["safebooru.org"]);

    // 首次请求囤积 27 张，返回前 9 张
    const first = await gallery.get("all", 9);
    expect(load).toHaveBeenCalledTimes(1);
    expect(first.items).toHaveLength(9);

    // 第 1 次刷新：直接切出 [9..18)，不触发上游请求
    const second = await gallery.get("all", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(1);
    expect(second.items).toHaveLength(9);
    expect(second.images.some(u => first.images.includes(u))).toBe(false);

    // 第 2 次刷新：切出 [18..27)，余量 0 < 9，立刻触发后台静默补货（round 2）
    const third = await gallery.get("all", 9, { forceRefresh: true });
    expect(third.items).toHaveLength(9);
    expect(third.images.some(u => second.images.includes(u))).toBe(false);
    // 等待微任务让后台补货完成
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(load).toHaveBeenCalledTimes(2);

    // 第 3 次刷新：无缝消费后台已补齐的 round 2 新池（无须再额外拉取）
    const fourth = await gallery.get("all", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(2);
    expect(fourth.items).toHaveLength(9);
    expect(fourth.items[0].url).toContain("/r2/");
  });

  it("指数退避熔断：连续失败 2 次熔断 60s，4 次熔断 300s，6 次熔断 900s", async () => {
    let now = 10_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const src: RemoteWallpaperSource = {
      url: "https://wallhaven.cc/api/v1/search?categories=010&purity=100&atleast=2560x1440",
      category: "illustration",
      format: "json",
      title: "2K/4K 二次元壁纸",
      batch: true,
    };
    const load = vi.fn().mockRejectedValue(new Error("timeout"));
    const gallery = new WallpaperGallery(load, [src], ["wallhaven.cc"]);

    // 首次连续失败 2 次 -> 触发 60s 熔断
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(2);
    now += 59_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(2); // 仍在 60s 熔断中

    // 超过 60s 后半开探测失败（第 3 次）-> 再次熔断 60s
    now += 2_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(3);
    now += 59_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(3);

    // 再过 60s 半开探测失败（第 4 次）-> 升级熔断 300s
    now += 2_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(4);
    now += 299_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(4); // 仍在 300s 熔断中

    // 超过 300s 半开探测失败（第 5 次）-> 再次熔断 300s；再过 300s 第 6 次失败 -> 升级熔断 900s
    now += 2_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(5);
    now += 301_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(6);
    now += 899_000;
    await gallery.get("illustration", 9, { forceRefresh: true });
    expect(load).toHaveBeenCalledTimes(6); // 仍在 900s 熔断中
  });

  it("非批量源跨并发批次最多四条连接，重复请求复用池并支持刷新", async () => {
    const singleSources: RemoteWallpaperSource[] = [
      { url: "https://s1.example/a", category: "illustration", format: "json", title: "画源1" },
      { url: "https://s2.example/b", category: "illustration", format: "json", title: "画源2" },
      { url: "https://s3.example/c", category: "scenery", format: "json", title: "画源3" },
    ];
    let active = 0, max = 0, serial = 0;
    const load = vi.fn(async (source: RemoteWallpaperSource) => {
      expect(singleSources.some(s => s.url === source.url)).toBe(true);
      max = Math.max(max, ++active);
      await new Promise(resolve => setTimeout(resolve, 2));
      active--;
      return [{ url: "https://cdn.example/" + ++serial + ".png", width: 3840, height: 2160 }];
    });
    const gallery = new WallpaperGallery(load, singleSources, ["s1.example", "s2.example", "s3.example"]);
    const [a, b, c] = await Promise.all([
      gallery.get("illustration", 8),
      gallery.get("all", 6),
      gallery.get("illustration", 8),
    ]);
    expect(max).toBe(4);
    expect(a.images).toEqual(c.images);
    expect(a).toMatchObject({ sourceMode: "remote", degraded: false });
    expect(a.items.every(item => item.resolution === "3840×2160")).toBe(true);
    expect(a.images).toHaveLength(8);
    expect(b.images).toHaveLength(6);
    expect(load).toHaveBeenCalledTimes(14);
    expect((await gallery.get("illustration", 2)).images).toEqual(a.images.slice(0, 2));
    expect(load).toHaveBeenCalledTimes(14);
    const refreshed = await gallery.get("illustration", 2, { forceRefresh: true });
    expect(refreshed.images).toHaveLength(2);
    expect(refreshed.images).not.toEqual(a.images.slice(0, 2));
    expect(load).toHaveBeenCalledTimes(16);
  });

  it("纯上游模式：远端不可用时不混入本地兜底图，熔断期间不再请求，60 秒后恢复", async () => {
    let now = 1000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const singleHostSource: RemoteWallpaperSource[] = [
      { url: "https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=40&tags=scenery", category: "scenery", format: "json", title: "二次元唯美风景", batch: true },
    ];
    const load = vi.fn().mockRejectedValue(new Error("DNS 不可用"));
    const gallery = new WallpaperGallery(load, singleHostSource, ["safebooru.org"]);
    vi.spyOn(wallpaperGallery, "get").mockImplementation((category, count) => gallery.get(category, count));
    const get = async (n: number) => (await GET(new Request("https://blog.example/api/wallpaper?category=scenery&count=" + n))).json();
    expect(await get(6)).toMatchObject({ degraded: true, sourceMode: "remote", items: [], images: [] });
    const attempts = load.mock.calls.length;
    await get(7);
    expect(load).toHaveBeenCalledTimes(attempts);
    now += 60_001;
    let seq = 0;
    load.mockImplementation(async (src: RemoteWallpaperSource) => [
      { url: `${src.url}&i=${++seq}`, width: 2560, height: 1440 },
      { url: `${src.url}&i=${++seq}`, width: 2560, height: 1440 },
    ]);
    expect(await get(2)).toMatchObject({ degraded: false, sourceMode: "remote" });

    const partial = new WallpaperGallery(
      async () => [{ url: "https://cdn.example/same.jpg", width: 2560, height: 1440 }],
      singleHostSource,
      ["safebooru.org"],
    );
    const partialRes = await partial.get("scenery", 3);
    expect(partialRes).toMatchObject({ sourceMode: "remote", degraded: true });
    expect(partialRes.items).toHaveLength(1);
    expect(partialRes.items.every(item => item.source === "remote")).toBe(true);
  });

  it("慢请求在 3500 毫秒中止，剩余工作受整批 6000 毫秒上限约束且不混入本地兜底", async () => {
    vi.useFakeTimers();
    const deadlines: number[] = [];
    vi.spyOn(AbortSignal, "timeout").mockImplementation(ms => {
      deadlines.push(ms);
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), ms);
      return ctrl.signal;
    });
    const gallery = new WallpaperGallery(() => new Promise(() => {}));
    const work = gallery.get("all", 12);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await work).toMatchObject({ degraded: true, sourceMode: "remote", items: [], images: [] });
    expect(deadlines).toContain(3500);
    expect(deadlines.filter(n => n === 6000)).toHaveLength(1);
  });
});
