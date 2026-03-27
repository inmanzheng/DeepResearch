#!/usr/bin/env bun
/**
 * 搜索执行器 — 独立脚本
 *
 * 接收 JSON 格式的搜索查询，执行 opencli-rs 搜索，输出 JSON 结果。
 * 设计为被 CodeBuddy 通过 shell 命令调用。
 *
 * 用法:
 *   echo '[{"keyword":"xxx","source":"hackernews"}]' | bun run src/search-runner.ts
 *   bun run src/search-runner.ts --keyword "微信支付" --source google_news
 */

import { searchAll } from "./searcher/index";
import type { SearchQuery } from "./core/types";

async function main() {
  const args = process.argv.slice(2);

  let queries: SearchQuery[];

  if (args.includes("--keyword")) {
    // 单个查询模式
    const keyword = args[args.indexOf("--keyword") + 1];
    const source = (args.includes("--source") ? args[args.indexOf("--source") + 1] : "google_news") as any;
    const lang = args.includes("--lang") ? args[args.indexOf("--lang") + 1] : "zh";
    queries = [{ keyword, source, lang, dimension: "cli" }];
  } else {
    // 从 stdin 读取 JSON
    const input = await Bun.stdin.text();
    if (!input.trim()) {
      console.error("用法: echo '[{\"keyword\":\"xxx\",\"source\":\"hackernews\"}]' | bun run src/search-runner.ts");
      process.exit(1);
    }
    queries = JSON.parse(input);
  }

  console.error(`🔍 执行 ${queries.length} 个搜索查询...\n`);

  const results = await searchAll(queries, 5, (done, total, kw) => {
    console.error(`  [${done}/${total}] ${kw}`);
  });

  // 输出纯 JSON 到 stdout
  console.log(JSON.stringify(results, null, 2));

  console.error(`\n✅ 完成，获得 ${results.length} 条结果`);
}

main();
