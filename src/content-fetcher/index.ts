/**
 * Content Fetcher — 内容深读模块
 *
 * 在 Search → Filter 之后、Analyze 之前的新阶段。
 * 对筛选后的高质量搜索结果，访问原始 URL 获取全文内容，
 * 提取图片 URL、视频链接等多媒体资源。
 *
 * 这是从"snippet 级浅读"到"全文级深读"的关键升级。
 *
 * 流水线位置：
 *   Decompose → Search → Filter → **Content Fetch** → Deep Analyze → Report
 */

import type { SearchResult } from "../core/types";

/** Content Fetch 配置 */
export interface ContentFetchOptions {
  /** 最多抓取多少条结果的全文（避免太慢） */
  maxFetchCount?: number;
  /** 单个 URL 抓取超时（毫秒） */
  timeoutMs?: number;
  /** 并发抓取数 */
  concurrency?: number;
  /** 进度回调 */
  onProgress?: (completed: number, total: number, url: string) => void;
}

const DEFAULT_OPTIONS: Required<Omit<ContentFetchOptions, "onProgress">> = {
  maxFetchCount: 10,
  timeoutMs: 15000,
  concurrency: 3,
};

/** Content Fetch 结果统计 */
export interface ContentFetchStats {
  /** 尝试抓取的总数 */
  totalAttempted: number;
  /** 成功抓取数 */
  successCount: number;
  /** 失败数 */
  failedCount: number;
  /** 跳过数（URL 为空或已有 fullContent） */
  skippedCount: number;
}

/**
 * 对搜索结果列表执行内容深读
 * 
 * 会修改传入的 SearchResult 对象，填充 fullContent、images、videos 字段
 * 返回统计信息
 */
export async function fetchContents(
  results: SearchResult[],
  opts: ContentFetchOptions = {}
): Promise<ContentFetchStats> {
  const maxFetch = opts.maxFetchCount ?? DEFAULT_OPTIONS.maxFetchCount;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_OPTIONS.timeoutMs;
  const concurrency = opts.concurrency ?? DEFAULT_OPTIONS.concurrency;

  const stats: ContentFetchStats = {
    totalAttempted: 0,
    successCount: 0,
    failedCount: 0,
    skippedCount: 0,
  };

  // 筛选需要抓取的结果（有 URL、没有已抓取内容）
  const toFetch = results
    .filter((r) => r.url && !r.fullContent)
    .slice(0, maxFetch);

  stats.skippedCount = results.length - toFetch.length;
  stats.totalAttempted = toFetch.length;

  if (toFetch.length === 0) return stats;

  // 分批并发抓取
  let completed = 0;
  for (let i = 0; i < toFetch.length; i += concurrency) {
    const batch = toFetch.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (result) => {
        try {
          const content = await fetchSingleUrl(result.url, timeoutMs);
          if (content) {
            result.fullContent = content.text;
            result.images = content.images;
            result.videos = content.videos;
            result.fetchedAt = new Date().toISOString();
            stats.successCount++;
          } else {
            stats.failedCount++;
          }
        } catch (e: any) {
          console.error(`  ⚠️  抓取失败 [${result.url}]: ${e.message}`);
          stats.failedCount++;
        } finally {
          completed++;
          opts.onProgress?.(completed, toFetch.length, result.url);
        }
      })
    );
  }

  return stats;
}

/** 单个 URL 的抓取结果 */
interface FetchedContent {
  /** 提取的文本内容（markdown 或纯文本，截断到合理长度） */
  text: string;
  /** 从页面提取的图片 URL */
  images: string[];
  /** 从页面提取的视频 URL（YouTube embed 等） */
  videos: string[];
}

/**
 * 抓取单个 URL 的内容
 */
async function fetchSingleUrl(
  url: string,
  timeoutMs: number
): Promise<FetchedContent | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
    });

    clearTimeout(timer);

    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
      // 非文本内容，跳过
      return null;
    }

    const html = await response.text();
    return extractContent(html, url);
  } catch (e: any) {
    if (e.name === "AbortError") {
      console.error(`  ⏱️  超时: ${url}`);
    }
    return null;
  }
}

/**
 * 从 HTML 中提取内容、图片和视频
 */
function extractContent(html: string, baseUrl: string): FetchedContent {
  // ── 提取图片 URL ──
  const images = extractImages(html, baseUrl);

  // ── 提取视频 URL ──
  const videos = extractVideos(html, baseUrl);

  // ── 提取文本内容 ──
  const text = extractText(html);

  return { text, images, videos };
}

/**
 * 从 HTML 提取图片 URL
 */
function extractImages(html: string, baseUrl: string): string[] {
  const images: string[] = [];
  const seen = new Set<string>();

  // 匹配 <img> 标签的 src
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = imgRegex.exec(html)) !== null) {
    const src = resolveUrl(match[1], baseUrl);
    if (src && isValidImageUrl(src) && !seen.has(src)) {
      seen.add(src);
      images.push(src);
    }
  }

  // 匹配 og:image meta 标签
  const ogImageRegex = /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/gi;
  while ((match = ogImageRegex.exec(html)) !== null) {
    const src = resolveUrl(match[1], baseUrl);
    if (src && !seen.has(src)) {
      seen.add(src);
      images.unshift(src); // og:image 优先
    }
  }

  // 反向匹配 og:image（content 在 property 之前的情况）
  const ogImageRegex2 = /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/gi;
  while ((match = ogImageRegex2.exec(html)) !== null) {
    const src = resolveUrl(match[1], baseUrl);
    if (src && !seen.has(src)) {
      seen.add(src);
      images.unshift(src);
    }
  }

  return images.slice(0, 20); // 最多 20 张
}

