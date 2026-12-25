#!/usr/bin/env node
/**
 * data/issues/YYYY-MM-DD.json を検証し、静的 HTML を生成する。
 * 使い方: node scripts/build.mjs [--root=パス]
 */
import { readdir, readFile, writeFile, mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCategories, loadSiteConfig } from "./lib/config.mjs";
import { renderFeed } from "./lib/feed.mjs";
import {
  buildArticlesIndex,
  renderAboutPage,
  renderArchivePage,
  renderArticlesPage,
  renderBookmarksPage,
  renderIndexPage,
  renderIssuePage,
  renderRobots,
  renderSitemap,
} from "./lib/pages.mjs";
import {
  DATE_RE,
  collectDuplicateIds,
  isPublicIssue,
  publishedArticles,
  validateCategories,
  validateIssue,
  validateSite,
} from "./lib/validate.mjs";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseRoot(argv) {
  let root = DEFAULT_ROOT;
  for (const arg of argv) {
    if (arg.startsWith("--root=")) root = path.resolve(arg.slice("--root=".length));
    else throw new Error(`不明なオプションです: ${arg}`);
  }
  return root;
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

async function removeStaleIssuePages(issuesDir, keepDates) {
  let entries = [];
  try {
    entries = await readdir(issuesDir);
  } catch (e) {
    if (e.code === "ENOENT") return;
    throw e;
  }
  for (const name of entries) {
    const date = name.replace(/\.html$/, "");
    if (!name.endsWith(".html") || !DATE_RE.test(date) || keepDates.has(date)) continue;
    await rm(path.join(issuesDir, name), { force: true });
  }
}

async function main() {
  const root = parseRoot(process.argv.slice(2));
  const dataDir = path.join(root, "data", "issues");
  const aboutTemplate = path.join(root, "templates", "about-main.html");

  const site = await loadSiteConfig(root);
  const categories = await loadCategories(root);
  const configErrors = [...validateSite(site), ...validateCategories(categories)];
  if (configErrors.length) {
    console.error("設定エラー:\n" + configErrors.map((e) => "  - " + e).join("\n"));
    process.exit(1);
  }

  await mkdir(dataDir, { recursive: true });
  const files = await listIssueFiles(dataDir);
  const issues = [];
  const errors = [];
  for (const f of files) {
    let json;
    try {
      json = JSON.parse(await readFile(path.join(dataDir, f), "utf8"));
    } catch (e) {
      errors.push(`${f}: JSON として読めません: ${e.message}`);
      continue;
    }
    errors.push(...validateIssue(json, f, { matchFileName: true }));
    issues.push({ file: f, json });
  }
  errors.push(...collectDuplicateIds(issues));
  if (errors.length) {
    console.error("検証エラー:\n" + errors.map((e) => "  - " + e).join("\n"));
    process.exit(1);
  }

  issues.sort((a, b) => String(a.json.issueDate).localeCompare(String(b.json.issueDate)));
  const published = issues.filter((x) => isPublicIssue(x.json));
  const latestDate = published.at(-1)?.json.issueDate ?? new Date().toISOString().slice(0, 10);

  const index = {
    site_name: site.name,
    updated: published.at(-1)?.json.issueDate ?? null,
    issues: [...published].reverse().map((x) => ({
      issueDate: x.json.issueDate,
      file: `issues/${x.file}`,
      article_count: publishedArticles(x.json).length,
      pillars: [...new Set(publishedArticles(x.json).map((a) => a.pillar))],
    })),
  };
  await mkdir(path.join(root, "data"), { recursive: true });
  await writeFile(path.join(root, "data", "index.json"), JSON.stringify(index, null, 2) + "\n", "utf8");
  await writeFile(path.join(root, "data", "articles.json"), JSON.stringify(buildArticlesIndex(site, categories, issues), null, 2) + "\n", "utf8");

  let aboutMain = await readFile(aboutTemplate, "utf8");
  if (site.contactFormUrl) {
    aboutMain = aboutMain.replace(
      "{{CONTACT}}",
      `<p><a class="ods-link" href="${site.contactFormUrl}" target="_blank" rel="noopener noreferrer">お問い合わせフォーム（Google フォーム）</a></p>`
    );
  } else {
    aboutMain = aboutMain.replace(
      "{{CONTACT}}",
      `<p>専用の Google フォームは準備中です。公開後、この欄にフォームへのリンクを掲載します。</p>`
    );
  }

  await writeFile(path.join(root, "index.html"), renderIndexPage(site, categories, issues), "utf8");
  await writeFile(path.join(root, "articles.html"), renderArticlesPage(site, categories, issues), "utf8");
  await writeFile(path.join(root, "bookmarks.html"), renderBookmarksPage(site, latestDate), "utf8");
  await writeFile(path.join(root, "archive.html"), renderArchivePage(site, issues), "utf8");
  await writeFile(path.join(root, "about.html"), renderAboutPage(site, aboutMain, latestDate), "utf8");

  const issuesDir = path.join(root, "issues");
  await mkdir(issuesDir, { recursive: true });
  const keepDates = new Set(published.map((x) => x.json.issueDate));
  for (const x of published) {
    await writeFile(path.join(issuesDir, `${x.json.issueDate}.html`), renderIssuePage(site, categories, x, issues), "utf8");
  }
  await removeStaleIssuePages(issuesDir, keepDates);

  await writeFile(path.join(root, "feed.xml"), renderFeed(site, issues), "utf8");
  await writeFile(path.join(root, "sitemap.xml"), renderSitemap(site, issues, latestDate), "utf8");
  await writeFile(path.join(root, "robots.txt"), renderRobots(site), "utf8");

  console.log(
    `OK: 公開 ${published.length} 号 / 静的HTML・data/articles.json・feed.xml・sitemap.xml・robots.txt を更新しました` +
      (published.length ? `（最新: ${latestDate}）` : "（第1号準備中）")
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
