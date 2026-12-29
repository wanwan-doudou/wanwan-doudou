import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { LinkCategory } from "@/components/links/LinkCategory";

export const metadata: Metadata = {
  title: "次元收藏",
  description:
    "私藏追番基地、插画社区与二次元常用传送门目录。",
  alternates: { canonical: "/links" },
};

export default function LinksPage() {
  const showAnchorNav = siteConfig.bookmarks.length > 3;

  return (
    <div>
      <PageAnimeBanner
        title="次元收藏"
        verticalLabel="次元书签 · 常用传送"
      />

      <div className="relative z-10">
        <div className="mx-auto min-h-[54vh] max-w-6xl px-6 pb-20 pt-2 sm:px-8 sm:pb-28">
          {showAnchorNav && (
            <nav
              aria-label="收藏分类跳转"
              className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-white/18 bg-black/30 px-5 py-3.5 text-xs text-white/80 backdrop-blur-md"
            >
              {siteConfig.bookmarks.map((category, idx) => (
                <a
                  key={category.title}
                  href={`#portal-${idx + 1}`}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-[#ff9fb8]"
                >
                  <span className="font-mono text-[11px] text-[#ff9fb8]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{category.title}</span>
                </a>
              ))}
            </nav>
          )}

          <div
            className={showAnchorNav ? "mt-10 space-y-10" : "space-y-10"}
          >
            {siteConfig.bookmarks.map((category, idx) => (
              <LinkCategory
                key={category.title}
                id={`portal-${idx + 1}`}
                index={idx + 1}
                title={category.title}
                description={category.description}
                items={category.items}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