/**
 * 从 HTML 提取视频 URL
 */
function extractVideos(html: string, baseUrl: string): string[] {
  const videos: string[] = [];
  const seen = new Set<string>();

  // YouTube iframe embed
  const ytIframeRegex = /(?:src|href)=["']((?:https?:)?\/\/(?:www\.)?youtube\.com\/embed\/[^"']+)["']/gi;
  let match;
  while ((match = ytIframeRegex.exec(html)) !== null) {
    const url = match[1].startsWith("//") ? `https:${match[1]}` : match[1];
    if (!seen.has(url)) {
      seen.add(url);
      videos.push(url);
    }
  }

  // YouTube watch links
  const ytWatchRegex = /(?:href|src)=["'](https?:\/\/(?:www\.)?youtube\.com\/watch\?[^"']+)["']/gi;
  while ((match = ytWatchRegex.exec(html)) !== null) {
    if (!seen.has(match[1])) {
      seen.add(match[1]);
      videos.push(match[1]);
    }
  }

  // YouTube short links
  const ytShortRegex = /(?:href|src)=["'](https?:\/\/youtu\.be\/[^"']+)["']/gi;
  while ((match = ytShortRegex.exec(html)) !== null) {
    if (!seen.has(match[1])) {
      seen.add(match[1]);
      videos.push(match[1]);
    }
  }

  // Vimeo
  const vimeoRegex = /(?:src|href)=["'](https?:\/\/(?:player\.)?vimeo\.com\/(?:video\/)?[^"']+)["']/gi;
  while ((match = vimeoRegex.exec(html)) !== null) {
    if (!seen.has(match[1])) {
      seen.add(match[1]);
      videos.push(match[1]);
    }
  }

  // Bilibili
  const biliRegex = /(?:src|href)=["'](https?:\/\/(?:player\.)?bilibili\.com\/[^"']+)["']/gi;
  while ((match = biliRegex.exec(html)) !== null) {
    if (!seen.has(match[1])) {
      seen.add(match[1]);
      videos.push(match[1]);
    }
  }

  // <video> 标签的 src
  const videoTagRegex = /<video[^>]+src=["']([^"']+)["']/gi;
  while ((match = videoTagRegex.exec(html)) !== null) {
    const src = resolveUrl(match[1], baseUrl);
    if (src && !seen.has(src)) {
      seen.add(src);
      videos.push(src);
    }
  }

  return videos.slice(0, 10); // 最多 10 个
}

/**
 * 从 HTML 提取纯文本内容
 */
function extractText(html: string): string {
  // 移除 script 和 style 标签及其内容
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<header[\s\S]*?<\/header>/gi, "");

  // 将 block 标签转换为换行
  text = text.replace(/<(?:p|div|br|h[1-6]|li|tr|blockquote)[^>]*>/gi, "\n");

  // 移除所有 HTML 标签
  text = text.replace(/<[^>]+>/g, " ");

  // 解码常见 HTML 实体
  text = text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/");

  // 清理多余空白
  text = text
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // 截断到合理长度（~8000 字符，约 4000 token）
  const MAX_LENGTH = 8000;
  if (text.length > MAX_LENGTH) {
    text = text.substring(0, MAX_LENGTH) + "\n\n[... 内容已截断 ...]";
  }

  return text;
}

/**
 * 判断是否是有效的图片 URL
 */
function isValidImageUrl(url: string): boolean {
  // 排除小图标、tracking pixel、data URI
  if (url.startsWith("data:")) return false;
  if (url.includes("1x1") || url.includes("pixel") || url.includes("tracking")) return false;
  if (url.includes("favicon") || url.includes("icon")) return false;
  if (url.includes(".svg") && url.includes("logo")) return false;

  // 保留常见图片格式
  const imageExtensions = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"];
  const hasImageExt = imageExtensions.some((ext) => url.toLowerCase().includes(ext));

  // 也保留图片 CDN 链接（即使没有明显扩展名）
  const imageCDNs = ["images.", "img.", "cdn.", "media.", "static.", "assets."];
  const isFromCDN = imageCDNs.some((cdn) => url.includes(cdn));

  return hasImageExt || isFromCDN;
}

/**
 * 解析相对 URL 为绝对 URL
 */
function resolveUrl(src: string, baseUrl: string): string | null {
  try {
    if (src.startsWith("//")) return `https:${src}`;
    if (src.startsWith("http://") || src.startsWith("https://")) return src;
    if (src.startsWith("/")) {
      const base = new URL(baseUrl);
      return `${base.origin}${src}`;
    }
    return new URL(src, baseUrl).href;
  } catch {
    return null;
  }
}
