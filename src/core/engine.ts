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
  SearchQuery,
  SearchResultItem,
  Insight,
  OnProgressCallback,
  DirectionEdit,
} from "./types";
import { decompose, decomposeFollowUp } from "./decomposer";
import { searchAll } from "../searcher/index";
import { filterByRole } from "../filterer/index";
import { fetchContents } from "../content-fetcher/index";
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

  // ─── 四阶段流水线方法 ───

  /**
   * 阶段零：搜索方向分解 — 只执行 Decompose，生成搜索维度和查询词
   * 返回 AI 生成的搜索方向，供前端展示给用户确认/编辑
   */
  async runDecomposePhase(): Promise<SearchDimension[]> {
    console.log("\n🧠 DeepResearch 搜索方向分解启动\n");
    console.log(`📌 主题: ${this.request.topic}`);
    if (this.request.purpose) console.log(`🎯 目的: ${this.request.purpose}`);
    if (this.request.role) console.log(`👤 角色: ${this.request.role}`);

    this.onProgress?.({ type: "decompose_start" });

    const strategy = getSourceStrategy(this.request);
    if (strategy.matchedRole) {
      console.log(`\n📋 信息源策略: 匹配角色「${strategy.matchedRole}」`);
    }

    const dimensions = await decompose(this.request);

    console.log(`\n✅ 方向分解完成: ${dimensions.length} 个维度, ${dimensions.flatMap(d => d.queries).length} 个搜索查询\n`);

    this.onProgress?.({
      type: "direction_ready",
      dimensions,
    });

    return dimensions;
  }

  /**
   * 基于用户确认/编辑过的搜索方向，执行搜索阶段
   * 如果用户提供了 userNotes，AI 会根据用户反馈重新生成搜索关键词
   */
  async runSearchPhaseWithDimensions(
    editedDimensions: SearchDimension[],
    userNotes?: string,
    customSources?: string[],
  ): Promise<{ rounds: SearchRound[]; items: SearchResultItem[] }> {
    console.log("\n🔬 DeepResearch 搜索阶段启动（基于用户确认的方向）\n");

    let finalDimensions = editedDimensions;

    // 如果有用户备注，让 AI 基于用户反馈重新微调关键词
    if (userNotes && userNotes.trim()) {
      console.log(`📝 用户反馈: ${userNotes}`);
      this.onProgress?.({ type: "direction_regenerating" });
      finalDimensions = await this._regenerateWithFeedback(editedDimensions, userNotes, customSources);
    }

    this.onProgress?.({
      type: "direction_confirmed",
      dimensions: finalDimensions.length,
      queries: finalDimensions.flatMap(d => d.queries).length,
    });

    this._cycleCount = 1;
    this.onProgress?.({
      type: "cycle_start",
      cycle: 1,
      config: { ...this.config },
    });

    // 使用用户确认的维度执行搜索
    const cycleRounds = await this._runOneCycleWithDimensions(finalDimensions);
    this._allRounds.push(...cycleRounds);

    const items = this._insightsToSearchResultItems(cycleRounds);
    const recommendedCount = items.filter(i => i.recommended).length;

    this.onProgress?.({
      type: "search_phase_done",
      totalResults: items.length,
      recommendedCount,
    });

    console.log(`\n✅ 搜索阶段完成: ${items.length} 条结果, ${recommendedCount} 条 AI 推荐\n`);

    return { rounds: cycleRounds, items };
  }

  /**
   * 根据用户反馈重新微调搜索关键词
   */
  private async _regenerateWithFeedback(
    dimensions: SearchDimension[],
    userNotes: string,
    customSources?: string[],
  ): Promise<SearchDimension[]> {
    const { callLLM } = await import("./decomposer");

    const currentDimensionsSummary = dimensions.map(d => ({
      name: d.name,
      description: d.description,
      queries: d.queries.map(q => ({ keyword: q.keyword, source: q.source })),
    }));

    const sourcesConstraint = customSources && customSources.length > 0
      ? `\n\n## 用户指定的搜索平台（仅使用这些）\n${customSources.join(", ")}`
      : "";

    const prompt = `你是行业研究分析师。用户已查看了 AI 初步生成的搜索方向，并给出了反馈。请根据反馈调整搜索维度和关键词。

## 原始研究
- **主题**: ${this.request.topic}
- **目的**: ${this.request.purpose || "深入了解该主题"}
- **角色**: ${this.request.role || "研究员"}

## AI 当前生成的搜索方向
${JSON.stringify(currentDimensionsSummary, null, 2)}

## 用户反馈
${userNotes}
${sourcesConstraint}

## 要求
1. 保留用户认可的维度和关键词
2. 根据用户反馈调整/删除/新增维度和关键词
3. 如果用户指定了搜索平台，关键词只使用这些平台
4. 搜索词要具体、可搜索

## 输出格式
严格按 JSON 格式输出：
{
  "dimensions": [
    {
      "name": "维度名称",
      "description": "维度描述",
      "queries": [
        { "keyword": "搜索关键词", "source": "平台", "lang": "zh", "dimension": "维度名称" }
      ]
    }
  ]
}`;

    const response = await callLLM(prompt);
    // 提取 JSON
    const parsed = (() => {
      try { return JSON.parse(response); } catch {}
      const m = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
      if (m) try { return JSON.parse(m[1].trim()); } catch {}
      const s = response.indexOf("{"), e = response.lastIndexOf("}");
      if (s !== -1 && e > s) try { return JSON.parse(response.substring(s, e + 1)); } catch {}
      return null;
    })();

    if (!parsed?.dimensions) return dimensions; // fallback 到原方向

    const { validateSource } = await import("./decomposer");
    return parsed.dimensions.map((d: any) => ({
      name: d.name,
      description: d.description || "",
      queries: (d.queries || []).map((q: any) => ({
        keyword: q.keyword,
        source: validateSource(q.source),
        lang: q.lang || "zh",
        dimension: d.name,
      })),
    }));
  }

  /**
   * 使用已确认的维度执行一个搜索-分析循环
   */
  private async _runOneCycleWithDimensions(initialDimensions: SearchDimension[]): Promise<SearchRound[]> {
    const rounds: SearchRound[] = [];
    const maxRounds = this.config.maxRounds;
    const maxQueriesPerRound = this.config.maxQueriesPerRound;
    const currentRequest = { ...this.request };

    for (let roundNum = 1; roundNum <= maxRounds; roundNum++) {
      await this._checkPaused();
      if (this._stopped) break;

      console.log(`\n🔄 第 ${roundNum} 轮搜索\n`);
      this.onProgress?.({
        type: "round_start",
        round: roundNum,
        totalRounds: maxRounds,
      });

      let dimensions: SearchDimension[];

      if (roundNum === 1) {
        // 第一轮使用用户确认的维度
        dimensions = initialDimensions;
      } else {
        // 后续轮次：基于新线索追踪
        const prevLeads = rounds.length > 0
          ? rounds[rounds.length - 1]?.newLeads || []
          : [];

        if (prevLeads.length === 0) {
          console.log("  ℹ️  没有新线索，跳过后续搜索轮次");
          break;
        }

        console.log(`  🔗 追踪 ${prevLeads.length} 条新线索...`);
        dimensions = await decomposeFollowUp(
          currentRequest,
          prevLeads,
          this._allSearchedKeywords
        );
      }

      const allQueries = dimensions.flatMap((d) => d.queries).slice(0, maxQueriesPerRound);
      console.log(`  📊 生成 ${dimensions.length} 个维度, ${allQueries.length} 个搜索查询\n`);
      this.onProgress?.({
        type: "decompose_done",
        dimensions: dimensions.length,
        queries: allQueries.length,
      });

      // ── Step 2: 执行搜索 ──
      await this._checkPaused();
      if (this._stopped) break;

      console.log("  🔍 正在并行搜索...");
      const results = await searchAll(
        allQueries,
        this.config.concurrency,
        (done, total, keyword) => {
          const pct = Math.round((done / total) * 100);
          const bar = "█".repeat(Math.floor(pct / 5)) + "░".repeat(20 - Math.floor(pct / 5));
          process.stdout.write(`\r  [${bar}] ${pct}% (${done}/${total}) ${keyword.substring(0, 30).padEnd(30)}`);
          this.onProgress?.({
            type: "search_progress",
            completed: done,
            total,
            keyword,
          });
        }
      );
      console.log(`\n  ✅ 获得 ${results.length} 条搜索结果\n`);

      this.onProgress?.({ type: "search_collected", totalResults: results.length });
      this._allSearchedKeywords.push(...allQueries.map((q) => q.keyword));

      // ── Step 3: 角色视角筛选 ──
      let filteredResults = results;
      let rejectedResults: { result: (typeof results)[0]; reason: string }[] = [];
      let filterStats: { totalInput: number; acceptedCount: number; rejectedCount: number; acceptRate: number } | undefined;

      if (results.length > 0 && currentRequest.role) {
        console.log(`  🎯 基于角色「${currentRequest.role}」视角筛选信息...`);
        const filterResult = await filterByRole(currentRequest, results);
        filteredResults = filterResult.accepted;
        rejectedResults = filterResult.rejected;
        filterStats = filterResult.stats;

        console.log(`  ✅ 筛选完成：保留 ${filterStats.acceptedCount} 条 (${filterStats.acceptRate}%)，舍弃 ${filterStats.rejectedCount} 条\n`);
        this.onProgress?.({
          type: "filter_done",
          accepted: filterStats.acceptedCount,
          rejected: filterStats.rejectedCount,
          acceptRate: filterStats.acceptRate,
        });
      }

      // ── Step 4: 内容深读（Content Fetch）──
      if (filteredResults.length > 0) {
        await this._checkPaused();
        if (this._stopped) break;

        console.log("  📖 正在深读高分搜索结果原文...");
        this.onProgress?.({ type: "content_fetch_start", total: Math.min(filteredResults.length, 10) });

        const fetchStats = await fetchContents(filteredResults, {
          maxFetchCount: 10,
          timeoutMs: 15000,
          concurrency: 3,
          onProgress: (done, total, url) => {
            const shortUrl = url.substring(0, 60);
            process.stdout.write(`\r  📖 [${done}/${total}] ${shortUrl.padEnd(60)}`);
            this.onProgress?.({ type: "content_fetch_progress", completed: done, total, url });
          },
        });

        console.log(`\n  ✅ 内容深读完成：成功 ${fetchStats.successCount} 条，失败 ${fetchStats.failedCount} 条\n`);
        this.onProgress?.({
          type: "content_fetch_done",
          fetched: fetchStats.successCount,
          failed: fetchStats.failedCount,
        });
      }

      // ── Step 5: 深度分析结果 ──
      if (filteredResults.length > 0) {
        await this._checkPaused();
        if (this._stopped) break;

        console.log("  🧠 正在深度分析搜索结果（含全文内容）...");
        const insights = await analyzeResults(currentRequest, filteredResults);
        console.log(`  ✅ 提取 ${insights.length} 条有效洞察\n`);
        this.onProgress?.({ type: "analysis_done", insights: insights.length });

        const newLeads = [...new Set(insights.flatMap((i) => i.newLeads).filter(Boolean))];
        if (newLeads.length > 0) {
          console.log(`  💡 发现 ${newLeads.length} 条新线索:`);
          newLeads.slice(0, 5).forEach((lead) => console.log(`     → ${lead}`));
        }

        rounds.push({ round: roundNum, dimensions, results, filteredResults, rejectedResults, filterStats, insights, newLeads });
      } else {
        console.log("  ⚠️  筛选后没有有效结果");
        rounds.push({ round: roundNum, dimensions, results, filteredResults: [], rejectedResults, filterStats, insights: [], newLeads: [] });
      }

      console.log("\n" + "━".repeat(60));
    }

    return rounds;
  }

  /**
   * 阶段一：搜索阶段 — 执行 Decompose → Search → Filter → Analyze，然后暂停
   * 返回搜索结果条目列表（供前端展示给用户选择）
   */
  async runSearchPhase(): Promise<{ rounds: SearchRound[]; items: SearchResultItem[] }> {
    console.log("\n🔬 DeepResearch 搜索阶段启动\n");
    console.log(`📌 主题: ${this.request.topic}`);
    if (this.request.purpose) console.log(`🎯 目的: ${this.request.purpose}`);
    if (this.request.role) console.log(`👤 角色: ${this.request.role}`);

    const strategy = getSourceStrategy(this.request);
    if (strategy.matchedRole) {
      console.log(`\n📋 信息源策略: 匹配角色「${strategy.matchedRole}」`);
    }
    console.log("━".repeat(60));

    this._cycleCount = 1;
    this.onProgress?.({
      type: "cycle_start",
      cycle: 1,
      config: { ...this.config },
    });

    const cycleRounds = await this._runOneCycle();
    this._allRounds.push(...cycleRounds);

    // 将 Insight 转换为 SearchResultItem（供前端展示选择）
    const items = this._insightsToSearchResultItems(cycleRounds);

    const recommendedCount = items.filter(i => i.recommended).length;

    this.onProgress?.({
      type: "search_phase_done",
      totalResults: items.length,
      recommendedCount,
    });

    console.log(`\n✅ 搜索阶段完成: ${items.length} 条结果, ${recommendedCount} 条 AI 推荐\n`);

    return { rounds: cycleRounds, items };
  }

  /**
   * 阶段二：深入研究阶段 — 对用户选择的搜索结果进行深入研究
   * 返回深入研究后的搜索轮次数据
   */
  async runDeepDivePhase(
    selectedItems: SearchResultItem[]
  ): Promise<SearchRound[]> {
    console.log(`\n🔬 深入研究阶段启动: ${selectedItems.length} 条选中内容\n`);

    const deepDiveRounds: SearchRound[] = [];

    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];
      console.log(`\n📖 [${i + 1}/${selectedItems.length}] 深入研究: ${item.title}`);

      this.onProgress?.({
        type: "deep_dive_item_start",
        itemId: item.id,
        title: item.title,
        index: i,
        total: selectedItems.length,
      });

      // 以选中条目为主题，执行一轮搜索-分析
      const deepDiveRequest: ResearchRequest = {
        ...this.request,
        topic: `${this.request.topic} - 深入: ${item.title}`,
        purpose: `基于以下信息深入研究:\n标题: ${item.title}\n摘要: ${item.snippet}\nSo What: ${item.soWhat}\n\n原始研究目的: ${this.request.purpose || this.request.topic}`,
      };

      const savedRequest = this.request;
      const savedConfig = { ...this.config };
      this.request = deepDiveRequest;
      this.config = { ...this.config, maxRounds: 1, maxQueriesPerRound: 8 };

      const itemRounds = await this._runOneCycle();
      deepDiveRounds.push(...itemRounds);

      // 恢复原始配置
      this.request = savedRequest;
      this.config = savedConfig;

      const itemInsights = itemRounds.flatMap(r => r.insights);
      const summary = itemInsights.length > 0
        ? itemInsights[0].soWhat
        : "研究完成，未发现显著新洞察";

      this.onProgress?.({
        type: "deep_dive_item_done",
        itemId: item.id,
        title: item.title,
        summary,
        index: i,
        total: selectedItems.length,
      });

      console.log(`  ✅ 完成, ${itemInsights.length} 条新洞察`);
    }

    this._allRounds.push(...deepDiveRounds);

    this.onProgress?.({
      type: "deep_dive_phase_done",
      totalItems: selectedItems.length,
    });

    console.log(`\n✅ 深入研究阶段完成\n`);
    return deepDiveRounds;
  }

  /**
   * 阶段三：报告生成阶段 — 基于所有搜索结果生成最终报告
   */
  async runReportPhase(): Promise<ResearchReport> {
    console.log("\n📝 正在生成研究报告...\n");

    this.onProgress?.({ type: "report_generating" });

    const report = await generateReport(this.request, this._allRounds);

    if (this.outputDir) {
      await this._saveReport(report, this._allRounds);
    }

    this.onProgress?.({
      type: "report_ready",
      taskId: this.outputDir.split("/").pop() || "",
    });

    console.log("✅ 研究报告生成完成\n");
    return report;
  }

  /**
   * 将搜索轮次中的 Insight 转换为 SearchResultItem（供前端展示）
   */
  private _insightsToSearchResultItems(rounds: SearchRound[]): SearchResultItem[] {
    const items: SearchResultItem[] = [];
    let idx = 0;

    for (const round of rounds) {
      for (const insight of round.insights) {
        idx++;
        items.push({
          id: `sr-${idx}`,
          title: insight.source.title,
          url: insight.source.url,
          snippet: insight.source.snippet,
          sourceName: insight.source.sourceName,
          searchedAt: insight.source.searchedAt,
          dimension: insight.source.query?.dimension || "通用",
          relevanceScore: insight.relevanceScore,
          recommended: insight.relevanceScore >= 8,
          soWhat: insight.soWhat,
          keyFacts: insight.keyFacts,
        });
      }
    }

    // 按相关性降序排列
    items.sort((a, b) => b.relevanceScore - a.relevanceScore);
    return items;
  }

  /**
   * 启动持续研究循环（向后兼容 CLI 模式）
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

      // ── Step 4: 内容深读（Content Fetch）──
      if (filteredResults.length > 0) {
        await this._checkPaused();
        if (this._stopped) break;

        console.log("  📖 正在深读高分搜索结果原文...");
        this.onProgress?.({ type: "content_fetch_start", total: Math.min(filteredResults.length, 10) });

        const fetchStats = await fetchContents(filteredResults, {
          maxFetchCount: 10,
          timeoutMs: 15000,
          concurrency: 3,
          onProgress: (done, total, url) => {
            const shortUrl = url.substring(0, 60);
            process.stdout.write(`\r  📖 [${done}/${total}] ${shortUrl.padEnd(60)}`);
            this.onProgress?.({ type: "content_fetch_progress", completed: done, total, url });
          },
        });

        console.log(`\n  ✅ 内容深读完成：成功 ${fetchStats.successCount} 条，失败 ${fetchStats.failedCount} 条\n`);
        this.onProgress?.({
          type: "content_fetch_done",
          fetched: fetchStats.successCount,
          failed: fetchStats.failedCount,
        });
      }

      // ── Step 5: 深度分析结果 ──
      if (filteredResults.length > 0) {
        await this._checkPaused();
        if (this._stopped) break;

        console.log("  🧠 正在深度分析搜索结果（含全文内容）...");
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
