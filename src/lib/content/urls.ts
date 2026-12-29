import { siteConfig } from "@/config/site";

export function getPostHref(slug: string): string {
  return `/posts/${encodeURIComponent(slug)}`;
}

export function getTagHref(tagSlug: string): string {
  return `/tags/${encodeURIComponent(tagSlug)}`;
}

export function getCategoryHref(categorySlug: string): string {
  return `/?category=${encodeURIComponent(categorySlug)}`;
}

export function getPageHref(page: number, category?: string): string {
  if (category) return getCategoryHref(category) + (page > 1 ? `&page=${page}` : "");
  return page > 1 ? `/page/${page}` : "/";
}

export function getAbsoluteUrl(pathname: string): string {
  return new URL(siteConfig.url + "/" + pathname.replace(/^[/\\]+/, "")).href;
}

export function safeDecodeParam(param: string): string {
  try {
    return decodeURIComponent(param);
  } catch {
    return param;
  }
}
