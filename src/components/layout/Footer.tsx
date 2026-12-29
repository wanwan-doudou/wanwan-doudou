import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { getContentStats } from "@/lib/content/repository";
import { VisitorCounter } from "@/components/layout/VisitorCounter";

export function Footer() {
  const currentYear = getContentStats().builtAt.slice(0, 4);

  return (
    <footer className="relative z-10 border-t border-white/55 bg-white/62 backdrop-blur-xl">
      {/* 顶部居中渐隐樱绯微光丝带与克制菱星 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center"
      >
        <span className="h-[1.5px] w-full max-w-2xl bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
        <span className="absolute -top-[7px] rounded-full bg-white/90 px-2 text-[10px] leading-none text-accent shadow-[0_0_10px_var(--accent-soft)]">
          ✦
        </span>
      </div>

      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-5 sm:flex-row sm:px-8">
        {/* 左侧：小巧头像 + 版权落款 + 静默访客统计 */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-ink-secondary sm:justify-start">
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 transition-colors hover:text-accent"
          >
            <span className="relative h-[22px] w-[22px] shrink-0 overflow-hidden rounded-full border border-white/80 shadow-xs transition-all duration-300 group-hover:scale-105 group-hover:border-accent/65 group-hover:shadow-[0_0_12px_-2px_rgba(240,124,154,0.5)]">
              <Image
                src={siteConfig.authorImage}
                alt={siteConfig.author}
                fill
                sizes="22px"
                className="object-cover"
              />
            </span>
            <span className="font-mono text-[11px] tracking-[0.04em] text-ink-muted">
              © {currentYear}
            </span>
            <span className="font-medium tracking-[0.1em] text-foreground transition-colors group-hover:text-accent">
              {siteConfig.author}
            </span>
          </Link>
          <VisitorCounter />
        </div>

        {/* 右侧：一行轻盈站内导航与外链 */}
        <nav
          aria-label="页脚导航"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs tracking-[0.08em] text-ink-secondary sm:justify-end"
        >
          {siteConfig.menu.map((item) => (
            <Link
              key={item.url}
              href={item.url}
              className="transition-colors duration-200 hover:text-accent"
            >
              {item.title}
            </Link>
          ))}

          <span
            aria-hidden="true"
            className="hidden h-3 w-px bg-border-strong/70 sm:inline-block"
          />

          <Link
            href="/rss.xml"
            prefetch={false}
            className="font-mono text-[11px] tracking-[0.06em] text-ink-muted transition-colors duration-200 hover:text-accent"
          >
            RSS
          </Link>

          {siteConfig.links[0]?.link && (
            <a
              href={siteConfig.links[0].link}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] tracking-[0.06em] text-ink-muted transition-colors duration-200 hover:text-accent"
            >
              GitHub
            </a>
          )}
        </nav>
      </div>
    </footer>
  );
}
