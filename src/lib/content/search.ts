import MiniSearch, { type AsPlainObject, type SearchResult } from "minisearch";
import indexJson from "@/generated/content/search-index.json";
import sectionData from "@/generated/content/sections.json";
import { compareSlug, type SectionText } from "./corpus";
import { getSummaryById, resolveTagParam } from "./repository";
import { fieldBoosts, indexOptions } from "./search-index";
import type { PostSummary, SearchHit, SearchMatchField, SearchResponse } from "./types";

type Param = string | string[];
export interface SearchInput {
  query?: Param;
  category?: Param;
  tag?: Param;
  page?: Param | number;
  pageSize?: Param | number;
}
const sections: Record<string, SectionText[]> = sectionData;
let index: MiniSearch | undefined;
const first = <T,>(value: T | T[] | undefined) => Array.isArray(value) ? value[0] : value;
function integer(value: string | number | undefined, fallback: number) {
  if (value === undefined || !/^-?\d+$/.test(String(value))) return fallback;
  return Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, Number(value)));
}

function termPattern(term: string) {
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const left = /^[a-z0-9]/i.test(term) ? "(?<![a-z0-9])" : "";
  const right = /[a-z0-9]$/i.test(term) ? "(?![a-z0-9])" : "";
  return left + literal + right;
}

function matchPattern(terms: string[]) {
  const alternatives = [...new Set(terms)].filter(Boolean).sort((a, b) => b.length - a.length);
  return new RegExp(alternatives.map(termPattern).join("|"), "giu");
}

function makeSnippet(source: string, terms: string[], query: string) {
  const plain = source.replace(/\s+/g, " ").trim();
  const pattern = matchPattern([query, ...terms]);
  const firstMatch = plain.search(matchPattern([query]));
  const center = firstMatch >= 0 ? firstMatch : Math.max(0, plain.search(pattern));
  let start = Math.max(0, center - 42);
  let end = Math.min(plain.length, start + 164);
  if (start && /[\uDC00-\uDFFF]/.test(plain[start])) start--;
  if (end < plain.length && /[\uDC00-\uDFFF]/.test(plain[end])) end++;
  const snippet = (start ? "…" : "") + plain.slice(start, end) + (end < plain.length ? "…" : "");
  const highlights: Array<[number, number]> = [];
  for (const match of snippet.matchAll(pattern)) {
    const offset = match.index!;
    const last = highlights.at(-1);
    if (last && offset === last[1]) last[1] += match[0].length;
    else highlights.push([offset, offset + match[0].length]);
  }
  return { snippet, highlights };
}

function bestSection(postId: string, field: "body" | "heading", query: string, terms: string[]) {
  let best: SectionText | undefined;
  let highest = 0;
  const phrase = matchPattern([query]);
  const patterns = terms.map(term => ({ pattern: matchPattern([term]), weight: term.length }));
  for (const part of sections[postId]) {
    const value = field === "heading" ? part.headingText ?? "" : part.body;
    const coverage = patterns.reduce((sum, { pattern, weight }) => sum + (value.search(pattern) >= 0 ? weight : 0), 0);
    const score = coverage + (value.search(phrase) >= 0 ? 100 : 0);
    if (score > highest) {
      best = part;
      highest = score;
    }
  }
  return best;
}

function hitFor(result: SearchResult, post: PostSummary, query: string, tag?: string): SearchHit {
  const ranked = Object.keys(fieldBoosts) as SearchMatchField[];
  // 跨字段查询优先展示覆盖更多查询词的字段，同覆盖度再采用索引权重。
  let matchedField: SearchMatchField = tag ? "tags" : "category";
  let highest = 0;
  for (const field of ranked) {
    const coverage = result.terms.reduce((sum, term) => sum + (result.match[term]?.includes(field) ? term.length : 0), 0);
    if (coverage > highest) {
      matchedField = field;
      highest = coverage;
    }
  }
  let part: SectionText | undefined;
  let source: string;
  switch (matchedField) {
    case "body":
    case "heading":
      part = bestSection(post.id, matchedField, query, result.terms);
      source = matchedField === "heading" ? [part?.headingText, part?.body].filter(Boolean).join(" · ") : part?.body ?? post.excerpt;
      break;
    case "title": source = post.title; break;
    case "tags": source = post.tags.map(t => t.name === t.slug ? t.name : `${t.name} (${t.slug})`).join(" · "); break;
    case "category": source = post.category.name + " (" + post.category.slug + ")"; break;
    case "excerpt": source = post.excerpt; break;
  }
  return {
    postId: post.id, slug: post.slug, title: post.title, date: post.date, category: post.category,
    tags: post.tags, readingMinutes: post.reading.minutes, score: result.score, matchedField,
    headingId: part?.headingId, headingText: part?.headingText,
    ...(query ? makeSnippet(source, result.terms, query) : { snippet: post.excerpt, highlights: [] }),
  };
}

export function searchContent(input: SearchInput): SearchResponse {
  const start = performance.now();
  const query = (first(input.query) ?? "").trim().slice(0, 100).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
  const category = first(input.category)?.trim() || undefined;
  const tagInput = first(input.tag)?.trim() || undefined;
  const tag = tagInput && (resolveTagParam(tagInput)?.tag.slug ?? tagInput);
  const pageSize = Math.min(30, integer(first(input.pageSize), 10));
  const pageInput = integer(first(input.page), 1);
  const matches: { result: SearchResult; post: PostSummary }[] = [];
  if (query || category || tag) {
    index ??= MiniSearch.loadJS(indexJson as unknown as AsPlainObject, indexOptions);
    for (const result of index.search(query || MiniSearch.wildcard)) {
      const post = getSummaryById(result.id);
      if (post && (!category || post.category.slug === category) && (!tag || post.tags.some(t => t.slug === tag))) {
        matches.push({ result, post });
      }
    }
    matches.sort((a, b) => b.result.score - a.result.score || b.post.dateTimestamp - a.post.dateTimestamp || compareSlug(a.post.id, b.post.id));
  }
  const total = matches.length, totalPages = Math.ceil(total / pageSize);
  const page = Math.max(1, Math.min(pageInput, totalPages));
  const hits = matches.slice((page - 1) * pageSize, page * pageSize).map(({ result, post }) => hitFor(result, post, query, tag));
  return { query, category, tag, total, page, pageSize, totalPages, hits, tookMs: Math.round(performance.now() - start) };
}
