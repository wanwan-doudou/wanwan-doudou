import { NextResponse, type NextRequest } from "next/server";
import { resolveTagParam } from "@/lib/content/repository";
import { getTagHref, safeDecodeParam } from "@/lib/content/urls";

/**
 * 在请求落入静态页面缓存之前处理规范化重定向：
 * 1. /page/1 统一永久跳转首页 /，返回单值 Location；
 * 2. 标签大小写与中文别名重定向，避免在 Windows 等大小写不敏感文件系统上
 *    访问 /tags/Vue 时生成 308 缓存覆写规范 /tags/vue 页面。
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/page/1") {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = "/";
    return NextResponse.redirect(targetUrl, 308);
  }

  if (!pathname.startsWith("/tags/")) {
    return NextResponse.next();
  }

  const rawSegment = pathname.slice("/tags/".length);
  if (!rawSegment || rawSegment.includes("/")) {
    return NextResponse.next();
  }

  const decoded = safeDecodeParam(rawSegment);
  const resolved = resolveTagParam(decoded);

  if (resolved && !resolved.isCanonical) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = getTagHref(resolved.tag.slug);
    return NextResponse.redirect(targetUrl, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/page/1", "/tags/:tag"],
};
