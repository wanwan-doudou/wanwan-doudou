import type { ReactNode } from "react";

interface HighlightedTextProps {
  text: string;
  ranges?: Array<[number, number]>;
  className?: string;
}

/**
 * 基于后端返回的 UTF-16 偏移区间安全渲染樱绯浅底命中高亮，绝不使用 dangerouslySetInnerHTML
 */
export function HighlightedText({
  text,
  ranges = [],
  className,
}: HighlightedTextProps) {
  if (!ranges.length) {
    return <span className={className}>{text}</span>;
  }

  const normalized = ranges
    .filter(
      ([start, end]) =>
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 0 &&
        end > start &&
        start < text.length
    )
    .map(([start, end]): [number, number] => [start, Math.min(end, text.length)])
    .sort((a, b) => a[0] - b[0]);

  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const [start, end] of normalized) {
    if (start < cursor) continue;
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    nodes.push(
      <mark
        key={`${start}-${end}`}
        className="rounded-xs bg-accent-soft px-0.5 font-medium text-accent"
      >
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return <span className={className}>{nodes}</span>;
}
