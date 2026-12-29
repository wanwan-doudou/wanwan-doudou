import { LinkCard, type LinkItem } from "@/components/links/LinkCard";

interface LinkCategoryProps {
  id?: string;
  index?: number;
  title: string;
  /** 保留可选签名兼容调用方，前台采用极简通透暗调胶囊分组头 */
  description?: string;
  items: readonly LinkItem[];
}

export function LinkCategory({ id, index, title, items }: LinkCategoryProps) {
  const chapterCode =
    typeof index === "number" ? String(index).padStart(2, "0") : null;

  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <div className="flex items-center gap-3 px-0.5">
        <h2 className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/34 px-4 py-1.5 text-xs font-semibold tracking-[0.14em] text-white/95 shadow-[0_8px_22px_-10px_rgba(0,0,0,0.55)] backdrop-blur-md [text-shadow:0_1px_8px_rgba(0,0,0,0.5)]">
          <span aria-hidden="true" className="text-[11px] text-[#ff9fb8]">
            ✦
          </span>
          {chapterCode && (
            <>
              <span className="font-mono text-[11px] text-[#ff9fb8]">
                {chapterCode}
              </span>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
            </>
          )}
          <span>{title}</span>
        </h2>
        <span
          aria-hidden="true"
          className="h-px flex-1 bg-gradient-to-r from-[#ff8fab]/55 via-white/25 to-transparent"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <LinkCard key={item.name} item={item} />
        ))}
      </div>
    </section>
  );
}
