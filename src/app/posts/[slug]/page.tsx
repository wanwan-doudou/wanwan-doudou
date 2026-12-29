import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  getPostBySlug,
  getPostSlugs,
  resolvePostAlias,
} from "@/lib/content/repository";
import {
  getAbsoluteUrl,
  getPostHref,
  safeDecodeParam,
} from "@/lib/content/urls";
import { siteConfig } from "@/config/site";
import { PostContent } from "@/components/post/PostContent";
import { PostBackButton } from "@/components/post/PostBackButton";
import { PostHeroWallpaper } from "@/components/post/PostHeroWallpaper";
import { TableOfContents } from "@/components/post/TableOfContents";
import { ReadingProgressBar } from "@/components/post/ReadingProgressBar";
import { cn } from "@/lib/utils";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return getPostSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const decoded = safeDecodeParam(slug);
  const post = getPostBySlug(decoded);

  if (!post) {
    return { title: "内容未找到" };
  }

  const canonical = getPostHref(post.slug);
  const ogImages = post.cover
    ? [
        {
          url: post.cover.startsWith("http")
            ? post.cover
            : getAbsoluteUrl(post.cover),
          alt: post.title,
        },
      ]
    : undefined;

  return {
    title: post.title,
    description: post.excerpt,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      url: getAbsoluteUrl(canonical),
      publishedTime: post.date,
      modifiedTime: post.updatedAt || post.date,
      authors: [siteConfig.author],
      tags: post.tags.map((t) => t.name),
      images: ogImages,
    },
    twitter: {
      card: ogImages ? "summary_large_image" : "summary",
      title: post.title,
      description: post.excerpt,
    },
  };
}

export default async function PostPage({ params }: PageProps) {
  const { slug } = await params;
  const decodedSlug = safeDecodeParam(slug);
  const post = getPostBySlug(decodedSlug);

  if (!post) {
    const aliasTarget = resolvePostAlias(decodedSlug);
    if (aliasTarget) {
      permanentRedirect(getPostHref(aliasTarget));
    }
    notFound();
  }

  const blogPostingJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    dateModified: post.updatedAt || post.date,
    author: {
      "@type": "Person",
      name: siteConfig.author,
      url: siteConfig.links[0]?.link,
    },
    mainEntityOfPage: getAbsoluteUrl(getPostHref(post.slug)),
    wordCount: post.reading.totalWords,
    keywords: post.tags.map((t) => t.name).join(", "),
    articleSection: post.category.name,
    inLanguage: siteConfig.locale,
  }).replace(/</g, "\\u003c");

  const hasNeighbors = Boolean(post.neighbors.prev || post.neighbors.next);
  const hasToc = post.toc.length > 0;

  return (
    <>
      <ReadingProgressBar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: blogPostingJsonLd }}
      />

      {/* 顶部无缝通透标题区（与下方正文列宽严格对齐，零黑边硬断层） */}
      <PostHeroWallpaper
        postId={post.id}
        explicitCover={post.cover}
        postTitle={post.title}
        categoryName={post.category.name}
        categorySlug={post.category.slug}
        date={post.date}
        tags={post.tags}
        hasToc={hasToc}
      />

      {/* 透明内容壳层：底层全站壁纸无缝流淌，正文与侧栏由高雅通透毛玻璃卡片承接 */}
      <div className="relative z-10">
        <div className="mx-auto max-w-5xl px-6 pb-16 pt-2 sm:pb-24 sm:pt-3">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* 主正文栏 */}
            <div
              className={cn(
                "min-w-0",
                hasToc ? "lg:col-span-9" : "lg:col-span-10 lg:col-start-2"
              )}
            >
              {/* 高对比通透阅读面板（去掉与正文首段重复的自动摘要区，直接进入阅读） */}
              <div className="anime-reading-surface relative overflow-hidden rounded-2xl p-6 sm:p-10">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-accent/45 to-transparent"
                />

                {/* 移动端折叠目录 */}
                {hasToc && (
                  <div className="lg:hidden">
                    <TableOfContents items={post.toc} />
                  </div>
                )}

                {/* 正文排版 */}
                <div className="mx-auto max-w-[70ch]">
                  <PostContent key={post.id} content={post.html} />
                </div>
              </div>

              {/* 文章底部返回按钮 */}
              <div className="mt-6 flex items-center justify-start">
                <PostBackButton />
              </div>

              {/* 相关延伸阅读 */}
              {post.related.length > 0 && (
                <section
                  aria-label="相关延伸阅读"
                  className="editorial-surface mt-8 space-y-6 rounded-2xl p-6 sm:p-7"
                >
                  <div className="flex items-center gap-3">
                    <span className="h-px w-5 bg-accent" aria-hidden="true" />
                    <h2 className="font-mono text-[11px] tracking-[0.26em] text-ink-muted uppercase">
                      RELATED
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {post.related.map((item) => (
                      <Link
                        key={item.id}
                        href={getPostHref(item.slug)}
                        className="group flex flex-col justify-between rounded-xl border border-border bg-surface/65 p-4 transition-colors hover:border-border-strong"
                      >
                        <div>
                          <div className="text-[11px] text-accent">
                            {item.reason}
                          </div>
                          <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-accent">
                            {item.title}
                          </h3>
                        </div>
                        <div className="mt-4 flex items-center justify-between font-mono text-[11px] text-ink-muted tabular-nums">
                          <span>{item.date}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* 上下篇导航（存在相邻文章时按需展示） */}
              {hasNeighbors && (
                <nav
                  aria-label="上一篇与下一篇文章"
                  className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  {post.neighbors.prev ? (
                    <Link
                      href={getPostHref(post.neighbors.prev.slug)}
                      className="editorial-surface group block space-y-1.5 rounded-2xl p-5 transition-colors hover:border-border-strong"
                    >
                      <div className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                        <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                        <span>上一篇</span>
                      </div>
                      <div className="line-clamp-1 text-sm font-medium text-foreground transition-colors group-hover:text-accent">
                        {post.neighbors.prev.title}
                      </div>
                    </Link>
                  ) : (
                    <div />
                  )}

                  {post.neighbors.next ? (
                    <Link
                      href={getPostHref(post.neighbors.next.slug)}
                      className="editorial-surface group block space-y-1.5 rounded-2xl p-5 text-right transition-colors hover:border-border-strong"
                    >
                      <div className="inline-flex items-center justify-end gap-1.5 text-xs text-ink-muted">
                        <span>下一篇</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <div className="line-clamp-1 text-sm font-medium text-foreground transition-colors group-hover:text-accent">
                        {post.neighbors.next.title}
                      </div>
                    </Link>
                  ) : (
                    <div />
                  )}
                </nav>
              )}
            </div>

            {/* 桌面端右侧极简细线目录 */}
            {hasToc && (
              <div className="hidden lg:col-span-3 lg:block">
                <TableOfContents items={post.toc} />
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
