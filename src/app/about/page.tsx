import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Quote } from "lucide-react";
import { siteConfig } from "@/config/site";
import { PageAnimeBanner } from "@/components/anime/PageAnimeBanner";
import { StarlightCard } from "@/components/anime/StarlightCard";

export const metadata: Metadata = {
  title: "关于本站",
  description: `关于 ${siteConfig.title}：${siteConfig.authorBio}`,
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div>
      <PageAnimeBanner
        title="关于本站"
        subtitle="技术宅改变世界 · 这个爱酱不太聪明的二次元个人志"
        verticalLabel="角色档案 · 创作者志"
      />

      <div className="relative z-10">
        <div className="mx-auto min-h-[54vh] max-w-6xl px-6 pb-20 pt-2 sm:px-8 sm:pb-28">
          {/* 立绘感头像卡片 + 创作者个人志（全站统一通透星辉玻璃卡） */}
          <StarlightCard
            as="section"
            variant="media"
            ariaLabel="创作者档案"
            className="anime-star-glass grid grid-cols-1 items-center gap-8 rounded-2xl p-6 text-white sm:p-8 md:grid-cols-[184px_1fr] md:gap-10"
          >
            <div className="relative z-10 aspect-square w-36 overflow-hidden rounded-xl border border-white/25 bg-black/30 shadow-[0_12px_28px_-10px_rgba(0,0,0,0.6)] transition-all duration-300 ease-out group-hover:scale-[1.02] group-hover:border-[#ff9fb8]/65 group-hover:shadow-[0_14px_32px_-10px_rgba(244,114,153,0.45)] sm:w-44 md:w-full">
              <Image
                src={siteConfig.authorImage}
                alt={siteConfig.author}
                fill
                sizes="(max-width: 768px) 176px, 184px"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                priority
              />
            </div>

            <div className="relative z-10 space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-[0.06em] text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.5)] sm:text-[1.75rem]">
                  {siteConfig.author}
                </h2>
                <p className="text-xs tracking-[0.12em] text-white/70 [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]">
                  {siteConfig.authorRole}
                </p>
              </div>

              <p className="inline-flex items-center gap-2.5 text-base font-medium tracking-[0.2em] text-white/95 [text-shadow:0_1px_10px_rgba(0,0,0,0.5)]">
                <Quote
                  className="h-4 w-4 shrink-0 rotate-180 text-[#ff9fb8]"
                  aria-hidden="true"
                />
                <span>{siteConfig.authorBio}</span>
                <Quote
                  className="h-4 w-4 shrink-0 text-[#ff9fb8]"
                  aria-hidden="true"
                />
              </p>

              <div className="flex flex-wrap items-center gap-3 border-t border-white/15 pt-4 text-xs font-medium">
                {siteConfig.links.map((link) => (
                  <a
                    key={link.name}
                    href={link.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group/pill relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-white/92 backdrop-blur-sm transition-all duration-250 hover:-translate-y-0.5 hover:border-[#ff8fab]/80 hover:bg-[#d95375]/34 hover:text-white hover:shadow-[0_8px_20px_-8px_rgba(240,124,154,0.55)]"
                  >
                    <span>{link.name}</span>
                    <span className="font-mono text-white/70 group-hover/pill:text-white/90">
                      {link.handle}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-white/65 transition-transform group-hover/pill:-translate-y-0.5 group-hover/pill:translate-x-0.5 group-hover/pill:text-white" />
                  </a>
                ))}

                <Link
                  href="/wallpaper"
                  className="group/pill relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-white/92 backdrop-blur-sm transition-all duration-250 hover:-translate-y-0.5 hover:border-[#ff8fab]/80 hover:bg-[#d95375]/34 hover:text-white hover:shadow-[0_8px_20px_-8px_rgba(240,124,154,0.55)]"
                >
                  <span
                    aria-hidden="true"
                    className="text-[10px] text-[#ff9fb8] group-hover/pill:text-white"
                  >
                    ✦
                  </span>
                  <span>壁纸画廊</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-white/65 transition-transform group-hover/pill:-translate-y-0.5 group-hover/pill:translate-x-0.5 group-hover/pill:text-white" />
                </Link>
              </div>
            </div>
          </StarlightCard>
        </div>
      </div>
    </div>
  );
}
