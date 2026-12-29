import { siteConfig } from "@/config/site";
import { getPostsByChronology } from "./repository";
import { getAbsoluteUrl, getPostHref } from "./urls";

const { title, description, locale } = siteConfig;

export function escapeXml(value: string): string {
  const clean = Array.from(value).filter(char => {
    const n = char.codePointAt(0)!;
    return n === 9 || n === 10 || n === 13 || n >= 32 && n <= 0xd7ff || n >= 0xe000 && n <= 0xfffd || n >= 0x10000;
  }).join("");
  return clean.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

const home = getAbsoluteUrl("/");
const absolutePost = (slug: string) => getAbsoluteUrl(getPostHref(slug));
const xmlHeaders = '<?xml version="1.0" encoding="UTF-8"?>\n';
const guid = (id: string) => siteConfig.siteId + ":" + id;

export function rssFeed() {
  const posts = getPostsByChronology();
  const items = posts.map(p => `<item><title>${escapeXml(p.title)}</title>
<link>${escapeXml(absolutePost(p.slug))}</link><guid isPermaLink="false">${escapeXml(guid(p.id))}</guid>
<pubDate>${new Date(p.dateTimestamp).toUTCString()}</pubDate><category>${escapeXml(p.category.name)}</category>
<description>${escapeXml(p.excerpt)}</description></item>`).join("\n");
  return xmlHeaders + `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${escapeXml(title)}</title><link>${escapeXml(home)}</link><description>${escapeXml(description)}</description>
<language>${locale}</language><atom:link rel="self" type="application/rss+xml" href="${escapeXml(getAbsoluteUrl("/rss.xml"))}"/>
${items}</channel></rss>`;
}

export const feedCache = "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";
