import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { siteConfig } from "@/config/site";

export class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  // Next 的内部 URL 可能是 localhost。Host 才是浏览器此次请求的目标 authority。
  const host = request.headers.get("host") ?? url.host;
  if (!/^(?:\[[\da-f:.]+\]|[a-z\d.-]+)(?::\d{1,5})?$/i.test(host)) throw new RequestError(403, "无效请求主机");
  const site = new URL(siteConfig.url);
  const protocol = process.env.VERCEL === "1" && request.headers.get("x-forwarded-proto") === "https"
    ? "https:" : url.protocol;
  try {
    // 固定站点可在反向代理终止 TLS，不采用客户端提供的转发主机头。
    if (new URL(site.protocol + "//" + host).host === site.host) return site.origin;
    return new URL(protocol + "//" + host).origin;
  } catch {
    throw new RequestError(403, "无效请求主机");
  }
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const expected = requestOrigin(request);
  if (origin !== null) {
    if (origin === expected) return;
  } else if (referer && URL.canParse(referer) && new URL(referer).origin === expected) return;
  throw new RequestError(403, "仅接受同源请求");
}

const MAX_BYTES = 2048;
export async function readJson(request: Request, optional = false): Promise<unknown> {
  const size = request.headers.get("content-length");
  if (size !== null && (!/^\d+$/.test(size) || Number(size) > MAX_BYTES)) throw new RequestError(413, "请求体过大");
  if (optional && !request.body) return undefined;
  const isJson = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
  if (!optional && !isJson) {
    throw new RequestError(415, "需要 application/json");
  }
  if (!request.body) throw new RequestError(400, "缺少 JSON 请求体");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) {
        void reader.cancel().catch(() => undefined);
        throw new RequestError(413, "请求体过大");
      }
      chunks.push(value);
    }
    if (optional && !length) return undefined;
    if (!isJson) throw new RequestError(415, "需要 application/json");
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, "无效 JSON 请求体");
  } finally { reader.releaseLock(); }
}

const cookieName = "blog_visitor";
export function visitorId(request: Request): string | undefined {
  const value = request.headers.get("cookie")?.split(";").map(part => part.trim())
    .find(part => part.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  return value && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value) ? value : undefined;
}
export function writeIdentity(request: Request) {
  const existing = visitorId(request), visitor = existing ?? randomUUID();
  const secure = requestOrigin(request).startsWith("https://") ? "; Secure" : "";
  const cookie = existing ? undefined : `${cookieName}=${visitor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
  // 只在已知代理环境中使用代理提供的地址。存储层仅接触摘要。
  const forwarded = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() : undefined;
  const key = forwarded && isIP(forwarded) ? "ip:" + forwarded : "visitor:" + (existing ?? "new");
  return { visitor, cookie, rateKey: createHash("sha256").update(key).digest("hex") };
}
