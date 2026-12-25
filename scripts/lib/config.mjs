import { readFile } from "node:fs/promises";
import path from "node:path";

export const SITE_FIELDS = [
  "name",
  "tagline",
  "description",
  "frequency",
  "operatorName",
  "operatorHandle",
  "operatorUrl",
  "copyright",
  "baseUrl",
  "xShareText",
  "ogImageAlt",
];

export const EXPECTED_SITE = {
  name: "Dev Pulse.",
  tagline: "技術の進化と、開発の変化を追う。",
  description: "フロントエンドとAIコーディング。2つの視点からWeb開発の現在と未来を読み解く日刊メディア。",
  frequency: "毎日更新",
  operatorName: "hiroZkZk",
  operatorHandle: "@hiroHTMLCSSzkzk",
  operatorUrl: "https://x.com/hiroHTMLCSSzkzk",
  copyright: "© 2026 hiroZkZk",
  baseUrl: "https://hiroogino.github.io/dev-pulse/",
};

export const EXPECTED_PILLARS = [
  { id: "frontend", nameEn: "Frontend Trends" },
  { id: "ai-coding", nameEn: "AI Coding Trends" },
];

export const EXPECTED_SUBCATEGORIES = [
  { id: "react-next-vue", pillarId: "frontend", name: "React・Next.js・Vue" },
  { id: "html-css-js", pillarId: "frontend", name: "HTML・CSS・JavaScript" },
  { id: "typescript", pillarId: "frontend", name: "TypeScript" },
  { id: "ui-ux-ds", pillarId: "frontend", name: "UI/UX・デザインシステム" },
  { id: "web-standards-browser", pillarId: "frontend", name: "Web標準・ブラウザ動向" },
  { id: "dev-tools-libraries", pillarId: "frontend", name: "開発ツール・ライブラリ" },
  { id: "claude-cursor-codex", pillarId: "ai-coding", name: "Claude Code・Cursor・Codex" },
  { id: "ai-coding-agents", pillarId: "ai-coding", name: "AIコーディングエージェント" },
  { id: "vibe-coding", pillarId: "ai-coding", name: "バイブコーディング" },
  { id: "mcp-harness", pillarId: "ai-coding", name: "MCP・ハーネスエンジニアリング" },
  { id: "ai-driven-dev", pillarId: "ai-coding", name: "AI駆動開発" },
  { id: "workflow-qa", pillarId: "ai-coding", name: "開発ワークフロー・QA" },
];

export async function loadJson(filePath) {
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw);
}

export async function loadSiteConfig(root) {
  return loadJson(path.join(root, "config", "site.json"));
}

export async function loadCategories(root) {
  return loadJson(path.join(root, "config", "categories.json"));
}

export function originFromBaseUrl(baseUrl) {
  return String(baseUrl).replace(/\/$/, "");
}

export function absUrl(site, pathname) {
  const origin = originFromBaseUrl(site.baseUrl);
  if (!pathname || pathname === "/") return `${origin}/`;
  const pathName = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${origin}${pathName}`;
}
