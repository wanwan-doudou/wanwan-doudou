# 这个爱酱不太聪明

基于 **Next.js 16 + React 19 + TypeScript 7 + Tailwind CSS 4** 打造的二次元个人博客与高清壁纸画境小站。

## 核心架构与特性

- **日系淡色画册与全站二次元画境**：全站采用清透淡色白露纸感主题（同步 Shiki 亮色代码高亮）；全站常驻双缓冲淡入淡出高清二次元壁纸（默认每 10 秒柔和轮播，偏好面板支持开启/关闭动态壁纸与自动轮播、调节通透度「通透 / 平衡 / 专注」）。
- **二次元陪伴氛围**：默认开启轻量「落樱飘瓣」Canvas 微粒与桌面端右下角「石蒜看板娘」互动挂件（走 Fastly jsDelivr 镜像，偏好面板可随时一键关闭，回顶按钮自动动态避让）。
- **2K+ 纯二次元极速壁纸画廊（`/wallpaper`）**：服务端聚合 **Safebooru.org + Wallhaven + Nekosia** 零 ORB 批量横屏源（免图片代理），强制校验 **2K+（≥2560×1440）** 与纯二次元画风过滤（自动剔除 3D/写实/截图/黑边/水印/非全年龄内容），内置逐跳公网 IP 绑定 SSRF 防护、30s DNS 校验缓存、3 分钟富余缓冲池毫秒级刷新与指数退避熔断；前台保留单一极简「刷新」按钮，网格优先加载轻缩略图并支持全屏方向键灯箱（缩略图秒显 + 2K/4K 原画平滑淡入）与一键锁定全站画境。
- **构建期内容编译引擎**：纯 YAML 安全 Frontmatter 解析（`js-yaml` `CORE_SCHEMA` + `Zod 4`），单 AST 管线完成 GFM 表格/任务列表、Shiki 4 双主题服务端代码高亮、标题锚点与目录（TOC）提取、历史空图片链接修复与中英混合阅读时长计算；运行时零磁盘扫描。
- **规范分类、标签归并与全文检索**：支持 `tech`（技术折腾）、`games`（游戏评测）、`acg`（番剧二次元）、`daily-life`（日常随笔）四大规范分类及中英同义标签归一（旧别名自动 308 永久跳转）；内置 MiniSearch 中英混合全文检索页（`/search`）与 JSON 接口（`/api/search`）。
- **幂等互动统计与标准分发**：支持只读 `GET /api/visitor-count`、去重阅读 `POST /api/metrics/view` 与幂等点赞 `PUT/DELETE /api/metrics/posts/[id]/like`（本地零配置 `node:sqlite` + 云端 Upstash Redis 双适配器）；后台静默提供标准 RSS 2.0（`/rss.xml`）、`sitemap.xml`、`robots.txt` 与 `WebSite`/`BlogPosting` JSON-LD 结构化数据。

## 站点路由一览

- **前台页面**：`/`、`/page/[page]`、`/posts/[slug]`、`/archives`、`/tags`、`/tags/[tag]`、`/wallpaper`、`/links`、`/about`、`/search`
- **分发与接口**：`/rss.xml`、`/sitemap.xml`、`/robots.txt`、`/api/wallpaper`、`/api/search`、`/api/visitor-count`、`/api/metrics/view`、`/api/metrics/posts/[id]`、`/api/metrics/posts/[id]/like`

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
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | 在 Vercel 等无状态多实例环境下启用共享 Redis 原子统计存储 |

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
