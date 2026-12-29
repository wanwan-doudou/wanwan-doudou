import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { gunzipSync, inflateSync } from "node:zlib";

const special = new BlockList();
for (const [ip, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.31.196.0", 24], ["192.52.193.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["192.175.48.0", 24], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) special.addSubnet(ip, prefix, "ipv4");
for (const [ip, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["2620:4f:8000::", 48], ["3fff::", 20],
] as const) special.addSubnet(ip, prefix, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

const APP_UA = "AijiangBlog/2.0 (+https://www.wanwan-doudou.cn)";
const MAX_JSON_BYTES = 262_144;
const MAX_IMAGE_PROBE_BYTES = 131_072;

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !special.check(address, "ipv4");
  return family === 6 && !address.includes("%") && globalV6.check(address, "ipv6") && !special.check(address, "ipv6");
}

export type Resolve = (hostname: string) => Promise<LookupAddress[]>;
const resolveAll: Resolve = hostname => lookup(hostname, { all: true, verbatim: true });

const DNS_CACHE_TTL_MS = 30_000;
const DNS_CACHE_MAX_ENTRIES = 128;
const verifiedDnsCache = new Map<string, { address: LookupAddress; expires: number }>();

export async function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  let stop!: () => void;
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
  });
  try { return await Promise.race([work, aborted]); }
  finally { signal.removeEventListener("abort", stop); }
}

export async function validateImageUrl(url: URL, signal: AbortSignal, resolve: Resolve = resolveAll) {
  signal.throwIfAborted();
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw new Error("图源需要使用标准 HTTPS 地址");
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(hostname);
  if (family) {
    if (!isPublicAddress(hostname)) throw new Error("图源地址不在公网范围内");
    return { address: hostname, family };
  }

  const useSystemCache = resolve === resolveAll;
  const now = Date.now();
  if (useSystemCache) {
    const cached = verifiedDnsCache.get(hostname);
    if (cached && cached.expires > now) {
      signal.throwIfAborted();
      return cached.address;
    }
    if (cached) verifiedDnsCache.delete(hostname);
  }

  const addresses = await abortable(resolve(hostname), signal);
  if (!addresses.length || addresses.some(entry => entry.family !== isIP(entry.address) || !isPublicAddress(entry.address))) {
    throw new Error("图源地址不在公网范围内");
  }
  const verified = addresses[0];
  if (useSystemCache) {
    if (verifiedDnsCache.size >= DNS_CACHE_MAX_ENTRIES) {
      const oldest = verifiedDnsCache.keys().next().value;
      if (oldest !== undefined) verifiedDnsCache.delete(oldest);
    }
    verifiedDnsCache.set(hostname, { address: verified, expires: now + DNS_CACHE_TTL_MS });
  }
  return verified;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * 解析 PNG / JPEG / WebP 二进制头部字节，直接提取真实像素宽高（无需下载整张大图）。
 */
export function parseImageDimensions(input: Uint8Array): ImageDimensions | null {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  // PNG: 8 字节签名 + 4 字节 IHDR 长度 + 4 字节 "IHDR" + 4 字节宽 + 4 字节高
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a &&
    buf.toString("ascii", 12, 16) === "IHDR"
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  // WebP: RIFF....WEBP (VP8 / VP8L / VP8X)
  if (
    buf.length >= 30 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8 " && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8L" && buf.length >= 25 && buf[20] === 0x2f) {
      const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8X" && buf.length >= 30) {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }
  }

  // JPEG: 遍历标记段直到 SOF0~SOF3 / SOF5~SOF7 / SOF9~SOF11 / SOF13~SOF15
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 3 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      while (i < buf.length && buf[i] === 0xff) i++;
      if (i >= buf.length) break;
      const marker = buf[i++];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (marker === 0xd9 || marker === 0xda) break;
      if (i + 2 > buf.length) break;
      const length = buf.readUInt16BE(i);
      if (length < 2) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (i + 7 > buf.length) return null;
        const height = buf.readUInt16BE(i + 3);
        const width = buf.readUInt16BE(i + 5);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      i += length;
    }
  }
  return null;
}

