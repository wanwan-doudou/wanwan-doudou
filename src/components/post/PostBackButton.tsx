"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface PostBackButtonProps {
  fallbackHref?: string;
  label?: string;
}

/**
 * 文章底部返回按钮：
 * - 优先回退到站内上一页（首页 / 归档 / 标签页），保持原有浏览上下文；
 * - 若通过外链或新标签页直接打开文章，则兜底返回首页。
 */
export function PostBackButton({
  fallbackHref = "/",
  label = "返回",
}: PostBackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    const isExternalReferrer = (() => {
      if (!document.referrer) return false;
      try {
        return new URL(document.referrer).origin !== window.location.origin;
      } catch {
        return true;
      }
    })();

    if (!isExternalReferrer && window.history.length > 1) {
      router.back();
      return;
    }

    router.push(fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label="返回上一页"
      className="group relative inline-flex cursor-pointer items-center gap-2 overflow-hidden rounded-full border border-white/22 bg-black/32 px-5 py-2 text-xs font-medium tracking-[0.1em] text-white/92 backdrop-blur-md [text-shadow:0_1px_8px_rgba(0,0,0,0.45)] transition-all duration-300 ease-out hover:-translate-x-0.5 hover:border-[#ff8fab]/75 hover:bg-[#d95375]/34 hover:text-white hover:shadow-[0_10px_26px_-10px_rgba(240,124,154,0.5)] active:translate-x-0"
    >
      <span aria-hidden="true" className="anime-sheen" />
      <ArrowLeft
        className="relative z-10 h-3.5 w-3.5 text-[#ff9fb8] transition-transform duration-300 group-hover:-translate-x-0.5 group-hover:text-white"
        aria-hidden="true"
      />
      <span className="relative z-10">{label}</span>
    </button>
  );
}
