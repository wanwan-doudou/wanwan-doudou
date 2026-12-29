"use client";

import { useEffect, useState } from "react";
import { ChevronDown, List } from "lucide-react";
import type { TocItem } from "@/lib/content/types";
import { cn } from "@/lib/utils";

interface TableOfContentsProps {
  items: TocItem[];
}

/**
 * 极简细线章节目录：移动端折叠展开，桌面端 Sticky 细竖线高亮定位
 */
export function TableOfContents({ items }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (items.length === 0) return;

    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-84px 0px -68% 0px",
        threshold: [0, 1],
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId)
  );

  return (
    <>
      {/* 移动端折叠目录 */}
      <div className="editorial-surface mb-8 rounded-xl lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="flex w-full items-center justify-between px-4 py-3 text-xs font-medium tracking-[0.08em] text-foreground"
        >
          <span className="inline-flex items-center gap-2">
            <List className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>目录</span>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              ({items.length})
            </span>
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-ink-muted transition-transform duration-200",
              mobileOpen && "rotate-180 text-foreground"
            )}
            aria-hidden="true"
          />
        </button>

        {mobileOpen && (
          <nav
            aria-label="文章章节目录"
            className="border-t border-border px-4 py-3"
          >
            <ul className="space-y-1 text-xs">
              {items.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li
                    key={item.id}
                    style={{ paddingLeft: `${(item.depth - 2) * 12}px` }}
                  >
                    <a
                      href={`#${item.id}`}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "block py-1.5 transition-colors",
                        isActive
                          ? "font-medium text-accent"
                          : "text-ink-secondary hover:text-foreground"
                      )}
                    >
                      {item.text}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>

      {/* 桌面端 Sticky 极简细线目录（通透毛玻璃画册卡） */}
      <aside className="sticky top-24 hidden lg:block">
        <div className="editorial-surface max-h-[calc(100vh-9rem)] overflow-y-auto rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between text-[11px] tracking-[0.2em] text-ink-muted uppercase">
            <span>CONTENTS</span>
            <span className="font-mono tabular-nums">
              {String(activeIndex + 1).padStart(2, "0")} /{" "}
              {String(items.length).padStart(2, "0")}
            </span>
          </div>

          <nav aria-label="文章章节目录">
            <ul className="space-y-0.5 border-l border-border text-[13px] leading-snug">
              {items.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      style={{
                        paddingLeft: `${14 + (item.depth - 2) * 12}px`,
                      }}
                      className={cn(
                        "-ml-px block border-l-2 py-1.5 pr-2 transition-colors",
                        isActive
                          ? "border-accent font-medium text-accent"
                          : "border-transparent text-ink-muted hover:border-border-strong hover:text-foreground"
                      )}
                    >
                      <span className="line-clamp-2">{item.text}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </aside>
    </>
  );
}
