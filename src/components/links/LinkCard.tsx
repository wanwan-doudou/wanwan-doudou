/* oxlint-disable nextjs/no-img-element */
"use client";

import { useRef, useState, type PointerEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { StarlightSparkles } from "@/components/anime/StarlightCard";

export interface LinkItem {
  name: string;
  desc: string;
  link: string;
  icon: string;
  tag?: string;
}

export function LinkCard({ item }: { item: LinkItem }) {
  const cardRef = useRef<HTMLAnchorElement>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(item.icon && !imgFailed);

  const handlePointerMove = (event: PointerEvent<HTMLAnchorElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--star-x", `${event.clientX - rect.left}px`);
    el.style.setProperty("--star-y", `${event.clientY - rect.top}px`);
  };

  return (
    <a
      ref={cardRef}
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      onPointerMove={handlePointerMove}
      className="anime-star-glass starlight-card starlight-card-media group relative flex h-full items-start gap-4 overflow-hidden rounded-2xl p-5 text-white sm:p-6"
    >
      <span aria-hidden="true" className="starlight-spotlight" />
      <span aria-hidden="true" className="starlight-border-glow" />
      <span aria-hidden="true" className="anime-sparkle-line" />
      <span aria-hidden="true" className="anime-sheen" />
      <StarlightSparkles variant="media" className="opacity-45" />

      <div
        className={
          showImage
            ? "relative z-10 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/25 bg-white/90 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.45)] transition-all duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 group-hover:border-[#ff9fb8]/70 group-hover:shadow-[0_10px_24px_-8px_rgba(244,114,153,0.55)]"
            : "relative z-10 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#ff9fb8]/35 bg-gradient-to-br from-[#d95375]/35 via-[#a78bfa]/30 to-[#38bdf8]/22 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 group-hover:border-[#ff9fb8]/80 group-hover:shadow-[0_10px_24px_-8px_rgba(244,114,153,0.55)]"
        }
      >
        {showImage ? (
          <img
            src={item.icon}
            alt=""
            className="h-5 w-5 object-contain transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className="font-serif text-base font-semibold text-[#ffd6e1] transition-transform duration-300 group-hover:scale-110 group-hover:text-white">
            {item.name.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>

      <div className="relative z-10 min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate text-[15px] font-semibold tracking-[0.02em] text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.45)] transition-colors duration-200 group-hover:text-[#ffd6e1]">
            {item.name}
          </h3>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-white/55 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#ff9fb8]" />
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-[1.75] text-white/78 [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]">
          {item.desc}
        </p>
      </div>
    </a>
  );
}
