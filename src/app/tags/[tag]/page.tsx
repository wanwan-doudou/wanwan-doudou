import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  getAllTags,
  getPostsByTagSlug,
  getTagStaticParams,
  resolveTagParam,
} from "@/lib/content/repository";
import { getTagHref, safeDecodeParam } from "@/lib/content/urls";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { PostRowCard } from "@/components/posts/PostRowCard";

interface PageProps {
  params: Promise<{ tag: string }>;
}

export async function generateStaticParams() {
  // 直接返回未编码规范 slug，由 Next.js 在路由边界统一处理，彻底杜绝双重编码
  return getTagStaticParams().map((tag) => ({ tag }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { tag } = await params;
  const resolved = resolveTagParam(safeDecodeParam(tag));
  if (!resolved) return { title: "标签未找到" };

  return {
    title: `标签：${resolved.tag.name}`,
    description: `收录标签「${resolved.tag.name}」的全部 ${resolved.tag.count} 篇文章。`,
    alternates: { canonical: getTagHref(resolved.tag.slug) },
  };
}

export default async function TagDetailPage({ params }: PageProps) {
  const { tag } = await params;
  const decoded = safeDecodeParam(tag);
  const resolved = resolveTagParam(decoded);

  if (!resolved) {
    notFound();
  }

  // 兼容旧中文标签或大小写异体，永久跳转至规范 slug
  if (!resolved.isCanonical) {
    permanentRedirect(getTagHref(resolved.tag.slug));
  }

  const posts = getPostsByTagSlug(resolved.tag.slug);
  const otherTags = getAllTags()
    .filter((item) => item.slug !== resolved.tag.slug)
    .slice(0, 10);

  return (
    <div>
      <PageAnimeBanner
        title={`#${resolved.tag.name}`}
        verticalLabel="话题卷宗 · 标签筛选"
      />

      <div className="relative z-10">
        <div className="mx-auto min-h-[54vh] max-w-6xl space-y-6 px-6 pb-20 pt-2 sm:px-8 sm:pb-28">
          <div className="flex items-center">
            <Link
              href="/tags"
              className="group relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-white/18 bg-black/26 px-4 py-1.5 text-xs font-medium tracking-[0.08em] text-white/90 backdrop-blur-md [text-shadow:0_1px_8px_rgba(0,0,0,0.45)] transition-all duration-300 ease-out hover:-translate-x-0.5 hover:border-[#ff8fab]/70 hover:bg-[#d95375]/28 hover:text-white hover:shadow-[0_10px_24px_-10px_rgba(240,124,154,0.45)]"
            >
              <span aria-hidden="true" className="anime-sheen" />
              <ArrowLeft
                className="relative z-10 h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
              <span className="relative z-10">返回标签索引</span>
            </Link>
          </div>

          <section aria-label={`标签 ${resolved.tag.name} 下的文章列表`}>
            {posts.length === 0 ? (
              <div className="rounded-2xl border border-white/14 bg-black/14 px-6 py-14 text-center">
                <p className="text-sm text-white/90 [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]">
                  该标签下暂无公开文章。
                </p>
                <Link
                  href="/tags"
                  className="mt-4 inline-block text-xs font-medium text-[#ff9fb8] transition-colors hover:text-white hover:underline"
                >
                  返回标签索引 →
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {posts.map((post, idx) => (
                  <PostRowCard key={post.id} post={post} index={idx} />
                ))}
              </div>
            )}
          </section>

          {otherTags.length > 0 && (
            <section aria-label="其他标签" className="space-y-4 pt-2">
              <div className="flex items-center justify-between border-b border-white/15 pb-3">
                <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]">
                  <span aria-hidden="true" className="text-[11px] text-[#ff8fab]">
                    ✦
                  </span>
                  <span>其他标签</span>
                </h2>
                <Link
                  href="/tags"
                  className="text-xs text-white/80 [text-shadow:0_1px_8px_rgba(0,0,0,0.75)] transition-colors hover:text-[#ff9fb8]"
                >
                  全部标签 →
                </Link>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {otherTags.map((other) => (
                  <Link
                    key={other.slug}
                    href={getTagHref(other.slug)}
                    className="group relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-white/22 bg-black/28 px-3.5 py-1.5 text-xs font-medium tracking-[0.04em] text-white/95 backdrop-blur-md [text-shadow:0_1px_8px_rgba(0,0,0,0.55)] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-[#ff8fab]/80 hover:bg-[#d95375]/34 hover:text-white hover:shadow-[0_8px_20px_-8px_rgba(240,124,154,0.55)]"
                  >
                    <span aria-hidden="true" className="anime-sheen" />
                    <span
                      aria-hidden="true"
                      className="relative z-10 font-mono text-[#ff9fb8] group-hover:text-white"
                    >
                      #
                    </span>
                    <span className="relative z-10">{other.name}</span>
                    {other.count >= 2 && (
                      <span className="relative z-10 rounded-full bg-white/14 px-1.5 py-0.5 font-mono text-[10px] text-white/85 tabular-nums group-hover:bg-white/22 group-hover:text-white">
                        {other.count}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
