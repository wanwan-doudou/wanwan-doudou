import type { Element, ElementContent, Properties, Root as HastRoot } from "hast";
import type { Root as MdRoot } from "mdast";
import { toString as hastText } from "hast-util-to-string";
import { toString as mdText } from "mdast-util-to-string";
import { getSingletonHighlighter, bundledLanguages, type BundledLanguage } from "shiki";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeAutolink from "rehype-autolink-headings";
import rehypeSanitize, { type Options as SanitizeSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import type { ReadingStats, TocItem } from "./types";
import type { SectionText } from "./corpus";

const schema: SanitizeSchema = {
  tagNames: ["p", "br", "hr", "strong", "em", "del", "blockquote", "ul", "ol", "li", "input",
    "h1", "h2", "h3", "h4", "h5", "h6", "a", "img", "code", "pre", "table", "thead", "tbody",
    "th", "td", "tr", "sup", "section"],
  attributes: {
    a: ["href", "title", "id", "ariaLabel", "dataFootnoteRef", "dataFootnoteBackref"],
    img: ["src", "alt", "title"],
    code: [["className", /^language-/]],
    ol: ["start", ["className", "contains-task-list"]],
    ul: [["className", "contains-task-list"]],
    li: ["id", ["className", "task-list-item"]],
    input: ["checked", ["disabled", true], ["type", "checkbox"]],
    td: ["align"], th: ["align"], section: ["dataFootnotes"],
    h2: ["id", ["className", "sr-only"]],
  },
  // Markdown 原始 HTML 只作为文本。脚注已有 remark 前缀，文章标题在净化后由 slug 插件生成。
  clobber: [],
  protocols: { href: ["http", "https", "mailto"], src: ["http", "https"] },
};

function element(tagName: string, properties: Properties, children: ElementContent[]): Element {
  return { type: "element", tagName, properties, children };
}

function text(value: string): ElementContent {
  return { type: "text", value };
}

function fixImageLinks(title: string) {
  return (tree: MdRoot) => {
    let figure = 0;
    visit(tree, "paragraph", node => {
      const [link] = node.children;
      if (node.children.length !== 1 || link.type !== "link" || link.children.length ||
          !/\.(?:png|jpe?g|webp|gif|svg)(?:[?#].*)?$/i.test(link.url)) return;
      node.children = [{
        type: "image", url: link.url, title: link.title,
        alt: link.title || `${title} · 配图 ${++figure}`,
      }];
    });
    return tree;
  };
}

function analyzeMarkdown(tree: MdRoot) {
  let cjkChars = 0, latinWords = 0, codeLines = 0, codeBlockCount = 0;
  const paragraphs: string[] = [];
  const languages = new Set<BundledLanguage>();
  visit(tree, node => {
    if (node.type === "code") {
      codeBlockCount++;
      if (node.value) codeLines += node.value.split("\n").length;
      const lang = resolveLanguage(node.lang);
      if (lang !== "text") languages.add(lang);
    } else if (node.type === "text" || node.type === "inlineCode") {
      cjkChars += node.value.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
      latinWords += node.value.match(/[\p{Script=Latin}\d]+(?:['’_.-][\p{Script=Latin}\d]+)*/gu)?.length ?? 0;
    } else if (node.type === "paragraph") {
      const plain = mdText(node, { includeHtml: false, includeImageAlt: false }).replace(/\s+/g, " ").trim();
      if (plain) paragraphs.push(plain);
    }
  });
  const totalWords = cjkChars + latinWords;
  const minutes = Math.max(1, Math.ceil(cjkChars / 350 + latinWords / 220 + codeLines / 50));
  const reading: ReadingStats = { cjkChars, latinWords, codeLines, totalWords, minutes, label: `约 ${minutes} 分钟` };
  return { reading, codeBlockCount, paragraphs, languages };
}

export function excerptFrom(...candidates: Array<string | undefined>): string {
  for (const candidate of candidates) {
    const plain = candidate?.replace(/\s+/g, " ").trim();
    if (!plain || !/[^\s.…]/u.test(plain)) continue;
    const chars = Array.from(plain);
    return chars.length > 160 ? chars.slice(0, 159).join("") + "…" : plain;
  }
  return "文章正文";
}

function resolveLanguage(value?: string | null): BundledLanguage | "text" {
  const name = value?.toLowerCase();
  if (name === "docker") return "dockerfile";
  return name && Object.hasOwn(bundledLanguages, name) ? name as BundledLanguage : "text";
}

function collectSections(toc: TocItem[], sections: SectionText[]) {
  return (tree: HastRoot) => {
    let current: SectionText = { body: "" };
    sections.push(current);
    function collect(node: HastRoot | ElementContent) {
      if (node.type === "text") {
        current.body += node.value;
      } else if (node.type === "element" || node.type === "root") {
        if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) {
          const id = String(node.properties.id);
          const headingText = hastText(node).trim();
          const depth = Number(node.tagName[1]);
          if (depth === 2 || depth === 3 || depth === 4) toc.push({ id, text: headingText, depth });
          current = { headingId: id, headingText, body: "" };
          sections.push(current);
          return;
        }
        for (const child of node.children) {
          if (child.type !== "doctype") collect(child);
        }
        if (node.type === "element" && /^(p|br|pre|li|th|td|tr|h[1-6])$/.test(node.tagName)) current.body += "\n";
      }
    }
    collect(tree);
    for (const section of sections) section.body = section.body.replace(/\s+/g, " ").trim();
  };
}

type Highlighter = Awaited<ReturnType<typeof getSingletonHighlighter>>;
function enhance(highlighter: Highlighter, images: string[], tables: { count: number }) {
  return (tree: HastRoot) => {
    visit(tree, "element", (node, index, parent) => {
      const props = node.properties;
      const urlKey = node.tagName === "img" ? "src" : "href";
      if (typeof props[urlKey] === "string" && /^(?:\/\/|\\)|%5c/i.test(props[urlKey])) delete props[urlKey];
      if (node.tagName === "img" && typeof props.src === "string") {
        if (!/^https?:\/\//i.test(props.src) && !props.src.startsWith("/")) props.src = "/" + props.src;
        images.push(props.src);
        Object.assign(props, { loading: "lazy", decoding: "async", dataZoomable: "true" });
      } else if (node.tagName === "a" && typeof props.href === "string" && /^https?:\/\//i.test(props.href)) {
        Object.assign(props, { target: "_blank", rel: ["noopener", "noreferrer"] });
      } else if (parent && index !== undefined && node.tagName === "table") {
        tables.count++;
        parent.children[index] = element("div", { className: ["table-scroll-wrapper"] }, [node]);
        // visit 继续走原表格的子节点，单元格内的图片与链接仍需增强。
      } else if (parent && index !== undefined && node.tagName === "pre") {
        const code = node.children[0];
        if (code?.type !== "element" || code.tagName !== "code") return;
        const classes = code.properties.className;
        const lang = resolveLanguage(Array.isArray(classes) ? String(classes[0]).replace(/^language-/, "") : "");
        const highlighted = highlighter.codeToHast(hastText(code).replace(/\n$/, ""), {
          lang, themes: { light: "vitesse-light", dark: "vitesse-dark" }, defaultColor: false,
        }).children.find(child => child.type === "element");
        if (!highlighted) throw new Error("Shiki 未生成代码块");
        const header = element("div", { className: ["code-block-header"] }, [
          element("span", { className: ["code-lang-label"], dataCodeLang: "" }, [text(lang)]),
          element("button", { type: "button", className: ["code-copy-btn"], ariaLabel: "复制代码" }, [text("复制代码")]),
        ]);
        parent.children[index] = element("div", {
          className: ["code-block-wrapper"], dataCodeBlock: "", dataLang: lang,
        }, [header, highlighted]);
        return SKIP;
      }
    });
    return tree;
  };
}

export async function renderMarkdown(markdown: string, title: string) {
  const parser = unified().use(remarkParse).use(remarkGfm).use(fixImageLinks, title);
  const md = parser.runSync(parser.parse(markdown));
  const { languages, reading, codeBlockCount, paragraphs } = analyzeMarkdown(md);
  const highlighter = await getSingletonHighlighter({
    langs: [...languages], themes: ["vitesse-light", "vitesse-dark"],
  });
  const toc: TocItem[] = [], sections: SectionText[] = [], images: string[] = [];
  const tables = { count: 0 };
  const renderer = unified()
    .use(remarkRehype, { handlers: {
      html: (_state, node) => node.value.startsWith("<!--") ? undefined : { type: "text", value: node.value },
    } })
    .use(rehypeSanitize, schema)
    .use(rehypeSlug, { prefix: "heading-" })
    .use(collectSections, toc, sections)
    .use(rehypeAutolink, { behavior: "append", properties: { className: ["heading-anchor"], ariaLabel: "本节链接" },
      content: { type: "text", value: "#" } })
    .use(enhance, highlighter, images, tables)
    .use(rehypeStringify);
  const html = renderer.stringify(await renderer.run(md));
  return { html, toc, sections, images, hasTables: tables.count > 0, codeBlockCount, reading, plainExcerpt: paragraphs.join(" ") };
}
