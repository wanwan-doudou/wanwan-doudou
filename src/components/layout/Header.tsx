"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Menu, SlidersHorizontal, X } from "lucide-react";
import { siteConfig } from "@/config/site";
import { AnimeTooltip } from "@/components/anime/AnimeTooltip";
import {
  usePreferences,
  type WallpaperVeil,
} from "@/components/providers/PreferencesProvider";
import { cn } from "@/lib/utils";

const VEIL_OPTIONS: Array<{
  value: WallpaperVeil;
  label: string;
}> = [
  { value: "clear", label: "通透" },
  { value: "balanced", label: "平衡" },
  { value: "focus", label: "专注" },
];

interface ToggleSwitchRowProps {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleSwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: ToggleSwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <div className="text-xs font-medium text-foreground">{label}</div>
        <div className="mt-0.5 text-[11px] text-ink-muted">{hint}</div>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors duration-200",
          checked ? "bg-accent" : "bg-border-strong"
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200",
            checked ? "translate-x-4.5" : "translate-x-0.5"
          )}
        />
      </button>
    </div>
  );
}

function HeaderView({ isFullHero }: { isFullHero: boolean }) {
  const pathname = usePathname();
  const {
    atmosphereEnabled,
    setAtmosphereEnabled,
    autoRotateWallpaper,
    setAutoRotateWallpaper,
    autoRotateCovers,
    setAutoRotateCovers,
    wallpaperVeil,
    setWallpaperVeil,
    particlesEnabled,
    setParticlesEnabled,
    sakanaEnabled,
    setSakanaEnabled,
  } = usePreferences();

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const isArticle = pathname.startsWith("/posts/");
    const updateScroll = () => {
      // 全站背景均为持续淡入高清壁纸：顶部透明悬浮，下滑后平滑过渡为通透毛玻璃条
      const threshold = isFullHero
        ? window.innerHeight * 0.76
        : Math.max(isArticle ? 180 : 120, window.innerHeight * (isArticle ? 0.28 : 0.18));
      setScrolled(window.scrollY > threshold);
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
    };
  }, [pathname, isFullHero]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        settingsRef.current &&
        !settingsRef.current.contains(event.target as Node)
      ) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  const isTransparent = !scrolled && !mobileMenuOpen;

  const isNavActive = (url: string) => {
    if (url === "/") {
      return pathname === "/" || pathname.startsWith("/page/");
    }
    return pathname === url || pathname.startsWith(`${url}/`);
  };

  const iconBtnClass = cn(
    "inline-flex h-8 w-8 items-center justify-center rounded-full transition-all duration-200 hover:scale-105 active:scale-95",
    isTransparent
      ? "text-white/85 hover:bg-white/15 hover:text-white hover:shadow-[0_0_14px_-3px_rgba(240,124,154,0.5)]"
      : "text-ink-secondary hover:bg-accent-soft hover:text-accent"
  );

  return (
    <header
      data-header-transparent={isTransparent ? "true" : "false"}
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b transition-colors duration-300",
        isTransparent ? "border-white/20" : "border-border"
      )}
    >
      {/* 独立背景层：顶部完全透明羽化不割裂壁纸，滚动后平滑过渡为柔和通透毛玻璃条 */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-0 transition-all duration-300",
          isTransparent
            ? "bg-gradient-to-b from-black/45 via-black/15 to-transparent"
            : "bg-white/75 backdrop-blur-md dark:bg-[#0f1117]/75"
        )}
      />

      <div className="relative z-10 mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6 sm:px-8">
        {/* 左侧：克制圆形头像（28px）+ 宽字距站点名 */}
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-3 py-1 focus-visible:outline-none"
        >
          <span
            className={cn(
              "relative h-7 w-7 shrink-0 overflow-hidden rounded-full border transition-all duration-300 ease-out group-hover:scale-105 group-hover:-rotate-3 group-hover:border-accent/70 group-hover:shadow-[0_0_16px_-2px_rgba(240,124,154,0.55)]",
              isTransparent ? "border-white/40" : "border-border-strong"
            )}
          >
            <Image
              src={siteConfig.authorImage}
              alt={siteConfig.author}
              fill
              sizes="28px"
              className="object-cover"
              priority
            />
          </span>
          <span
            className={cn(
              "truncate text-sm font-medium tracking-[0.14em] transition-colors",
              isTransparent
                ? "text-white group-hover:text-white/85"
                : "text-foreground group-hover:text-accent"
            )}
          >
            {siteConfig.title}
          </span>
        </Link>

        {/* 中部：纯文字极简宽字距导航，悬浮中心生长樱绯渐隐流光条，激活态缀微光点 */}
        <nav aria-label="主导航" className="hidden items-center gap-7 lg:flex">
          {siteConfig.menu.map((item) => {
            const active = isNavActive(item.url);
            return (
              <Link
                key={item.url}
                href={item.url}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative inline-flex items-center gap-1.5 py-1.5 text-[13px] tracking-[0.16em] transition-colors duration-200",
                  isTransparent
                    ? active
                      ? "font-medium text-white"
                      : "text-white/78 hover:text-white"
                    : active
                      ? "font-medium text-foreground"
                      : "text-ink-secondary hover:text-accent"
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full bg-accent shadow-[0_0_6px_var(--accent)]"
                  />
                )}
                <span>{item.title}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] origin-center rounded-full bg-gradient-to-r from-transparent via-accent to-transparent transition-transform duration-300 ease-out",
                    active
                      ? "scale-x-100 opacity-100"
                      : "scale-x-0 opacity-85 group-hover:scale-x-100"
                  )}
                />
              </Link>
            );
          })}
        </nav>

        {/* 右侧：极简纯图标操作区（仅保留画境与界面偏好按钮） */}
        <div className="flex shrink-0 items-center gap-1">
          {/* 日系画境与界面偏好面板 */}
          <div className="relative" ref={settingsRef}>
            <AnimeTooltip
              content="画境与界面偏好"
              side="bottom"
              disabled={settingsOpen}
            >
              <button
                type="button"
                aria-label="画境与界面设置"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((prev) => !prev)}
                className={cn(
                  iconBtnClass,
                  settingsOpen &&
                    (isTransparent
                      ? "bg-white/18 text-white"
                      : "bg-surface-subtle text-accent")
                )}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </AnimeTooltip>

            {settingsOpen && (
              <div className="absolute right-0 mt-3 w-76 max-w-[calc(100vw-2rem)] rounded-xl border border-border-strong bg-surface/97 p-4 text-foreground shadow-[var(--shadow-panel)] backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <span className="text-xs font-medium tracking-[0.14em] text-foreground">
                    阅读与画境偏好
                  </span>
                </div>

                {/* 画境通透度三选（开启背景壁纸时显示） */}
                {atmosphereEnabled && (
                  <div className="mt-3">
                    <div className="mb-1.5 text-[11px] tracking-[0.08em] text-ink-muted">
                      画境通透度
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-surface-subtle p-1">
                      {VEIL_OPTIONS.map((opt) => {
                        const active = wallpaperVeil === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setWallpaperVeil(opt.value)}
                            className={cn(
                              "rounded-md py-1.5 text-xs transition-colors",
                              active
                                ? "bg-surface font-medium text-accent shadow-xs"
                                : "text-ink-secondary hover:text-foreground"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 核心开关 */}
                <div
                  className={cn(
                    "mt-3 divide-y divide-border/70",
                    atmosphereEnabled && "border-t border-border pt-1.5"
                  )}
                >
                  <ToggleSwitchRow
                    id="pref-atmosphere-toggle"
                    label="动态壁纸背景"
                    hint="关闭可切回素净纯色阅读"
                    checked={atmosphereEnabled}
                    onChange={setAtmosphereEnabled}
                  />
                  <ToggleSwitchRow
                    id="pref-autorotate-toggle"
                    label="自动轮播画境"
                    hint="每 10 秒淡入轮播高清原画"
                    checked={atmosphereEnabled && autoRotateWallpaper}
                    onChange={setAutoRotateWallpaper}
                  />
                  <ToggleSwitchRow
                    id="pref-cover-rotate-toggle"
                    label="封面与吧唧同步轮换"
                    hint="跟随动态背景同步轮换文章封面与标签吧唧"
                    checked={autoRotateCovers}
                    onChange={setAutoRotateCovers}
                  />
                  <ToggleSwitchRow
                    id="pref-particles-toggle"
                    label="落樱飘瓣"
                    hint="轻盈飘落的空气感樱瓣"
                    checked={particlesEnabled}
                    onChange={setParticlesEnabled}
                  />
                  <ToggleSwitchRow
                    id="pref-sakana-toggle"
                    label="石蒜看板娘"
                    hint="桌面端右下角互动小挂件"
                    checked={sakanaEnabled}
                    onChange={setSakanaEnabled}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 移动端菜单按钮 */}
          <button
            type="button"
            aria-label={mobileMenuOpen ? "关闭导航菜单" : "打开导航菜单"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className={cn(iconBtnClass, "lg:hidden")}
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* 移动端导航抽屉 */}
      {mobileMenuOpen && (
        <nav
          aria-label="移动端导航"
          className="relative z-10 border-t border-border bg-white/88 px-5 py-4 backdrop-blur-md dark:bg-[#0f1117]/90 lg:hidden"
        >
          <div className="grid grid-cols-2 gap-1">
            {siteConfig.menu.map((item) => {
              const active = isNavActive(item.url);
              return (
                <Link
                  key={item.url}
                  href={item.url}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm tracking-[0.12em] transition-colors",
                    active
                      ? "bg-surface-subtle font-medium text-accent"
                      : "text-ink-secondary hover:bg-surface-subtle/60 hover:text-foreground"
                  )}
                >
                  <span>{item.title}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-accent"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}

function HeaderWithSearchParams() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFullHero = pathname === "/" && !searchParams.get("category");
  return <HeaderView isFullHero={isFullHero} />;
}

export function Header() {
  const pathname = usePathname();
  return (
    <Suspense fallback={<HeaderView isFullHero={pathname === "/"} />}>
      <HeaderWithSearchParams />
    </Suspense>
  );
}
