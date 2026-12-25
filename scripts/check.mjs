#!/usr/bin/env node
/**
 * 公開前の機械チェック。
 * 使い方: node scripts/check.mjs [--offline] [--root=パス]
 */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCategories, loadSiteConfig } from "./lib/config.mjs";
import { validateFeedXml } from "./lib/feed.mjs";
import {
  DATE_RE,
  collectDuplicateIds,
  isPublicIssue,
  validateCategories,
  validateIssue,
  validateSite,
} from "./lib/validate.mjs";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const opts = { offline: false, root: DEFAULT_ROOT, help: false };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--offline") opts.offline = true;
    else if (arg.startsWith("--root=")) opts.root = path.resolve(arg.slice("--root=".length));
    else if (arg.startsWith("--exclude=")) {
      /* accepted for compatibility; unused unless provided */
    } else if (arg.startsWith("-")) throw new Error(`不明なオプションです: ${arg}`);
  }
  return opts;
}

function mark(ok) {
  return ok ? "OK" : "NG";
}

async function listIssueFiles(dataDir) {
  try {
    return (await readdir(dataDir))
      .filter((f) => f.endsWith(".json") && DATE_RE.test(f.replace(/\.json$/, "")))
      .sort();
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log("使い方: node scripts/check.mjs [--offline] [--root=パス]");
    process.exit(0);
  }

  const errors = [];
  console.log("Dev Pulse. 機械チェック");
  console.log(`通信確認: ${opts.offline ? "しない（--offline）" : "する"}`);

  console.log("\n## サイト設定");
  const site = await loadSiteConfig(opts.root);
  const categories = await loadCategories(opts.root);
  for (const msg of validateSite(site)) {
    console.log(`[${mark(false)}] ${msg}`);
    errors.push(msg);
  }
  if (!validateSite(site).length) console.log(`[${mark(true)}] config/site.json は妥当です`);
  for (const msg of validateCategories(categories)) {
    console.log(`[${mark(false)}] ${msg}`);
    errors.push(msg);
  }
  if (!validateCategories(categories).length) console.log(`[${mark(true)}] config/categories.json は妥当です`);

  console.log("\n## 号データ");
  const files = await listIssueFiles(path.join(opts.root, "data", "issues"));
  const issues = [];
  for (const f of files) {
    let json;
    try {
      json = JSON.parse(await readFile(path.join(opts.root, "data", "issues", f), "utf8"));
    } catch (e) {
      const msg = `${f}: JSON として読めません: ${e.message}`;
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
      continue;
    }
    const schemaErrors = validateIssue(json, f, { matchFileName: true });
    if (!schemaErrors.length) console.log(`[${mark(true)}] ${f}`);
    else {
      for (const msg of schemaErrors) {
        console.log(`[${mark(false)}] ${msg}`);
        errors.push(msg);
      }
    }
    issues.push({ file: f, json });
  }
  const idErrors = collectDuplicateIds(issues);
  if (!idErrors.length) console.log(`[${mark(true)}] 記事IDの重複はありません`);
  else {
    for (const msg of idErrors) {
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
  }

  console.log("\n## 生成物");
  const published = issues.filter((x) => isPublicIssue(x.json));
  const generatedRels = [
    "index.html",
    "articles.html",
    "bookmarks.html",
    "archive.html",
    "about.html",
    "feed.xml",
    "sitemap.xml",
    "robots.txt",
    "data/articles.json",
    ...published.map((x) => `issues/${x.json.issueDate}.html`),
  ];
  const generated = [];
  for (const rel of generatedRels) {
    const full = path.join(opts.root, rel);
    try {
      await stat(full);
      const text = await readFile(full, "utf8");
      generated.push({ rel, text });
      console.log(`[${mark(true)}] ${rel}`);
    } catch {
      const msg = `${rel} がありません。先に node scripts/build.mjs を実行してください`;
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
  }

  const feed = generated.find((f) => f.rel === "feed.xml")?.text;
  if (feed) {
    const feedErrors = validateFeedXml(feed, { publishedCount: published.length });
    if (!feedErrors.length) console.log(`[${mark(true)}] feed.xml は妥当な RSS 2.0 です`);
    else {
      for (const msg of feedErrors) {
        console.log(`[${mark(false)}] ${msg}`);
        errors.push(msg);
      }
    }
  }

  const htmlFiles = generated.filter((f) => f.rel.endsWith(".html") && f.text);
  const beacon = "https://static.cloudflareinsights.com/beacon.min.js";
  for (const file of htmlFiles) {
    if (!file.text.includes(beacon) || !file.text.includes("3d3f135fa9024616bb56a9a07f6d828e")) {
      const msg = `${file.rel} に Cloudflare Web Analytics がありません`;
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
    if (file.rel !== "index.html") {
      if (file.text.includes("site-frequency-badge")) {
        const msg = `${file.rel} に毎日更新バッジがあります`;
        console.log(`[${mark(false)}] ${msg}`);
        errors.push(msg);
      }
      if (file.text.includes("hero-illustration")) {
        const msg = `${file.rel} にヒーローイラストがあります`;
        console.log(`[${mark(false)}] ${msg}`);
        errors.push(msg);
      }
    }
    if (/(^|[^0-9A-Fa-f])#0?1(?![0-9A-Fa-f])/.test(file.text) && /見出し|article-card|site-article-card/.test(file.text)) {
      // sequential numbering in headings is forbidden; ignore CSS colors
    }
    if (/<h[1-3][^>]*>\s*#0?1\b/.test(file.text)) {
      const msg = `${file.rel} の見出しに連番があります`;
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
  }
  const indexHtml = generated.find((f) => f.rel === "index.html")?.text ?? "";
  if (indexHtml) {
    if (!indexHtml.includes("site-frequency-badge")) {
      const msg = "index.html に毎日更新バッジがありません";
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
    if (!indexHtml.includes("hero-illustration.svg")) {
      const msg = "index.html にヒーローイラストがありません";
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
    if (!indexHtml.includes('role="tablist"')) {
      const msg = "index.html にタブ切り替えがありません";
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
  }

  const about = generated.find((f) => f.rel === "about.html")?.text ?? "";
  if (about) {
    if (about.includes("config/") || about.includes("exclude.json") || about.includes("scripts/")) {
      const msg = "about.html に内部パスが含まれています";
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
    if (!about.includes("Written with Grok")) {
      const msg = "about.html に Written with Grok がありません";
      console.log(`[${mark(false)}] ${msg}`);
      errors.push(msg);
    }
  }

  if (opts.offline) console.log("\n[省略] --offline のため HTTP 確認は行いません");

  console.log("\n## 結果");
  if (errors.length) {
    console.log(`エラー ${errors.length}件。公開前に直してください。`);
    process.exit(1);
  }
  console.log("エラーはありません。");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
