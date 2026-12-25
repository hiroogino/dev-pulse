#!/usr/bin/env node
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(cmd, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: options.cwd ?? ROOT,
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d;
    });
    child.stderr.on("data", (d) => {
      stderr += d;
    });
    child.on("exit", (code) => resolve({ code, stdout, stderr }));
  });
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function article(overrides) {
  return {
    id: "pub-frontend-1",
    pillar: "frontend",
    subcategoryId: "react-next-vue",
    title: "公開記事タイトルAAA",
    summary: "公開情報に書かれていた事実です。",
    tips: ["検証環境で試す"],
    sources: [{ url: "https://example.com/public-article", author: "Example", label: "引用元" }],
    featured: true,
    status: "published",
    ...overrides,
  };
}

async function writeIssue(dir, issue) {
  await mkdir(path.join(dir, "data", "issues"), { recursive: true });
  await writeFile(path.join(dir, "data", "issues", `${issue.issueDate}.json`), JSON.stringify(issue, null, 2) + "\n");
}

async function main() {
  const work = await mkdtemp(path.join(tmpdir(), "dev-pulse-test-"));
  const results = [];
  const pass = (name) => results.push({ name, ok: true });
  try {
    for (const rel of ["config", "templates", "scripts", "ds", "assets", "site.css", "site.js", "site.webmanifest", "favicon.svg", "ogp.png"]) {
      await cp(path.join(ROOT, rel), path.join(work, rel), { recursive: true });
    }

    let built = await run("node", [path.join(work, "scripts", "build.mjs"), `--root=${work}`]);
    assert(built.code === 0, `empty build failed: ${built.stderr || built.stdout}`);
    const emptyIndex = await readFile(path.join(work, "index.html"), "utf8");
    assert(emptyIndex.includes("第1号準備中"), "empty index should show 第1号準備中");
    assert(emptyIndex.includes("site-frequency-badge"), "hero should show the frequency pill badge");
    assert(emptyIndex.includes("hero-illustration.svg"), "empty top page should include the hero illustration");
    pass("0 published issues still build");

    await writeIssue(work, {
      issueDate: "2026-12-20",
      publishedAt: "2026-12-20T07:30:00+09:00",
      summary: "今日は公開記事を紹介します。",
      status: "published",
      articles: [
        article({}),
        article({
          id: "draft-hidden-1",
          title: "下書き記事タイトルBBB",
          status: "draft",
        }),
        article({
          id: "pub-ai-1",
          pillar: "ai-coding",
          subcategoryId: "claude-cursor-codex",
          title: "公開AI記事CCC",
        }),
      ],
    });
    await writeIssue(work, {
      issueDate: "2026-12-21",
      publishedAt: "2026-12-21T07:30:00+09:00",
      summary: "下書き号です。",
      status: "draft",
      articles: [article({ id: "draft-issue-article", title: "下書き号の記事DDD" })],
    });

    built = await run("node", [path.join(work, "scripts", "build.mjs"), `--root=${work}`]);
    assert(built.code === 0, `fixture build failed: ${built.stderr || built.stdout}`);

    const indexHtml = await readFile(path.join(work, "index.html"), "utf8");
    const issueHtml = await readFile(path.join(work, "issues", "2026-12-20.html"), "utf8");
    const articlesHtml = await readFile(path.join(work, "articles.html"), "utf8");
    const bookmarksHtml = await readFile(path.join(work, "bookmarks.html"), "utf8");
    const archiveHtml = await readFile(path.join(work, "archive.html"), "utf8");
    const about = await readFile(path.join(work, "about.html"), "utf8");
    const feed = await readFile(path.join(work, "feed.xml"), "utf8");

    assert(indexHtml.includes("公開記事タイトルAAA"), "published article missing from index");
    assert(indexHtml.includes("公開AI記事CCC"), "second published article missing");
    assert(!indexHtml.includes("下書き記事タイトルBBB"), "draft article leaked to index");
    assert(!indexHtml.includes("下書き号の記事DDD"), "draft issue leaked to index");
    assert(indexHtml.includes("site-frequency-badge"), "top page should keep the frequency pill badge");
    assert(!issueHtml.includes("site-frequency-badge"), "issue page should not show the frequency pill badge");
    assert(indexHtml.includes("hero-illustration.svg"), "top page should include the hero illustration");
    assert(!issueHtml.includes("hero-illustration"), "issue page should not include the hero illustration");
    assert(!articlesHtml.includes("hero-illustration"), "articles page should not include the hero illustration");
    assert(!bookmarksHtml.includes("hero-illustration"), "bookmarks page should not include the hero illustration");
    assert(!archiveHtml.includes("hero-illustration"), "archive page should not include the hero illustration");
    assert(!about.includes("hero-illustration"), "about page should not include the hero illustration");
    assert(indexHtml.includes('role="tablist"'), "tablist missing");
    assert(issueHtml.includes("実用Tips"), "tips missing from issue page");
    assert(issueHtml.includes("Xでシェアする"), "X share button missing");
    assert(issueHtml.includes("site-share-btn--ink"), "dark navy share button missing");
    assert(!/(^|[^0-9A-Fa-f])#0?1(?![0-9A-Fa-f])/.test(issueHtml.replace(/#[0-9A-Fa-f]{3,8}/g, "")), "sequential numbering should not appear");
    assert(feed.includes("https://hiroogino.github.io/dev-pulse/issues/2026-12-20.html"), "feed link missing");
    assert(articlesHtml.includes("すべて (2)"), "articles page should list published counts");
    assert(articlesHtml.includes("data-articles-search"), "articles search form missing");
    assert(bookmarksHtml.includes("お気に入り"), "bookmarks page heading missing");
    const beacon = "https://static.cloudflareinsights.com/beacon.min.js";
    assert(indexHtml.includes(beacon) && issueHtml.includes(beacon) && articlesHtml.includes(beacon), "Cloudflare beacon missing");
    pass("published/draft filtering and pages");

    const checked = await run("node", [path.join(work, "scripts", "check.mjs"), `--root=${work}`, "--offline"]);
    assert(checked.code === 0, `check failed: ${checked.stdout}\n${checked.stderr}`);
    pass("check passes on published fixtures");

    assert(!about.includes("config/"), "about.html must not mention internal paths");
    assert(about.includes("Written with Grok"), "about.html should mention Written with Grok");
    assert(about.includes("hiroZkZk"), "about.html should mention operator");
    pass("about page public copy");

    console.log(results.map((r) => `OK  ${r.name}`).join("\n"));
    console.log(`\n${results.length} tests passed`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
