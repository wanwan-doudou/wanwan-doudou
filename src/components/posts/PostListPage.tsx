import { siteConfig } from "@/config/site";
import {
  getAllPostsMeta,
  getPaginatedPosts,
} from "@/lib/content/repository";
import { AnimeHeroStage } from "@/components/anime/AnimeHeroStage";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { InteractivePostFeed } from "@/components/posts/InteractivePostFeed";
import { cn } from "@/lib/utils";

interface PostListPageProps {
  currentPage: number;
  categorySlug?: string;
}

export function PostListPage({ currentPage, categorySlug }: PostListPageProps) {
  const isFirstLanding = currentPage === 1 && !categorySlug;
  const allPosts = getAllPostsMeta();

  const { totalPages, category } = getPaginatedPosts({
    page: currentPage,
    pageSize: siteConfig.postsPerPage,
    category: categorySlug,
  });

  return (
    <div>
      {/* 首页电影感全屏画境 Hero；直接访问分类或分页链接时衔接全景动漫横幅 */}
      {isFirstLanding ? (
        <AnimeHeroStage />
      ) : (
        <PageAnimeBanner
          title={category ? category.name : "全部文章"}
          subtitle={
            category?.description ||
            `第 ${currentPage} / ${Math.max(totalPages, 1)} 页`
          }
          verticalLabel="次元手记 · 分类卷宗"
        />
      )}

      {/* 透明内容容器：全站统一 max-w-6xl px-6 sm:px-8 严格对齐，预留舒适画境呼吸空间 */}
      <div className="relative z-10">
        <div
          className={cn(
            "mx-auto max-w-6xl space-y-10 px-6 sm:px-8",
            isFirstLanding
              ? "pb-24 pt-12 sm:pb-32 sm:pt-16"
              : "min-h-[54vh] pb-24 pt-4 sm:pb-28 sm:pt-6"
          )}
        >
          <InteractivePostFeed
            allPosts={allPosts}
            pageSize={siteConfig.postsPerPage}
            initialPage={currentPage}
            initialCategory={categorySlug}
          />
        </div>
      </div>
    </div>
  );
}
