import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { getAllPostsMeta, getAllTags, getPaginatedPosts } from "@/lib/content/repository";
import { getAbsoluteUrl, getPageHref, getPostHref, getTagHref } from "@/lib/content/urls";

export default function sitemap(): MetadataRoute.Sitemap {
  const { totalPages } = getPaginatedPosts();
  return [
    ...siteConfig.menu.map(item => ({ url: getAbsoluteUrl(item.url) })),
    ...Array.from({ length: Math.max(0, totalPages - 1) }, (_, i) => ({ url: getAbsoluteUrl(getPageHref(i + 2)) })),
    ...getAllTags().map(t => ({ url: getAbsoluteUrl(getTagHref(t.slug)) })),
    ...getAllPostsMeta().map(p => ({ url: getAbsoluteUrl(getPostHref(p.slug)), lastModified: p.updatedAt ?? p.date })),
  ];
}
