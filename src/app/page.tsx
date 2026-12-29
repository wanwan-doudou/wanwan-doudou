import { notFound } from "next/navigation";
import { PostListPage } from "@/components/posts/PostListPage";
import { getCategoryBySlug, getPaginatedPosts } from "@/lib/content/repository";
import { siteConfig } from "@/config/site";

interface HomeProps {
  searchParams: Promise<{ category?: string | string[]; page?: string | string[] }>;
}

function takeFirst(value?: string | string[]): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const rawCategory = takeFirst(params.category)?.trim();
  const rawPage = takeFirst(params.page)?.trim();

  if (rawCategory) {
    const validCat = getCategoryBySlug(rawCategory);
    if (!validCat) {
      notFound();
    }
  }

  let currentPage = 1;
  if (rawPage) {
    if (!/^[1-9]\d*$/.test(rawPage)) {
      notFound();
    }
    currentPage = Number(rawPage);
    const { totalPages } = getPaginatedPosts({
      page: 1,
      pageSize: siteConfig.postsPerPage,
      category: rawCategory,
    });
    if (currentPage > Math.max(totalPages, 1)) {
      notFound();
    }
  }

  return <PostListPage currentPage={currentPage} categorySlug={rawCategory} />;
}
