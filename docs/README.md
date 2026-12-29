# 这个爱酱不太聪明 · 博客开发与部署文档

基于 **Next.js 16 + React 19 + TypeScript 7 + Tailwind CSS 4** 打造的二次元个人博客与高清壁纸画境小站，线上地址：[https://www.wanwan-doudou.cn](https://www.wanwan-doudou.cn)。

## 核心架构与特性

- **全站淡色日系画册与无割裂二次元画境**：固定清透亮色主题（同步 Shiki 亮色代码高亮）；全站常驻双缓冲淡入淡出 2K+ 二次元壁纸（默认每 10 秒柔和轮播，偏好面板支持开启/关闭画境与自动轮播、调节通透度「通透 / 平衡 / 专注」），隐藏根文档占位滚动条，全屏画境贴合屏幕最右边缘。
- **二次元陪伴与星芒卡片视觉体系**：默认开启轻量「落樱飘瓣」Canvas 微粒与桌面端右下角「石蒜看板娘」互动挂件（`sakana-widget@4`，走 Fastly jsDelivr 镜像，可随时关闭）；收藏与关于页采用烟熏半透明星辉玻璃与光标跟随星芒棱光卡片（`StarlightCard`）。
- **2K+ 纯二次元极速壁纸画廊（`/wallpaper`）**：服务端聚合 **Safebooru.org + Wallhaven + Nekosia** 零 ORB 批量横屏源，强制校验 **2K+（≥2560×1440）** 与纯二次元画风过滤，内置 SSRF 逐跳公网 IP 防护、30s DNS 校验缓存、富余缓冲池毫秒级刷新与指数退避熔断；每次进入画廊自动切出一批全新 9 张画作，支持全屏剧场灯箱鉴赏。
- **全在线动态角色标签云（`/tags`）**：零本地存图，通过 `/api/tag-avatars` 聚合高分彩绘二次元人像源，按文章数量动态缩放圆形角色徽章尺寸，每次进入自动换新。
- **构建期内容编译引擎**：纯 YAML 安全 Frontmatter 解析（`js-yaml` `CORE_SCHEMA` + `Zod 4`），单 AST 管线完成 GFM 表格/任务列表、Shiki 4 代码高亮、标题锚点与目录（TOC）提取；运行时零磁盘扫描。
- **规范分类、标签归并与全文检索**：支持 `tech`、`games`、`acg`、`daily-life` 规范分类及中英同义标签归一（旧别名自动 308 永久跳转）；内置 MiniSearch 中英混合全文检索页（`/search`）与 JSON 接口（`/api/search`）。
- **Upstash Redis 持久化访问与阅读量统计**：支持全站累计访问量（页脚展示）与文章单篇实时阅读量（文章标题行展示），按访客匿名 Cookie 与时间桶去重、限流防刷；支持本地 `node:sqlite` 与云端 Upstash Redis 双适配器，自动兼容 `UPSTASH_REDIS_REST_*` 与 Vercel Storage 注入的 `KV_REST_API_*` 环境变量。

## 站点路由一览

- **前台页面**：`/`、`/page/[page]`、`/posts/[slug]`、`/archives`、`/tags`、`/tags/[tag]`、`/wallpaper`、`/links`、`/about`、`/search`
- **分发与接口**：`/rss.xml`、`/sitemap.xml`、`/robots.txt`、`/api/wallpaper`、`/api/tag-avatars`、`/api/search`、`/api/visitor-count`、`/api/metrics/view`、`/api/metrics/posts/[id]`、`/api/metrics/posts/[id]/like`

## 常用命令

```bash
# 安装依赖
npm install

# 编译内容清单与全文索引（dev / build 前自动执行）
npm run content:build

# 只读校验全部 Markdown 内容与 frontmatter 契约
npm run content:lint

# 启动本地开发服务
npm run dev

# 代码检查与类型检查（oxlint + TypeScript 7）
npm run lint

# 运行 Vitest 自动化测试套件
npm test

# 生产构建与启动
npm run build
npm run start
```

## 环境变量（可选）

| 变量 | 说明 |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` / `SITE_URL` | 正式站域名，用于生成 canonical、RSS Feed、Sitemap 与结构化数据绝对地址 |
| `SITE_ID` | 部署级统计命名空间标识，避免预览环境与生产环境混账 |
| `METRICS_DB_PATH` | 单机模式下 SQLite 统计库路径（默认 `.data/telemetry.sqlite`） |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST 凭证（同时自动兼容 Vercel Storage 注入的 `KV_REST_API_URL` & `KV_REST_API_TOKEN`） |

## 添加文章

在 `content/posts/` 创建 `.md` 文件即可（分类支持 `tech` / `games` / `acg` / `daily-life` 及对应中文名称）：

```markdown
---
title: 文章标题
date: 2026-08-01
description: 文章摘要（推荐填写）
category: acg
tags:
  - 番剧
  - 二次元
cover: /images/your-cover.png
top: false
---

正文内容...
```

## License

MIT
