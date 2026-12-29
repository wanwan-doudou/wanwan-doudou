"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface AnimeTooltipProps {
  content: ReactNode;
  hint?: string;
  side?: "top" | "bottom";
  disabled?: boolean;
  children: ReactNode;
}

interface TooltipCoords {
  top: number;
  left: number;
  arrowLeft: number;
  actualSide: "top" | "bottom";
}

const VIEWPORT_PADDING = 12;
const TRIGGER_GAP = 10;

function getTriggerRect(wrapper: HTMLElement): DOMRect {
  const firstChild = wrapper.firstElementChild;
  if (firstChild instanceof HTMLElement) {
    const childRect = firstChild.getBoundingClientRect();
    if (childRect.width > 0 && childRect.height > 0) {
      return childRect;
    }
  }
  return wrapper.getBoundingClientRect();
}

/**
 * 日系极简刊物风气泡提示组件：
 * - 素雅 1px 发丝边框 + 单枚极细樱绯圆点 + 干净文字，无彩虹条与冗余光晕
 * - Portal 渲染至 document.body（z-[80]），支持 12px 视口夹紧、防溢出上下翻转与精准菱形指向
 */
export function AnimeTooltip({
  content,
  hint,
  side = "bottom",
  disabled = false,
  children,
}: AnimeTooltipProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);

  const visible = open && !disabled && Boolean(content);

  const computePosition = useCallback(() => {
    const wrapper = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!wrapper || !bubble) return;

    const triggerRect = getTriggerRect(wrapper);
    if (triggerRect.width === 0 && triggerRect.height === 0) return;

    const tipRect = bubble.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const anchorX = triggerRect.left + triggerRect.width / 2;
    const maxLeft = Math.max(VIEWPORT_PADDING, vw - VIEWPORT_PADDING - tipRect.width);
    const left = Math.min(
      Math.max(anchorX - tipRect.width / 2, VIEWPORT_PADDING),
      maxLeft
    );

    let actualSide: "top" | "bottom" = side;
    if (
      side === "bottom" &&
      triggerRect.bottom + TRIGGER_GAP + tipRect.height > vh - VIEWPORT_PADDING &&
      triggerRect.top - TRIGGER_GAP - tipRect.height >= VIEWPORT_PADDING
    ) {
      actualSide = "top";
    } else if (
      side === "top" &&
      triggerRect.top - TRIGGER_GAP - tipRect.height < VIEWPORT_PADDING &&
      triggerRect.bottom + TRIGGER_GAP + tipRect.height <= vh - VIEWPORT_PADDING
    ) {
      actualSide = "bottom";
    }

    const top =
      actualSide === "bottom"
        ? triggerRect.bottom + TRIGGER_GAP
        : triggerRect.top - TRIGGER_GAP - tipRect.height;

    const minArrow = 12;
    const maxArrow = Math.max(minArrow, tipRect.width - 12);
    const arrowLeft = Math.min(Math.max(anchorX - left, minArrow), maxArrow);

    setCoords({ top, left, arrowLeft, actualSide });
  }, [side]);

  useLayoutEffect(() => {
    if (!visible) return;
    computePosition();

    const bubble = bubbleRef.current;
    if (!bubble || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => computePosition());
    ro.observe(bubble);
    return () => ro.disconnect();
  }, [visible, computePosition]);

  useEffect(() => {
    if (!visible) return;

    const dismiss = () => {
      setOpen(false);
      setCoords(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };

    window.addEventListener("scroll", dismiss, { capture: true, passive: true });
    window.addEventListener("resize", computePosition, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("scroll", dismiss, { capture: true });
      window.removeEventListener("resize", computePosition);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visible, computePosition]);

  const show = () => {
    if (disabled || !content) return;
    setOpen(true);
  };

  const hide = () => {
    setOpen(false);
    setCoords(null);
  };

  const portalNode =
    visible && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={bubbleRef}
            role="tooltip"
            style={
              coords
                ? {
                    top: `${coords.top}px`,
                    left: `${coords.left}px`,
                  }
                : {
                    top: "-9999px",
                    left: "-9999px",
                  }
            }
            className={cn(
              "pointer-events-none fixed z-[80] max-w-[min(280px,calc(100vw-24px))] transition-[opacity,transform] duration-150 ease-out",
              coords
                ? "translate-y-0 scale-100 opacity-100"
                : side === "top"
                  ? "translate-y-1 scale-[0.98] opacity-0"
                  : "-translate-y-1 scale-[0.98] opacity-0"
            )}
          >
            {/* 素雅发丝菱形尖角 */}
            {coords && (
              <span
                aria-hidden="true"
                style={{ left: `${coords.arrowLeft}px` }}
                className={cn(
                  "absolute h-2 w-2 -translate-x-1/2 rotate-45 bg-[#ffffff]/[0.97] dark:bg-[#161922]/[0.97]",
                  coords.actualSide === "bottom"
                    ? "-top-[4px] border-l border-t border-border-strong"
                    : "-bottom-[4px] border-b border-r border-border-strong"
                )}
              />
            )}

            {/* 极简日系刊物气泡本体 */}
            <div className="relative rounded-lg border border-border-strong bg-[#ffffff]/[0.97] px-3 py-1.5 text-[#1a1d24] shadow-[var(--shadow-soft)] backdrop-blur-md dark:bg-[#161922]/[0.97] dark:text-[#efeff2]">
              <div className="flex items-center gap-2 text-xs">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                />
                <span className="min-w-0 truncate font-medium tracking-[0.02em]">
                  {content}
                </span>
                {hint && (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-px shrink-0 bg-border-strong"
                    />
                    <span className="shrink-0 whitespace-nowrap text-[11px] font-normal text-ink-muted">
                      {hint}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <span
        ref={triggerRef}
        className="inline-flex max-w-full items-center"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onPointerDown={hide}
      >
        {children}
      </span>
      {portalNode}
    </>
  );
}
