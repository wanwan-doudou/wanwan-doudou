import { buildContent } from "../src/lib/content/compiler";

const check = process.argv.includes("--check");
try {
  const result = await buildContent(process.cwd(), { check, force: process.argv.includes("--force") });
  console.log(`内容${check ? "校验通过" : result.cached ? "命中缓存" : "编译完成"}，共 ${result.count} 篇已发布文章，版本 ${result.contentVersion.slice(0, 12)}。`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
