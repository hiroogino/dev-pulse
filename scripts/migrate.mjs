#!/usr/bin/env node
/**
 * source/posts/YYYY-MM-DD.md を data/issues/YYYY-MM-DD.json へ変換する。
 * 使い方: node scripts/migrate.mjs
 */
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const FRONTEND_SUBS = [
  { id: "react-next-vue", re: /react|next\.?js|vue|svelte|remix|astro|nuxt|react native|rsc\b/i },
  { id: "html-css-js", re: /html|css|javascript|tailwind|dom\b|flex|grid|gap decorations/i },
  { id: "typescript", re: /typescript|\btsc\b|tsrs|型チェック|型除去/i },
  { id: "ui-ux-ds", re: /ui\/ux|デザインシステム|アクセシビリティ|axe-core|shadcn|コントラスト|aria-/i },
  { id: "web-standards-browser", re: /chrome|firefox|safari|ブラウザ|web標準|headingoffset|:playing|css wrapped|@supports/i },
  { id: "dev-tools-libraries", re: /vite|bun|node\.?js|prisma|git\b|webpack|rspack|rstest|oxlint|oxc|parcel|ライブラリ|cli\b/i },
];

const AI_SUBS = [
  { id: "vibe-coding", re: /バイブコーディング|vibe coding/i },
  { id: "mcp-harness", re: /\bmcp\b|ハーネス|harness/i },
  { id: "claude-cursor-codex", re: /claude code|cursor|codex|grok build|claude\.md|agents\.md/i },
  { id: "ai-coding-agents", re: /copilot|devin|windsurf|cline|エージェント|coding agent|grok bot/i },
  { id: "ai-driven-dev", re: /ai駆動|仕様駆動|aiに.{0,8}書|aiコーディング|aiレビュー|aiに実装/i },
  { id: "workflow-qa", re: /テスト|qa\b|レビュー|e2e|lint|ci\b|ワークフロー|検証/i },
];

function normalizeTitle(title) {
  return String(title)
    .replace(/^\d+\.\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function slugId(date, title) {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const hash = createHash("sha1").update(`${date}:${title}`).digest("hex").slice(0, 8);
  return ascii ? `${date}-${ascii}-${hash}` : `${date}-${hash}`;
}

function parseMarkdownLinks(text) {
  const links = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let m;
  while ((m = re.exec(text))) {
    links.push({ label: m[1], url: m[2] });
  }
  return links;
}

function parseSources(block) {
  const sources = [];
  const seen = new Set();
  const add = (src) => {
    if (!src?.url || seen.has(src.url)) return;
    seen.add(src.url);
    sources.push(src);
  };

  const lines = block.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^引用元[:：]/.test(trimmed)) {
      const lang = /（日本語）|\(日本語\)/.test(trimmed) ? "ja" : /（英語）|\(英語\)/.test(trimmed) ? "en" : "";
      for (const link of parseMarkdownLinks(trimmed.split(/補足[:：]/)[0])) {
        add({
          url: link.url,
          author: link.label.replace(/^@/, "@"),
          label: "引用元",
          lang,
        });
      }
      const extra = trimmed.split(/補足[:：]/)[1];
      if (extra) {
        for (const link of parseMarkdownLinks(extra)) {
          add({ url: link.url, author: link.label, label: "補足", lang: "" });
        }
      }
    } else if (/^補足[:：]/.test(trimmed)) {
      for (const link of parseMarkdownLinks(trimmed)) {
        add({ url: link.url, author: link.label, label: "補足", lang: "" });
      }
    } else if (/^関連[:：]/.test(trimmed)) {
      for (const link of parseMarkdownLinks(trimmed)) {
        add({ url: link.url, author: link.label, label: "関連", lang: "" });
      }
    } else if (/^<(https?:\/\/[^>]+)>$/.test(trimmed)) {
      const url = trimmed.slice(1, -1);
      if (!seen.has(url)) {
        add({ url, author: "", label: "引用元", lang: "" });
      }
    }
  }
  return sources;
}

