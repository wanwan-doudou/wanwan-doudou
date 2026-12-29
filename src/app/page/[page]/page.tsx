import { notFound, permanentRedirect } from "next/navigation";
import { getPaginatedPosts } from "@/lib/content/repository";
import { PostListPage } from "@/components/posts/PostListPage";
import { siteConfig } from "@/config/site";

interface PageProps {
  params: Promise<{ page: string }>;
}

function getTotalPages(): number {
  const { totalPages } = getPaginatedPosts({
    page: 1,
    pageSize: siteConfig.postsPerPage,
  });
  return totalPages;
}

// URL 里的页码必须是正整数，"2.5"、"abc"、"01" 之类一律视为无效
function parsePageParam(page: string): number | null {
  if (!/^[1-9]\d*$/.test(page)) return null;
  return Number(page);
}

export async function generateStaticParams() {
  const totalPages = getTotalPages();
  return Array.from({ length: Math.max(totalPages - 1, 0) }, (_, index) => ({
    page: String(index + 2),
  }));
}

export async function generateMetadata({ params }: PageProps) {
  const { page } = await params;
  const currentPage = parsePageParam(page);
  const totalPages = getTotalPages();

  if (currentPage === null || currentPage > totalPages) {
    return { title: "页面未找到" };
  }

  return {
    title: `次元手记 · 第 ${currentPage} 页`,
    description: `${siteConfig.description} - 第 ${currentPage} 页`,
    alternates: {
      canonical: currentPage === 1 ? "/" : `/page/${currentPage}`,
    },
  };
}

export default async function PostsPaginationPage({ params }: PageProps) {
  const { page } = await params;
  const currentPage = parsePageParam(page);
  const totalPages = getTotalPages();

  if (currentPage === null || currentPage > totalPages) {
    notFound();
  }

  if (currentPage === 1) {
    permanentRedirect("/");
  }

  return <PostListPage currentPage={currentPage} />;
}
