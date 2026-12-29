import MiniSearch, { type Options } from "minisearch";
import type { SectionText } from "./corpus";
import type { PostSummary, SearchMatchField } from "./types";

export const fieldBoosts = { title: 8, tags: 5, heading: 4, category: 3, excerpt: 2, body: 1 } satisfies Record<SearchMatchField, number>;
type SearchDocument = { id: string } & Record<SearchMatchField, string>;

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const lexemes = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|osc[ \t]+\d+|\.?[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\+\+|#)?/giu;

function termsFor(text: string, expandIdentifiers: boolean): string[] {
  const tokens: string[] = [];
  for (const [lexeme] of text.matchAll(lexemes)) {
    if (cjk.test(lexeme)) {
      const chars = Array.from(lexeme);
      for (let i = 0; i < chars.length; i++) {
        tokens.push(chars[i]);
        if (i + 1 < chars.length) tokens.push(chars[i] + chars[i + 1]);
      }
    } else {
      const word = lexeme.toLowerCase().replace(/[ \t]+/g, " ");
      tokens.push(word);
      const parts = word.split(/[._ -]+/).filter(Boolean);
      if (expandIdentifiers && !parts.includes(word)) tokens.push(...parts);
    }
  }
  return tokens;
}

export function tokenize(text: string): string[] {
  return termsFor(text, true);
}

export const indexOptions: Options<SearchDocument> = {
  fields: Object.keys(fieldBoosts),
  tokenize,
  searchOptions: { boost: fieldBoosts, combineWith: "AND", tokenize: text => termsFor(text, false) },
};

export function buildSearchIndex(posts: PostSummary[], sections: Record<string, SectionText[]>) {
  const index = new MiniSearch<SearchDocument>(indexOptions);
  for (const post of posts) {
    const parts = sections[post.id];
    index.add({
      id: post.id, title: post.title, tags: post.tags.map(tag => tag.name + " " + tag.slug).join(" "),
      category: post.category.name + " " + post.category.slug, excerpt: post.excerpt,
      heading: parts.map(part => part.headingText || "").join("\n"),
      body: parts.map(part => part.body).join("\n"),
    });
  }
  return index.toJSON();
}