function parseTips(block) {
  const tips = [];
  const lines = block.split("\n");
  let inTips = false;
  let buffer = [];
  const flushBuffer = () => {
    const text = buffer.join(" ").replace(/\s+/g, " ").trim();
    if (text) tips.push(text);
    buffer = [];
  };
  for (const line of lines) {
    if (/^\*\*実用Tips[:：]?\*\*/.test(line.trim()) || /^\*\*実用Tips[:：]/.test(line.trim())) {
      inTips = true;
      const rest = line.replace(/^\*\*実用Tips[:：]?\*\*\s*/, "").replace(/^\*\*実用Tips[:：]\*\*\s*/, "").trim();
      if (rest) buffer.push(rest);
      continue;
    }
    if (!inTips) continue;
    if (/^引用元[:：]/.test(line.trim()) || /^関連[:：]/.test(line.trim()) || /^補足[:：]/.test(line.trim()) || /^</.test(line.trim())) {
      flushBuffer();
      inTips = false;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      flushBuffer();
      buffer.push(line.replace(/^\s*[-*]\s+/, "").trim());
      flushBuffer();
      continue;
    }
    if (line.trim()) buffer.push(line.trim());
    else flushBuffer();
  }
  flushBuffer();
  return tips;
}

function parseSummary(block) {
  const lines = [];
  for (const line of block.split("\n")) {
    const t = line.trim();
    if (!t) {
      if (lines.length) break;
      continue;
    }
    if (/^\*\*実用Tips/.test(t) || /^引用元[:：]/.test(t) || /^関連[:：]/.test(t) || /^補足[:：]/.test(t) || /^</.test(t)) break;
    lines.push(t);
  }
  return lines.join("").replace(/\s+/g, " ").trim() || lines.join(" ").trim();
}

function parseIssueMarkdown(markdown, date) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let period = "";
  const periodMatch = markdown.match(/\*対象期間：([^*]+)\*/);
  if (periodMatch) period = periodMatch[1].trim();

  const sections = [];
  let currentSection = null;
  let currentItem = null;

  const flushItem = () => {
    if (currentItem && currentSection) {
      currentSection.items.push(currentItem);
    }
    currentItem = null;
  };
  const flushSection = () => {
    flushItem();
    if (currentSection) sections.push(currentSection);
    currentSection = null;
  };

  for (const line of lines) {
    if (line.startsWith("## ")) {
      flushSection();
      currentSection = { name: line.slice(3).trim(), items: [] };
      continue;
    }
    if (line.startsWith("### ") && currentSection) {
      flushItem();
      currentItem = { title: normalizeTitle(line.slice(4)), body: [] };
      continue;
    }
    if (currentItem) currentItem.body.push(line);
  }
  flushSection();

  const byTitle = new Map();
  for (const section of sections) {
    if (section.name === "今日のトップ3") continue;
    for (const item of section.items) {
      const body = item.body.join("\n");
      const article = {
        title: item.title,
        summary: parseSummary(body),
        tips: parseTips(body),
        sources: parseSources(body),
        section: section.name,
        featured: false,
      };
      byTitle.set(item.title, article);
    }
  }

  const top = sections.find((s) => s.name === "今日のトップ3");
  if (top) {
    for (const item of top.items) {
      const existing = byTitle.get(item.title);
      if (existing) {
        existing.featured = true;
        const extra = parseSources(item.body.join("\n"));
        const seen = new Set(existing.sources.map((s) => s.url));
        for (const src of extra) {
          if (!seen.has(src.url)) existing.sources.push(src);
        }
        if (!existing.summary) existing.summary = parseSummary(item.body.join("\n"));
        if (!existing.tips.length) existing.tips = parseTips(item.body.join("\n"));
      } else {
        const body = item.body.join("\n");
        byTitle.set(item.title, {
          title: item.title,
          summary: parseSummary(body),
          tips: parseTips(body),
          sources: parseSources(body),
          section: "今日のトップ3",
          featured: true,
        });
      }
    }
  }

  return { date, period, articles: [...byTitle.values()] };
}

