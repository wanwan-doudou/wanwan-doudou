import type { Metadata } from "next";
import { getAllTags, getContentStats } from "@/lib/content/repository";
import { buildTagBubbleItems } from "@/lib/content/tag-avatars";
import { siteConfig } from "@/config/site";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { TagBubbleCloud } from "@/components/tags/TagBubbleCloud";

export const metadata: Metadata = {
  title: "标签索引",
  description: "按话题标签编排的次元手记角色徽章星海。",
  alternates: { canonical: "/tags" },
};

const MIN_POSTS_FOR_STATS = 10;

export default function TagsIndexPage() {
  const tags = getAllTags();
  const stats = getContentStats();
  const showStatsMeta = stats.totalPosts >= MIN_POSTS_FOR_STATS;
  const bubbleItems = buildTagBubbleItems(tags);

  return (
    <div>
      <PageAnimeBanner
        title="标签索引"
        verticalLabel="话题索引 · 角色徽章"
        meta={
          showStatsMeta ? (
            <span className="font-mono tabular-nums">
              {tags.length} 个标签 · {stats.totalPosts} 篇内容
            </span>
          ) : undefined
        }
      />

      <div className="relative z-10">
        <div className="mx-auto min-h-[54vh] max-w-6xl px-6 pb-20 pt-2 sm:px-8 sm:pb-28">
          <section aria-label="话题标签">
            {bubbleItems.length === 0 ? (
              <p className="py-10 text-sm text-white/85 [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]">
                暂无可用标签。
              </p>
            ) : (
              <TagBubbleCloud
                items={bubbleItems}
                fallbackAvatar={siteConfig.authorImage}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
