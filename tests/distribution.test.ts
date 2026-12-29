import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as rss } from "@/app/rss.xml/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { proxy } from "@/proxy";
import { siteConfig } from "@/config/site";
import { escapeXml } from "@/lib/content/feeds";
import { getAllTags, getPostsByChronology } from "@/lib/content/repository";
import { getAbsoluteUrl, getPostHref, getTagHref } from "@/lib/content/urls";

describe("公开分发与路由规范化", () => {
  const posts = getPostsByChronology();

  it("RSS 2.0 保持严格时间序、稳定 GUID 与规范绝对链接", async () => {
    const res = rss();
    expect(res.headers.get("content-type")).toContain("application/rss+xml");
    expect(res.headers.get("cache-control")).toContain("public");
    const xml = await res.text();
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain(`<title>${escapeXml(siteConfig.title)}</title>`);
    expect(xml).toContain(`<description>${escapeXml(siteConfig.description)}</description>`);
    expect(xml).toContain(`href="${escapeXml(getAbsoluteUrl("/rss.xml"))}"`);
    expect(xml.match(/<item>/g)).toHaveLength(posts.length);
    for (const p of posts) {
      const link = getAbsoluteUrl(getPostHref(p.slug));
      expect(xml).toContain(`<title>${escapeXml(p.title)}</title>`);
      expect(xml).toContain(`<guid isPermaLink="false">${escapeXml(siteConfig.siteId + ":" + p.id)}</guid>`);
      expect(xml).toContain(`<link>${escapeXml(link)}</link>`);
      expect(xml).toContain(`<category>${escapeXml(p.category.name)}</category>`);
      expect(xml).toContain(`<description>${escapeXml(p.excerpt)}</description>`);
    }
    expect(escapeXml("A & <B> \"C\" '\u0001🪐")).toBe("A &amp; &lt;B&gt; &quot;C&quot; &apos;🪐");
  });

  it("sitemap 仅列出精简后的规范链接，robots 排除 API", () => {
    const paths = sitemap().map(item => item.url);
    expect(new Set(paths).size).toBe(paths.length);
    for (const rel of [
      ...siteConfig.menu.map(item => item.url),
      ...getAllTags().map(tag => getTagHref(tag.slug)),
      ...posts.map(p => getPostHref(p.slug)),
    ]) {
      expect(paths).toContain(getAbsoluteUrl(rel));
    }
    for (const alias of posts.flatMap(p => p.aliases)) {
      expect(paths).not.toContain(getAbsoluteUrl(getPostHref(alias)));
    }
    for (const removed of ["/daily", "/domestic", "/international", "/atom.xml", "/feed.json", "/llms.txt"]) {
      expect(paths).not.toContain(getAbsoluteUrl(removed));
    }
    expect(paths.every(link => new URL(link).origin === siteConfig.url && !link.includes("/search"))).toBe(true);
    expect(robots()).toMatchObject({
      rules: { allow: "/", disallow: "/api/" },
      sitemap: getAbsoluteUrl("/sitemap.xml"),
    });
  });

  it("proxy 永久重定向 /page/1 与非规范标签别名", () => {
    const pageOne = proxy(new NextRequest(getAbsoluteUrl("/page/1")));
    expect(pageOne.status).toBe(308);
    expect(pageOne.headers.get("location")).toBe(getAbsoluteUrl("/"));

    const tagAlias = proxy(new NextRequest(getAbsoluteUrl("/tags/" + encodeURIComponent("激活"))));
    expect(tagAlias.status).toBe(308);
    expect(tagAlias.headers.get("location")).toBe(getAbsoluteUrl("/tags/activation"));

    const canonicalTag = proxy(new NextRequest(getAbsoluteUrl("/tags/activation")));
    expect(canonicalTag.status).toBe(200);
    expect(canonicalTag.headers.get("location")).toBeNull();
  });
});