function scoreSubs(title, text, rules) {
  for (const rule of rules) {
    if (new RegExp(rule.re.source, "i").test(title)) return rule.id;
  }
  let best = rules[rules.length - 1].id;
  let bestScore = 0;
  for (const rule of rules) {
    const textHits = text.match(new RegExp(rule.re.source, "gi"));
    const score = textHits ? textHits.length : 0;
    if (score > bestScore) {
      bestScore = score;
      best = rule.id;
    }
  }
  return best;
}

function classify(article) {
  const text = `${article.title}\n${article.summary}\n${(article.tips || []).join("\n")}`;
  const title = article.title;
  let pillar = "frontend";
  if (article.section === "AIコーディングツール") pillar = "ai-coding";
  else if (article.section === "Web開発トレンド") pillar = "frontend";
  else {
    const aiHit = /claude code|cursor|codex|copilot|mcp|エージェント|grok build|devin|windsurf|cline|バイブ|ai駆動|claude\.md/i.test(text);
    const feHit = /react|next\.js|vue|svelte|css|html|typescript|chrome|firefox|vite|astro|remix/i.test(text);
    pillar = aiHit && !feHit ? "ai-coding" : aiHit && /claude code|copilot|codex|cursor|mcp|エージェント/i.test(article.title) ? "ai-coding" : feHit ? "frontend" : "ai-coding";
  }
  const subcategoryId = pillar === "frontend" ? scoreSubs(title, text, FRONTEND_SUBS) : scoreSubs(title, text, AI_SUBS);
  return { pillar, subcategoryId };
}

function shortTitle(title) {
  return String(title).split(/[：:]/)[0].replace(/【[^】]+】/g, "").trim();
}

function buildSummary(articles) {
  const featured = articles.filter((a) => a.featured);
  const fe = featured.filter((a) => a.pillar === "frontend").map((a) => shortTitle(a.title));
  const ai = featured.filter((a) => a.pillar === "ai-coding").map((a) => shortTitle(a.title));
  const feFallback = articles.filter((a) => a.pillar === "frontend").slice(0, 2).map((a) => shortTitle(a.title));
  const aiFallback = articles.filter((a) => a.pillar === "ai-coding").slice(0, 2).map((a) => shortTitle(a.title));
  const wrap = (items) => items.slice(0, 2).map((t) => `「${t}」`).join("");
  const feText = wrap(fe.length ? fe : feFallback);
  const aiText = wrap(ai.length ? ai : aiFallback);
  return `今日は、${feText}を Frontend Trends で取り上げます。AI Coding Trends では、${aiText}を紹介します。`;
}

async function main() {
  const srcDir = path.join(ROOT, "source", "posts");
  const outDir = path.join(ROOT, "data", "issues");
  await mkdir(outDir, { recursive: true });
  const files = (await readdir(srcDir)).filter((f) => f.endsWith(".md") && DATE_RE.test(f.replace(/\.md$/, ""))).sort();
  let total = 0;
  const counts = { frontend: 0, "ai-coding": 0 };
  for (const [index, file] of files.entries()) {
    const date = file.replace(/\.md$/, "");
    const md = await readFile(path.join(srcDir, file), "utf8");
    const parsed = parseIssueMarkdown(md, date);
    const articles = parsed.articles.map((item) => {
      const { pillar, subcategoryId } = classify(item);
      counts[pillar] += 1;
      return {
        id: slugId(date, item.title),
        pillar,
        subcategoryId,
        title: item.title,
        summary: item.summary,
        tips: item.tips,
        sources: item.sources,
        featured: item.featured,
        originalSection: item.section,
        status: "published",
      };
    });
    total += articles.length;
    const issue = {
      issueDate: date,
      issueNumber: index + 1,
      publishedAt: `${date}T07:30:00+09:00`,
      period: parsed.period,
      summary: buildSummary(articles),
      status: "published",
      articles,
    };
    await writeFile(path.join(outDir, `${date}.json`), JSON.stringify(issue, null, 2) + "\n", "utf8");
    console.log(`${date}: ${articles.length} articles (featured ${articles.filter((a) => a.featured).length})`);
  }
  console.log(`Migrated ${files.length} issues / ${total} articles (frontend ${counts.frontend}, ai-coding ${counts["ai-coding"]})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