interface ImageHeaders { status: number; location?: string; contentType?: string }
type Transport = (url: URL, pinned: LookupAddress, signal: AbortSignal) => Promise<ImageHeaders>;
const imageHeaders: Transport = (url, pinned, signal) => new Promise((resolve, reject) => {
  // TLS 使用原域名校验证书，套接字只连接这一跳已校验过的 IP，杜绝二次 DNS 解析。
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const req = request({
    hostname: pinned.address, family: pinned.family, servername: isIP(hostname) ? undefined : hostname,
    path: url.pathname + url.search, method: "GET", agent: false, signal,
    headers: { Host: url.host, Accept: "image/*", "Accept-Encoding": "identity", "User-Agent": APP_UA },
  }, res => {
    const headers = { status: res.statusCode ?? 0, location: res.headers.location, contentType: res.headers["content-type"] };
    res.destroy();
    resolve(headers);
  });
  req.on("error", reject);
  req.end();
});

export async function resolveImageUrl(
  source: string, allowedHosts: readonly string[], signal: AbortSignal,
  resolve: Resolve = resolveAll, transport: Transport = imageHeaders,
): Promise<string> {
  let url = new URL(source);
  if (!allowedHosts.includes(url.hostname)) throw new Error("未配置的起始图源");
  for (let hop = 0; hop <= 3; hop++) {
    const pinned = await validateImageUrl(url, signal, resolve);
    signal.throwIfAborted();
    const response = await transport(url, pinned, signal);
    if ([301, 302, 303, 307, 308].includes(response.status) && response.location) {
      url = new URL(response.location, url);
      continue;
    }
    if (response.status < 200 || response.status >= 300 || !/^image\/[a-z0-9.+-]+(?:\s*;|$)/i.test(response.contentType?.trim() ?? "")) {
      throw new Error("上游未返回有效图片");
    }
    return url.href;
  }
  throw new Error("图源重定向次数超限");
}

export interface JsonResponseChunk {
  status: number;
  location?: string;
  contentType?: string;
  body?: string;
}
export type JsonTransport = (url: URL, pinned: LookupAddress, signal: AbortSignal) => Promise<JsonResponseChunk>;

const pinnedJsonTransport: JsonTransport = (url, pinned, signal) => new Promise((resolve, reject) => {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const req = request({
    hostname: pinned.address, family: pinned.family, servername: isIP(hostname) ? undefined : hostname,
    path: url.pathname + url.search, method: "GET", agent: false, signal,
    headers: {
      Host: url.host,
      Accept: "application/json, text/plain, */*",
      "Accept-Encoding": "identity",
      "User-Agent": APP_UA,
    },
  }, res => {
    const status = res.statusCode ?? 0;
    const location = res.headers.location;
    const contentType = res.headers["content-type"];
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      res.destroy();
      resolve({ status, location, contentType });
      return;
    }
    if (status < 200 || status >= 300) {
      res.destroy();
      resolve({ status, contentType });
      return;
    }
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    res.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_JSON_BYTES) {
        if (!settled) {
          settled = true;
          res.destroy();
          reject(new Error("上游 JSON 响应过大"));
        }
        return;
      }
      chunks.push(chunk);
    });
    res.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        let raw: Buffer = Buffer.concat(chunks);
        const encoding = res.headers["content-encoding"]?.toLowerCase();
        if (encoding === "gzip") raw = gunzipSync(raw);
        else if (encoding === "deflate") raw = inflateSync(raw);
        resolve({ status, contentType, body: raw.toString("utf8") });
      } catch (err) {
        reject(err);
      }
    });
    res.on("error", err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
  req.on("error", reject);
  req.end();
});

