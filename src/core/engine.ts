/**
 * ResearchEngine — 研究引擎编排器
 *
 * 协调 Decomposer → Searcher → Analyzer → Reporter 的完整流程。
 * 支持多轮迭代搜索：基于第一轮发现的线索，自动追踪。
 * 支持持续循环研究：每个循环完成后等待一段时间，再进行下一轮。
 * 支持中途调整参数：暂停/恢复/更新配置。
 */

import type {
  ResearchRequest,
  ResearchReport,
  ResearchConfig,
  SearchRound,
  SearchDimension,
  OnProgressCallback,
} from "./types";
import { decompose, decomposeFollowUp } from "./decomposer";
import { searchAll } from "../searcher/index";
import { filterByRole } from "../filterer/index";
import { getSourceStrategy } from "../source-strategy/index";
import { analyzeResults } from "../analyzer/index";
import { generateReport, renderMarkdown, renderSearchLog } from "../reporter/index";

export interface EngineOptions {
  /** 最大搜索轮数 */
  maxRounds: number;
  /** 每轮最大搜索词数 */
  maxQueriesPerRound: number;
  /** 并发搜索数 */
  concurrency: number;
  /** 输出目录 */
  outputDir: string;
  /** 是否输出详细日志 */
  verbose: boolean;
  /** 进度回调（Web API 用） */
  onProgress?: OnProgressCallback;
}

const DEFAULT_OPTIONS: EngineOptions = {
  maxRounds: 2,
  maxQueriesPerRound: 20,
  concurrency: 5,
  outputDir: "",
  verbose: false,
};

/**
 * 持续研究会话 — 管理一个研究任务的完整生命周期
 */
export class ResearchSession {
  private request: ResearchRequest;
  private config: ResearchConfig;
  private outputDir: string;
  private verbose: boolean;
  private onProgress?: OnProgressCallback;

