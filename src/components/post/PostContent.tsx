/* oxlint-disable nextjs/no-img-element */
"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, X } from "lucide-react";

interface ZoomedImage {
  src: string;
  alt: string;
}

export function PostContent({ content }: { content: string }) {
  const contentRef = useRef<HTMLElement>(null);
  const [zoomed, setZoomed] = useState<ZoomedImage | null>(null);

  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    // 1. 优雅处理外链图片加载失败：隐藏碎图并挂载可读提示条
    const imgs = Array.from(container.querySelectorAll("img"));
    const cleanups: Array<() => void> = [];

    const markBroken = (img: HTMLImageElement) => {
      if (img.dataset.broken === "true") return;
      img.dataset.broken = "true";

      const fallback = document.createElement("div");
      fallback.className = "broken-image-fallback";

      const label = document.createElement("span");
      label.textContent = img.alt
        ? `配图暂无法加载：${img.alt}`
        : "历史外链图片暂不可访问";

      const link = document.createElement("a");
      link.href = img.src;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "查看原链接";

      fallback.append(label, link);
      img.insertAdjacentElement("afterend", fallback);
    };

    for (const img of imgs) {
      if (img.complete && img.naturalWidth === 0) {
        markBroken(img);
      } else {
        const onError = () => markBroken(img);
        img.addEventListener("error", onError);
        cleanups.push(() => img.removeEventListener("error", onError));
      }
    }

    // 2. 代码复制按钮与图片点击放大委托
    const handleClick = async (event: MouseEvent) => {
      const target = event.target as HTMLElement;

      const copyBtn = target.closest<HTMLButtonElement>(".code-copy-btn");
      if (copyBtn) {
        const wrapper = copyBtn.closest("[data-code-block], .code-block-wrapper");
        const codeEl = wrapper?.querySelector("pre code");
        if (!codeEl) return;

        const text = codeEl.textContent ?? "";
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            const textarea = document.createElement("textarea");
            textarea.value = text;
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand("copy");
            document.body.removeChild(textarea);
          }

          const originalText =
            copyBtn.dataset.originalLabel || copyBtn.textContent || "复制";
          copyBtn.dataset.originalLabel = originalText;
          copyBtn.dataset.copied = "true";
          copyBtn.textContent = "已复制";

          window.setTimeout(() => {
            copyBtn.dataset.copied = "false";
            copyBtn.textContent = originalText;
          }, 1800);
        } catch {
          copyBtn.textContent = "复制失败";
          window.setTimeout(() => {
            copyBtn.textContent = "复制";
          }, 1800);
        }
        return;
      }

      if (target instanceof HTMLImageElement && target.dataset.broken !== "true") {
        setZoomed({
          src: target.currentSrc || target.src,
          alt: target.alt || "文章配图",
        });
      }
    };

    container.addEventListener("click", handleClick);
    return () => {
      container.removeEventListener("click", handleClick);
      for (const cleanup of cleanups) cleanup();
    };
  }, []);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomed(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomed]);

  return (
    <>
      <article
        ref={contentRef}
        className="prose-studio"
        dangerouslySetInnerHTML={{ __html: content }}
      />

      {zoomed &&
        typeof document !== "undefined" &&
        createPortal(
          <dialog
            open
            aria-modal="true"
            aria-label="图片大图预览"
            className="fixed inset-0 z-[60] m-0 flex h-full max-h-none w-full max-w-none items-center justify-center border-0 bg-[#0b0d12]/90 p-4 backdrop-blur-md sm:p-8"
          >
            <button
              type="button"
              aria-label="关闭大图预览"
              className="fixed inset-0 cursor-zoom-out"
              onClick={() => setZoomed(null)}
            />
            <div className="relative z-10 flex max-h-[90vh] max-w-6xl flex-col items-center gap-3">
              <img
                src={zoomed.src}
                alt={zoomed.alt}
                className="max-h-[80vh] w-auto max-w-full rounded-xl border border-white/15 object-contain shadow-2xl"
              />
              <div className="flex items-center gap-3 rounded-full border border-white/15 bg-black/75 px-4 py-1.5 text-xs text-white/90 backdrop-blur-md">
                <span className="max-w-xs truncate font-medium sm:max-w-md">
                  {zoomed.alt}
                </span>
                <a
                  href={zoomed.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-white/80 transition-colors hover:text-accent"
                >
                  原图
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setZoomed(null)}
                  aria-label="关闭预览"
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 transition-colors hover:border-accent hover:bg-accent hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  ESC
                </button>
              </div>
            </div>
          </dialog>,
          document.body
        )}
    </>
  );
}
