import Link from "next/link";
import Image from "next/image";
import type { PostSummary } from "@/lib/content/types";
import { getPostHref } from "@/lib/content/urls";
import { PostAnimeCover } from "@/components/posts/PostAnimeCover";
import { StarlightCard } from "@/components/anime/StarlightCard";

interface PostRowCardProps {
  post: PostSummary;
  compact?: boolean;
  featured?: boolean;
  index?: number;
}

/**
 * 纯净二次元星芒画报文章卡片（与壁纸画廊统一 GitHub 星辉流光语言）：
 * - 16:9 全画幅二次元封面图 + 底部柔和羽化标题，无正文摘要与直角角标；
 * - 悬浮时轻盈上浮、光标棱光边框流转、星芒错落闪烁。
 */
export function PostRowCard({ post, index = 0 }: PostRowCardProps) {
  const postHref = getPostHref(post.slug);

  return (
    <StarlightCard
      as="article"
      variant="media"
      hoverOnlyStars
      className="aspect-video rounded-2xl border border-white/30 bg-black/25 shadow-[0_14px_34px_-16px_rgba(15,23,42,0.34)] transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-[var(--accent)]/60 hover:shadow-[0_22px_48px_-14px_rgba(217,83,117,0.34),0_0_0_1px_rgba(217,83,117,0.22)]"
    >
      <Link
        href={postHref}
        className="relative block h-full w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        {post.cover ? (
          <Image
            src={post.cover}
            alt={post.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
          />
        ) : (
          <PostAnimeCover
            postKey={post.id}
            index={index}
            alt={post.title}
          />
        )}

        {/* 画面底部柔和暗色羽化：仅衬托标题清晰度，保持上半画幅通透 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-3/5 bg-gradient-to-t from-black/78 via-black/32 to-transparent transition-opacity duration-300 group-hover:from-black/82"
        />

        {/* 纯净文章标题层（无正文、无底条、无直角角标） */}
        <div className="absolute inset-x-0 bottom-0 z-20 px-5 pb-4 pt-8">
          <h3 className="flex items-center justify-between gap-3 text-base font-medium leading-snug tracking-[0.04em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-colors duration-300 group-hover:text-[#ffd6e1] sm:text-lg">
            <span className="line-clamp-2">{post.title}</span>
            <span
              aria-hidden="true"
              className="shrink-0 text-xs text-[var(--accent)] opacity-0 transition-all duration-300 group-hover:scale-110 group-hover:opacity-100"
            >
              ✦
            </span>
          </h3>
        </div>
      </Link>
    </StarlightCard>
  );
}
