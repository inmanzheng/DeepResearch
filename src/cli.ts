#!/usr/bin/env bun
/**
 * DeepResearch CLI 入口
 *
 * 用法:
 *   bun run src/cli.ts research "你的研究主题" [options]
 *   bun run src/cli.ts research "监控线上支付行业" --purpose "提升微信支付份额" --role "微信支付产品经理"
 */

import { runResearch } from "./core/engine";
import { renderMarkdown } from "./reporter/index";
import type { ResearchRequest } from "./core/types";

const HELP = `
🔬 DeepResearch — AI 深度研究引擎

用法:
  deep-research research <主题> [选项]

选项:
  --purpose, -p    研究目的（为什么做这个研究）
  --role, -r       你的角色/立场
  --rounds, -n     搜索迭代轮数 (默认: 2)
  --queries, -q    每轮最大搜索词数 (默认: 20)
  --output, -o     输出目录 (默认: research/topics/<日期>-<主题>)
  --verbose, -v    显示详细日志
  --help, -h       显示帮助

示例:
  # 基础用法
  deep-research research "监控线上支付行业提升微信支付的线上份额"

  # 完整用法
  deep-research research "监控线上支付行业" \\
    --purpose "提升微信支付的线上份额" \\
    --role "微信支付产品经理" \\
    --rounds 3 \\
    --verbose

  # 科技趋势研究
  deep-research research "AI Agent 2026 技术栈趋势" \\
    --purpose "选择团队技术方向" \\
    --role "CTO"

环境变量:
  OPENAI_API_KEY       OpenAI API Key
  ANTHROPIC_API_KEY    Anthropic API Key
  LLM_MODEL            模型名称 (默认: gpt-4o)
  LLM_API_BASE         API 基础 URL
  OPENCLI_PATH         opencli-rs 路径 (默认: ~/bin/opencli-rs)
`;

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(HELP);
    process.exit(0);
  }

  const command = args[0];

  if (command !== "research") {
    console.log(`未知命令: ${command}\n`);
    console.log(HELP);
    process.exit(1);
  }

  // 解析参数
  const topic = args[1];
  if (!topic) {
    console.error("❌ 请提供研究主题\n");
    console.log(HELP);
    process.exit(1);
  }

  const opts = parseArgs(args.slice(2));

  const request: ResearchRequest = {
    topic,
    purpose: opts.purpose,
    role: opts.role,
    maxRounds: opts.rounds,
    maxQueriesPerRound: opts.queries,
    language: "zh",
  };

  // 生成输出目录
  const date = new Date().toISOString().split("T")[0];
  const slug = topic
    .replace(/[^\w\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 40);
  const outputDir = opts.output || `research/topics/${date}-${slug}`;

  const startTime = Date.now();

  try {
    const report = await runResearch(request, {
      maxRounds: opts.rounds || 2,
      maxQueriesPerRound: opts.queries || 20,
      concurrency: 5,
      outputDir,
      verbose: opts.verbose,
    });

    // 打印报告摘要
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log("━".repeat(60));
    console.log(`\n🎉 研究完成! 用时 ${elapsed} 秒\n`);
    console.log(`📊 统计: ${report.totalSearches} 次搜索, ${report.totalSources} 个来源`);
    console.log(`📄 报告: ${outputDir}/report.md`);
    console.log(`💡 洞察: ${outputDir}/insights.md`);
    console.log(`📋 日志: ${outputDir}/search-log.md\n`);

    // 打印执行摘要
    if (report.executiveSummary) {
      console.log("📋 执行摘要:\n");
      console.log(`  ${report.executiveSummary}\n`);
    }
  } catch (e: any) {
    console.error(`\n❌ 研究失败: ${e.message}\n`);
    if (e.message.includes("未配置 LLM API")) {
      console.log("💡 提示: 请设置环境变量来配置 LLM API\n");
      console.log("  export OPENAI_API_KEY=sk-xxx");
      console.log("  export ANTHROPIC_API_KEY=sk-ant-xxx\n");
    }
    process.exit(1);
  }
}

function parseArgs(args: string[]): {
  purpose?: string;
  role?: string;
  rounds?: number;
  queries?: number;
  output?: string;
  verbose: boolean;
} {
  const result: any = { verbose: false };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];

    switch (arg) {
      case "--purpose":
      case "-p":
        result.purpose = next;
        i++;
        break;
      case "--role":
      case "-r":
        result.role = next;
        i++;
        break;
      case "--rounds":
      case "-n":
        result.rounds = parseInt(next, 10);
        i++;
        break;
      case "--queries":
      case "-q":
        result.queries = parseInt(next, 10);
        i++;
        break;
      case "--output":
      case "-o":
        result.output = next;
        i++;
        break;
      case "--verbose":
      case "-v":
        result.verbose = true;
        break;
    }
  }

  return result;
}

main();