  private _paused = false;
  private _stopped = false;
  private _cycleCount = 0;
  private _allRounds: SearchRound[] = [];
  private _allSearchedKeywords: string[] = [];
  private _pauseResolve: (() => void) | null = null;
  private _waitTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    request: ResearchRequest,
    config: ResearchConfig,
    outputDir: string,
    opts: { verbose?: boolean; onProgress?: OnProgressCallback } = {}
  ) {
    this.request = { ...request };
    this.config = { ...config };
    this.outputDir = outputDir;
    this.verbose = opts.verbose ?? false;
    this.onProgress = opts.onProgress;
  }

  /** 当前循环次数 */
  get cycleCount(): number {
    return this._cycleCount;
  }

  /** 当前配置 */
  get currentConfig(): ResearchConfig {
    return { ...this.config };
  }

  /** 是否已暂停 */
  get isPaused(): boolean {
    return this._paused;
  }

  /** 是否已停止 */
  get isStopped(): boolean {
    return this._stopped;
  }

  /**
   * 更新研究配置（可在运行中调用）
   */
  updateConfig(partial: Partial<ResearchConfig>): void {
    Object.assign(this.config, partial);
    // 同步 purpose/role 到 request
    if (partial.purpose !== undefined) this.request.purpose = partial.purpose;
    if (partial.role !== undefined) this.request.role = partial.role;
    this.onProgress?.({ type: "config_updated", config: { ...this.config } });
    console.log("⚙️  配置已更新:", JSON.stringify(partial));
  }

  /**
   * 暂停研究循环
   */
  pause(): void {
    if (this._paused || this._stopped) return;
    this._paused = true;
    // 如果正在等待下一轮，立刻中断等待
    if (this._waitTimer) {
      clearTimeout(this._waitTimer);
      this._waitTimer = null;
    }
    this.onProgress?.({ type: "paused", cycle: this._cycleCount });
    console.log("⏸️  研究已暂停");
  }

  /**
   * 恢复研究循环
   */
  resume(): void {
    if (!this._paused || this._stopped) return;
    this._paused = false;
    this.onProgress?.({ type: "resumed", cycle: this._cycleCount });
    console.log("▶️  研究已恢复");
    // 唤醒 pause 等待
    if (this._pauseResolve) {
      this._pauseResolve();
      this._pauseResolve = null;
    }
  }

  /**
   * 停止研究（不可恢复）
   */
  stop(reason: string = "用户手动停止"): void {
    this._stopped = true;
    this._paused = false;
    if (this._waitTimer) {
      clearTimeout(this._waitTimer);
      this._waitTimer = null;
    }
    if (this._pauseResolve) {
      this._pauseResolve();
      this._pauseResolve = null;
    }
    this.onProgress?.({ type: "stopped", cycle: this._cycleCount, reason });
    console.log(`⏹️  研究已停止: ${reason}`);
  }

  /**
   * 启动持续研究循环
   */
  async run(): Promise<ResearchReport> {
    console.log("\n🔬 DeepResearch 持续研究引擎\n");
    console.log(`📌 主题: ${this.request.topic}`);
    if (this.request.purpose) console.log(`🎯 目的: ${this.request.purpose}`);
    if (this.request.role) console.log(`👤 角色: ${this.request.role}`);

    // 展示信息源策略
    const strategy = getSourceStrategy(this.request);
    if (strategy.matchedRole) {
      console.log(`\n📋 信息源策略: 匹配角色「${strategy.matchedRole}」`);
      console.log(`  🔍 优先信息源: ${strategy.recommendedSources.slice(0, 6).map(s => s.name).join(", ")}`);
      console.log(`  📐 拆解维度: ${strategy.dimensions.map(d => `${d.name}(${d.weight})`).join(", ")}`);
    } else {
      console.log(`\n📋 信息源策略: 通用模式（未匹配特定角色）`);
    }

    console.log(
      `\n⚙️  配置: 每轮 ${this.config.maxRounds} 轮搜索, ` +
        `每轮 ${this.config.maxQueriesPerRound} 查询, ` +
        `循环间隔 ${this.config.cycleIntervalSeconds}s`
    );
    console.log("━".repeat(60));

    while (!this._stopped) {
      // 检查暂停
      await this._checkPaused();
      if (this._stopped) break;

      this._cycleCount++;
      console.log(`\n🔄 === 第 ${this._cycleCount} 轮研究循环 ===\n`);

      this.onProgress?.({
        type: "cycle_start",
        cycle: this._cycleCount,
        config: { ...this.config },
      });

      try {
        const cycleRounds = await this._runOneCycle();
        this._allRounds.push(...cycleRounds);

        const totalSearches = this._allRounds.flatMap((r) => r.results).length;
        const totalInsights = this._allRounds.flatMap((r) => r.insights).length;

        this.onProgress?.({
          type: "cycle_complete",
          cycle: this._cycleCount,
          totalSearches,
          totalInsights,
        });

        // 生成报告并保存
        const report = await generateReport(this.request, this._allRounds);
        if (this.outputDir) {
          await this._saveReport(report, this._allRounds);
        }

        this.onProgress?.({
          type: "report_ready",
          taskId: this.outputDir.split("/").pop() || "",
        });

        console.log(`\n✅ 第 ${this._cycleCount} 轮循环完成\n`);
      } catch (e: any) {
        console.error(`\n❌ 第 ${this._cycleCount} 轮循环失败: ${e.message}`);
        this.onProgress?.({ type: "error", message: e.message });
        // 失败不中断循环，等待下一轮重试
      }

      // 如果不自动循环（间隔为 0），结束
      if (this.config.cycleIntervalSeconds <= 0) {
        console.log("📋 单次模式，研究完成");
        break;
      }

      if (this._stopped) break;

      // 等待间隔
      console.log(
        `\n⏳ 等待 ${this.config.cycleIntervalSeconds} 秒后开始下一轮循环...`
      );
      this.onProgress?.({
        type: "cycle_waiting",
        cycle: this._cycleCount,
        nextCycleIn: this.config.cycleIntervalSeconds,
      });

      await this._wait(this.config.cycleIntervalSeconds * 1000);
    }

    // 生成最终报告
    console.log("\n📝 正在生成最终研究报告...\n");
    const finalReport = await generateReport(this.request, this._allRounds);
    if (this.outputDir) {
      await this._saveReport(finalReport, this._allRounds);
    }

    return finalReport;
  }

  /**
   * 执行一个完整的搜索-分析循环
   */
  private async _runOneCycle(): Promise<SearchRound[]> {
    const rounds: SearchRound[] = [];
    const maxRounds = this.config.maxRounds;
    const maxQueriesPerRound = this.config.maxQueriesPerRound;

    for (let roundNum = 1; roundNum <= maxRounds; roundNum++) {
      await this._checkPaused();
      if (this._stopped) break;

      console.log(`\n🔄 第 ${roundNum} 轮搜索\n`);
      this.onProgress?.({
        type: "round_start",
        round: roundNum,
        totalRounds: maxRounds,
      });

      // ── Step 1: 意图拆解 ──
      console.log("  📐 正在拆解搜索维度...");
      let dimensions: SearchDimension[];

      // 使用当前的 request（可能已被 updateConfig 修改）
      const currentRequest = { ...this.request };

      if (roundNum === 1 && this._cycleCount === 1 && this._allSearchedKeywords.length === 0) {
        dimensions = await decompose(currentRequest);
      } else {
        // 后续轮次：基于新线索追踪 + 之前的关键词避免重复
        const prevLeads =
          rounds.length > 0
            ? rounds[rounds.length - 1]?.newLeads || []
            : this._allRounds.length > 0
              ? this._allRounds[this._allRounds.length - 1]?.newLeads || []
              : [];

        if (prevLeads.length === 0 && roundNum > 1) {
          console.log("  ℹ️  没有新线索，跳过后续搜索轮次");
          break;
        }

        if (prevLeads.length > 0) {
          console.log(`  🔗 追踪 ${prevLeads.length} 条新线索...`);
          dimensions = await decomposeFollowUp(
            currentRequest,
            prevLeads,
            this._allSearchedKeywords
          );
        } else {
          // 首轮新循环，重新分解
          dimensions = await decompose(currentRequest);
        }
      }

      // 限制查询数
      const allQueries = dimensions
        .flatMap((d) => d.queries)
        .slice(0, maxQueriesPerRound);
      console.log(
        `  📊 生成 ${dimensions.length} 个维度, ${allQueries.length} 个搜索查询\n`
      );
      this.onProgress?.({
        type: "decompose_done",
        dimensions: dimensions.length,
        queries: allQueries.length,
      });

      if (this.verbose) {
        dimensions.forEach((d) => {
          console.log(`  📁 ${d.name}: ${d.description}`);
          d.queries.forEach((q) => {
            console.log(`     🔍 [${q.source}] ${q.keyword}`);
          });
        });
        console.log();
      }

      // ── Step 2: 执行搜索 ──
      await this._checkPaused();
      if (this._stopped) break;

      console.log("  🔍 正在并行搜索...");
      const results = await searchAll(
        allQueries,
        this.config.concurrency,
        (done, total, keyword) => {
          const pct = Math.round((done / total) * 100);
          const bar =
            "█".repeat(Math.floor(pct / 5)) +
            "░".repeat(20 - Math.floor(pct / 5));
          process.stdout.write(
            `\r  [${bar}] ${pct}% (${done}/${total}) ${keyword.substring(0, 30).padEnd(30)}`
          );
          this.onProgress?.({
            type: "search_progress",
            completed: done,
            total,
            keyword,
          });
        }
      );
      console.log(`\n  ✅ 获得 ${results.length} 条搜索结果\n`);

      // ── Step 2.5: 归纳统计 ──
      this.onProgress?.({
        type: "search_collected",
        totalResults: results.length,
      });

      this._allSearchedKeywords.push(
        ...allQueries.map((q) => q.keyword)
      );

      // ── Step 3: 角色视角筛选 ──
      let filteredResults = results;
      let rejectedResults: { result: (typeof results)[0]; reason: string }[] =
        [];
      let filterStats:
        | {
            totalInput: number;
            acceptedCount: number;
            rejectedCount: number;
            acceptRate: number;
          }
        | undefined;

      if (results.length > 0 && currentRequest.role) {
        console.log(
          `  🎯 基于角色「${currentRequest.role}」视角筛选信息...`
        );
        const filterResult = await filterByRole(currentRequest, results);
        filteredResults = filterResult.accepted;
        rejectedResults = filterResult.rejected;
        filterStats = filterResult.stats;

        console.log(
          `  ✅ 筛选完成：保留 ${filterStats.acceptedCount} 条 (${filterStats.acceptRate}%)，舍弃 ${filterStats.rejectedCount} 条\n`
        );

        if (rejectedResults.length > 0) {
          console.log(`  📋 舍弃原因示例（前 3 条）：`);
          rejectedResults.slice(0, 3).forEach((item) => {
            console.log(
              `     ❌ [${item.result.title.substring(0, 40)}...] → ${item.reason}`
            );
          });
          console.log();
        }

        this.onProgress?.({
          type: "filter_done",
          accepted: filterStats.acceptedCount,
          rejected: filterStats.rejectedCount,
          acceptRate: filterStats.acceptRate,
        });
      }

      // ── Step 4: 分析结果 ──
      if (filteredResults.length > 0) {
        await this._checkPaused();
        if (this._stopped) break;

        console.log("  🧠 正在分析筛选后的搜索结果...");
        const insights = await analyzeResults(currentRequest, filteredResults);
        console.log(`  ✅ 提取 ${insights.length} 条有效洞察\n`);
        this.onProgress?.({
          type: "analysis_done",
          insights: insights.length,
        });

        const newLeads = [
          ...new Set(insights.flatMap((i) => i.newLeads).filter(Boolean)),
        ];
        if (newLeads.length > 0) {
          console.log(`  💡 发现 ${newLeads.length} 条新线索:`);
          newLeads
            .slice(0, 5)
            .forEach((lead) => console.log(`     → ${lead}`));
        }

        rounds.push({
          round: roundNum,
          dimensions,
          results,
          filteredResults,
          rejectedResults,
          filterStats,
          insights,
          newLeads,
        });
      } else {
        console.log("  ⚠️  筛选后没有有效结果");
        rounds.push({
          round: roundNum,
          dimensions,
          results,
          filteredResults: [],
          rejectedResults,
          filterStats,
          insights: [],
          newLeads: [],
        });
      }

      console.log("\n" + "━".repeat(60));
    }

    return rounds;
  }

  /**
   * 检查暂停状态，如果暂停则等待恢复
   */
  private async _checkPaused(): Promise<void> {
    while (this._paused && !this._stopped) {
      await new Promise<void>((resolve) => {
        this._pauseResolve = resolve;
      });
    }
  }

  /**
   * 可中断的等待
   */
  private _wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this._waitTimer = setTimeout(() => {
        this._waitTimer = null;
        resolve();
      }, ms);
    });
  }

  /**
   * 保存报告到文件系统
   */
  private async _saveReport(
    report: ResearchReport,
    rounds: SearchRound[]
  ): Promise<void> {
    const { mkdir } = await import("fs/promises");
    await mkdir(this.outputDir, { recursive: true });
    await mkdir(`${this.outputDir}/sources`, { recursive: true });

    // 主报告
    const markdown = renderMarkdown(report);
    await Bun.write(`${this.outputDir}/report.md`, markdown);

    // 搜索日志
    const searchLog = renderSearchLog(rounds);
    await Bun.write(`${this.outputDir}/search-log.md`, searchLog);

    // 原始数据
    await Bun.write(
      `${this.outputDir}/raw-data.json`,
      JSON.stringify(report, null, 2)
    );

    // 洞察摘要
    const insights = rounds.flatMap((r) => r.insights);
    if (insights.length > 0) {
      let insightsMd = `# 关键洞察卡片\n\n`;
      insights
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
        .forEach((insight, i) => {
          insightsMd += `## ${i + 1}. ${insight.source.title}\n\n`;
          insightsMd += `- **相关性**: ${insight.relevanceScore}/10\n`;
          insightsMd += `- **So What**: ${insight.soWhat}\n`;
          insightsMd += `- **关键事实**: ${insight.keyFacts.join("; ")}\n`;
          insightsMd += `- **来源**: [${insight.source.sourceName}](${insight.source.url})\n\n---\n\n`;
        });
      await Bun.write(`${this.outputDir}/insights.md`, insightsMd);
    }

    // 筛选日志
    const hasFilterData = rounds.some((r) => r.filterStats);
    if (hasFilterData) {
      let filterLogMd = `# 🎯 信息筛选日志\n\n`;
      filterLogMd += `> 基于角色视角对搜索结果进行筛选，只保留与角色关注范围和权限相关的信息\n\n`;

      for (const round of rounds) {
        if (!round.filterStats) continue;
        const { filterStats, rejectedResults } = round;
        filterLogMd += `## 第 ${round.round} 轮\n\n`;
        filterLogMd += `| 指标 | 数值 |\n|------|------|\n`;
        filterLogMd += `| 搜索结果总数 | ${filterStats.totalInput} |\n`;
        filterLogMd += `| 保留数 | ${filterStats.acceptedCount} |\n`;
        filterLogMd += `| 舍弃数 | ${filterStats.rejectedCount} |\n`;
        filterLogMd += `| 通过率 | ${filterStats.acceptRate}% |\n\n`;

        if (rejectedResults && rejectedResults.length > 0) {
          filterLogMd += `### 舍弃的信息\n\n`;
          filterLogMd += `| 标题 | 来源 | 舍弃原因 |\n|------|------|----------|\n`;
          rejectedResults.forEach((item) => {
            const title =
              item.result.title.substring(0, 50) +
              (item.result.title.length > 50 ? "..." : "");
            filterLogMd += `| ${title} | ${item.result.sourceName} | ${item.reason} |\n`;
          });
          filterLogMd += `\n`;
        }
      }
      await Bun.write(`${this.outputDir}/filter-log.md`, filterLogMd);
    }
  }
}

/**
 * 运行完整的研究流程（兼容旧接口，单次执行）
 */
export async function runResearch(
  request: ResearchRequest,
  opts: Partial<EngineOptions> = {}
): Promise<ResearchReport> {
  const options = { ...DEFAULT_OPTIONS, ...opts };

  const config: ResearchConfig = {
    maxRounds: options.maxRounds,
    maxQueriesPerRound: options.maxQueriesPerRound,
    concurrency: options.concurrency,
    cycleIntervalSeconds: 0, // 单次模式
    purpose: request.purpose,
    role: request.role,
  };

  const session = new ResearchSession(request, config, options.outputDir, {
    verbose: options.verbose,
    onProgress: options.onProgress,
  });

  return session.run();
}