export async function fetchVerifiedJson(
  source: string,
  allowedHosts: readonly string[],
  signal: AbortSignal,
  resolve: Resolve = resolveAll,
  transport: JsonTransport = pinnedJsonTransport,
): Promise<unknown> {
  let url = new URL(source);
  if (!allowedHosts.includes(url.hostname)) throw new Error("未配置的起始图源");
  for (let hop = 0; hop <= 3; hop++) {
    const pinned = await validateImageUrl(url, signal, resolve);
    signal.throwIfAborted();
    const response = await transport(url, pinned, signal);
    if ([301, 302, 303, 307, 308].includes(response.status) && response.location) {
      url = new URL(response.location, url);
      continue;
    }
    if (response.status < 200 || response.status >= 300 || !response.body) {
      throw new Error("上游未返回有效 JSON 元数据");
    }
    try {
      return JSON.parse(response.body);
    } catch {
      throw new Error("上游 JSON 格式无效");
    }
  }
  throw new Error("图源重定向次数超限");
}

export interface ImageProbeChunk {
  status: number;
  location?: string;
  contentType?: string;
  dimensions?: ImageDimensions | null;
}
export type ImageProbeTransport = (url: URL, pinned: LookupAddress, signal: AbortSignal) => Promise<ImageProbeChunk>;

const pinnedImageProbeTransport: ImageProbeTransport = (url, pinned, signal) => new Promise((resolve, reject) => {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const req = request({
    hostname: pinned.address, family: pinned.family, servername: isIP(hostname) ? undefined : hostname,
    path: url.pathname + url.search, method: "GET", agent: false, signal,
    headers: {
      Host: url.host,
      Accept: "image/webp,image/png,image/jpeg,image/*;q=0.8",
      "Accept-Encoding": "identity",
      "User-Agent": APP_UA,
    },
  }, res => {
    const status = res.statusCode ?? 0;
    const location = res.headers.location;
    const contentType = res.headers["content-type"];
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      res.destroy();
      resolve({ status, location, contentType });
      return;
    }
    if (status < 200 || status >= 300 || !/^image\/[a-z0-9.+-]+(?:\s*;|$)/i.test(contentType?.trim() ?? "")) {
      res.destroy();
      resolve({ status, contentType });
      return;
    }
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const finish = (dimensions: ImageDimensions | null) => {
      if (settled) return;
      settled = true;
      res.destroy();
      resolve({ status, contentType, dimensions });
    };
    res.on("data", (chunk: Buffer) => {
      if (settled) return;
      chunks.push(chunk);
      total += chunk.length;
      const dimensions = parseImageDimensions(Buffer.concat(chunks));
      if (dimensions) {
        finish(dimensions);
        return;
      }
      if (total >= MAX_IMAGE_PROBE_BYTES) {
        finish(null);
      }
    });
    res.on("end", () => {
      if (!settled) {
        finish(parseImageDimensions(Buffer.concat(chunks)));
      }
    });
    res.on("error", err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
  req.on("error", reject);
  req.end();
});

export interface ProbedImageResult {
  url: string;
  width: number;
  height: number;
}

/**
 * 逐跳 SSRF 校验并流式嗅探图片真实像素宽高（最多读取前 128KB，读到尺寸立刻断开套接字）。
 */
export async function probeImageMeta(
  source: string,
  allowedHosts: readonly string[] | null,
  signal: AbortSignal,
  resolve: Resolve = resolveAll,
  transport: ImageProbeTransport = pinnedImageProbeTransport,
): Promise<ProbedImageResult> {
  let url = new URL(source);
  if (allowedHosts !== null && !allowedHosts.includes(url.hostname)) {
    throw new Error("未配置的起始图源");
  }
  for (let hop = 0; hop <= 3; hop++) {
    const pinned = await validateImageUrl(url, signal, resolve);
    signal.throwIfAborted();
    const response = await transport(url, pinned, signal);
    if ([301, 302, 303, 307, 308].includes(response.status) && response.location) {
      url = new URL(response.location, url);
      continue;
    }
    if (
      response.status < 200 ||
      response.status >= 300 ||
      !/^image\/[a-z0-9.+-]+(?:\s*;|$)/i.test(response.contentType?.trim() ?? "")
    ) {
      throw new Error("上游未返回有效图片");
    }
    if (!response.dimensions) {
      throw new Error("无法解析图片真实像素分辨率");
    }
    return {
      url: url.href,
      width: response.dimensions.width,
      height: response.dimensions.height,
    };
  }
  throw new Error("图源重定向次数超限");
}
