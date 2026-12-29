/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "t.alcy.cc",
      },
      {
        protocol: "https",
        hostname: "kwydy.oss-cn-guangzhou.aliyuncs.com",
      },
      {
        protocol: "https",
        hostname: "files.catbox.moe",
      },
      {
        protocol: "https",
        hostname: "nextjs.org",
      },
      {
        protocol: "https",
        hostname: "tailwindcss.com",
      },
      {
        protocol: "https",
        hostname: "v2.tauri.app",
      },
      {
        protocol: "https",
        hostname: "www.bilibili.com",
      },
      {
        protocol: "https",
        hostname: "anime-pictures.net",
      },
      {
        protocol: "https",
        hostname: "www.pixiv.net",
      },
    ],
    unoptimized: true,
  },
  experimental: {
    useTypeScriptCli: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
