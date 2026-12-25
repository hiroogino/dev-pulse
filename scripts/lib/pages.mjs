import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { absUrl } from "./config.mjs";
import { esc } from "./markup.mjs";
import { isPublicIssue, publishedArticles } from "./validate.mjs";
import { isXUrl } from "./links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const BRAND_ICON = `<svg class="ods-header__icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none">
  <rect x="0.75" y="0.75" width="28.5" height="28.5" rx="7.25" fill="#EDA318" stroke="#1E293B" stroke-width="1.5"/>
  <path d="M4.6 16.6H8.6L10.6 13.6L13.2 20.6L16.2 9.6L18.4 16.6H25.4" fill="none" stroke="#1E293B" stroke-width="4.0" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="8"/><path d="M4.6 16.6H8.6L10.6 13.6L13.2 20.6L16.2 9.6L18.4 16.6H25.4" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="8"/>
  <circle cx="23.6" cy="6.6" r="2.3" fill="#D9383A" stroke="#1E293B" stroke-width="1.2"/>
</svg>`;

const EXTERNAL_ICON = `<svg class="ods-icon ods-icon--16" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 5h5v5"></path><path d="M10 14L19 5"></path><path d="M19 13v6H5V5h6"></path></svg>`;
const X_SHARE_ICON = `<svg class="ods-icon ods-icon--16" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path></svg>`;
const BOOKMARK_HEART_ICON = `<svg class="site-bookmark-toggle__icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="site-bookmark-toggle__heart" d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>`;
const BACK_TO_TOP_ICON = `<svg class="site-back-to-top__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>`;

function prefix(depth) {
  return depth === 0 ? "./" : "../".repeat(depth);
}

function issueHref(depth, date) {
  return `${prefix(depth)}issues/${date}.html`;
}

function homeHref(depth) {
  return `${prefix(depth)}index.html`;
}

function aboutHref(depth, hash = "") {
  return `${prefix(depth)}about.html${hash}`;
}

function articlesHref(depth, categoryId = "") {
  const base = `${prefix(depth)}articles.html`;
  if (!categoryId) return base;
  return `${base}?category=${encodeURIComponent(categoryId)}`;
}

function bookmarksHref(depth) {
  return `${prefix(depth)}bookmarks.html`;
}

function archiveHref(depth) {
  return `${prefix(depth)}archive.html`;
}

function feedHref(depth) {
  return `${prefix(depth)}feed.xml`;
}

function articleAnchorHref(depth, date, articleId) {
  return `${issueHref(depth, date)}#article-${articleId}`;
}

function shareOnXHref(site, { text, url } = {}) {
  const via = String(site.operatorHandle || "").replace(/^@/, "");
  const params = new URLSearchParams({
    text: text || site.xShareText,
    url: url || site.baseUrl,
    via,
  });
  return `https://x.com/intent/post?${params.toString()}`;
}

function publicIssues(issuesOldestFirst) {
  return issuesOldestFirst.filter((x) => isPublicIssue(x.json));
}

function pillarMap(categories) {
  return new Map((categories.pillars ?? []).map((p) => [p.id, p]));
}

function subcategoryMap(categories) {
  return new Map((categories.subcategories ?? []).map((c) => [c.id, c]));
}

export function loadCloudflareWebAnalyticsToken(root = ROOT) {
  const analyticsPath = path.join(root, "config", "analytics.json");
  let raw;
  try {
    raw = JSON.parse(readFileSync(analyticsPath, "utf8"));
  } catch (e) {
    if (e && e.code === "ENOENT") return "";
    throw new Error(`config/analytics.json を読めません: ${e.message}`);
  }
  const token = raw?.cloudflareWebAnalytics?.token;
  return typeof token === "string" ? token.trim() : "";
}

function renderCloudflareWebAnalytics() {
  const token = loadCloudflareWebAnalyticsToken();
  if (!token) return "";
  return `<!-- Cloudflare Web Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${token}"}'></script><!-- End Cloudflare Web Analytics -->`;
}

function renderHead({ site, title, description, canonical, depth }) {
  const base = prefix(depth);
  const image = absUrl(site, "/ogp.png");
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  <link rel="alternate" type="application/rss+xml" title="${esc(site.name)}" href="${esc(absUrl(site, "/feed.xml"))}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(site.name)}">
  <meta property="og:locale" content="ja_JP">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(site.ogImageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(image)}">
  <meta name="twitter:image:alt" content="${esc(site.ogImageAlt)}">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#EDA318">
  <link rel="icon" type="image/svg+xml" href="${base}favicon.svg">
  <link rel="icon" type="image/png" href="${base}favicon-32.png" sizes="32x32">
  <link rel="apple-touch-icon" href="${base}apple-touch-icon.png" sizes="180x180">
  <link rel="manifest" href="${base}site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@200;400;500&family=Geist+Mono:wght@400;500&family=IBM+Plex+Sans+JP:wght@400;500;700&family=Noto+Serif+JP:wght@400;700&display=swap">
  <link rel="stylesheet" href="${base}ds/core.css">
  <link rel="stylesheet" href="${base}ds/theme-portfolio.css">
  <link rel="stylesheet" href="${base}ds/type-media.css">
  <link rel="stylesheet" href="${base}ds/components.css">
  <link rel="stylesheet" href="${base}site.css">
</head>`;
}

function renderHeader({ site, depth, current, latestDate }) {
  const item = (id, href, label) => {
    const on = current === id;
    return `            <li class="ods-header__item"><a class="ods-header__link${on ? " ods-header__link--current" : ""}" href="${href}"${on ? ' aria-current="page"' : ""}><span class="ods-header__link-label">${label}</span></a></li>`;
  };
  const latestHref = latestDate ? issueHref(depth, latestDate) : homeHref(depth);
  return `  <a class="site-skip-link" href="#main">本文へ移動</a>
  <header class="ods-header">
    <div class="ods-header__bar">
      <a class="ods-header__brand" href="${homeHref(depth)}">
        ${BRAND_ICON}
        <span class="ods-header__brand-name">${esc(site.name)}</span>
      </a>
      <div class="ods-header__panel" id="ods-header-menu-media">
        <nav class="ods-header__nav" aria-label="主要ナビゲーション">
          <ul class="ods-header__list">
${item("top", homeHref(depth), "トップ")}
${item("articles", articlesHref(depth), "記事一覧")}
${item("archive", archiveHref(depth), "バックナンバー")}
            <li class="ods-header__item">
              <a class="ods-header__link${current === "bookmarks" ? " ods-header__link--current" : ""}" href="${bookmarksHref(depth)}"${current === "bookmarks" ? ' aria-current="page"' : ""}>
                <span class="site-header-bookmarks-label">
                  <span class="ods-header__link-label">お気に入り</span>
                  <span class="site-bookmark-count" data-bookmark-count hidden></span>
                </span>
              </a>
            </li>
${item("about", aboutHref(depth), "このサイトについて")}
          </ul>
        </nav>
        <a class="ods-button ods-button--primary ods-header__action" href="${latestHref}">最新号を読む</a>
      </div>
      <button class="ods-header__menu-button" type="button" aria-expanded="false" aria-controls="ods-header-menu-media" aria-label="メニューを開く">
        <span class="ods-header__bars" aria-hidden="true">
          <span class="ods-header__bar-line"></span>
          <span class="ods-header__bar-line"></span>
          <span class="ods-header__bar-line"></span>
        </span>
      </button>
    </div>
    <div class="ods-header__backdrop"></div>
  </header>`;
}

function renderBackToTop() {
  return `  <button class="site-back-to-top" type="button" hidden inert data-back-to-top aria-label="ページ上部へ戻る">
    ${BACK_TO_TOP_ICON}
  </button>`;
}

function renderFooter({ site, depth }) {
  const base = prefix(depth);
  const analytics = renderCloudflareWebAnalytics();
  return `  <footer class="ods-footer">
    <div class="ods-footer__inner">
      <div class="ods-footer__brand">
        <p class="ods-footer__name">${esc(site.name)}</p>
        <p class="site-footer-thanks"><a class="ods-link" href="${aboutHref(depth, "#contact")}">このサイトについて・訂正／削除窓口</a></p>
      </div>
      <nav class="ods-footer__nav" aria-label="フッターナビゲーション">
        <ul class="ods-footer__list">
          <li class="ods-footer__item"><a class="ods-footer__link" href="${homeHref(depth)}">トップ</a></li>
          <li class="ods-footer__item"><a class="ods-footer__link" href="${articlesHref(depth)}">記事一覧</a></li>
          <li class="ods-footer__item"><a class="ods-footer__link" href="${archiveHref(depth)}">バックナンバー</a></li>
          <li class="ods-footer__item"><a class="ods-footer__link" href="${bookmarksHref(depth)}">お気に入り</a></li>
          <li class="ods-footer__item"><a class="ods-footer__link" href="${feedHref(depth)}">RSS</a></li>
        </ul>
      </nav>
      <p class="ods-footer__copyright">${esc(site.copyright)}</p>
    </div>
  </footer>
${renderBackToTop()}
  <script src="${base}site.js" defer></script>
${analytics ? `  ${analytics}\n` : ""}</body>
</html>
`;
}

function wrapPage({ site, title, description, canonical, depth, current, latestDate, main }) {
  return `${renderHead({ site, title, description, canonical, depth })}
<body data-product-type="media">
${renderHeader({ site, depth, current, latestDate })}
  <main id="main">
${main}
  </main>
${renderFooter({ site, depth })}`;
}

function renderBookmarkToggle(articleId) {
  return `<button class="site-bookmark-toggle" type="button" data-bookmark-toggle="${esc(articleId)}" aria-pressed="false" aria-label="お気に入りに追加" title="お気に入りに追加">${BOOKMARK_HEART_ICON}</button>`;
}

function renderCategoryTags(article, categories, depth) {
  const pillar = pillarMap(categories).get(article.pillar);
  const sub = subcategoryMap(categories).get(article.subcategoryId);
  const tags = [];
  if (pillar) {
    tags.push(`<a class="site-category-tag" href="${esc(articlesHref(depth, pillar.id))}">${esc(pillar.nameEn)}</a>`);
  }
  if (sub) {
    tags.push(`<a class="site-category-tag" href="${esc(articlesHref(depth, sub.id))}">${esc(sub.name)}</a>`);
  }
  return tags.length ? `<p class="site-category-tags">${tags.join("")}</p>` : "";
}

function renderLead(site, { depth = 0, issueDate = "", showFrequency = false, showIllustration = false, heading = "", lead = "" } = {}) {
  if (showFrequency) {
    return `    <section class="ods-hero ods-hero--brackets site-hero--top">
      <div class="ods-hero__inner">
        <div class="ods-hero__copy">
          <p class="site-hero-kicker"><span class="ods-badge site-frequency-badge"><span class="ods-badge__dot" aria-hidden="true"></span>${esc(site.frequency)}</span></p>
          <h1 class="ods-hero__title"><span class="ods-hero__brace" aria-hidden="true">{</span>${esc(site.name)}<span class="ods-hero__brace" aria-hidden="true">}</span></h1>
          <p class="ods-hero__lead">${esc(site.description)}</p>
          <p class="site-hero-tagline">${esc(site.tagline)}</p>
          ${issueDate ? `<p class="site-hero-issue"><time datetime="${esc(issueDate)}">${esc(issueDate)}</time></p>` : ""}
        </div>
${showIllustration ? `        <div class="site-hero-illustration">
          <img src="${prefix(depth)}assets/hero-illustration.svg" alt="" aria-hidden="true" width="400" height="280" decoding="async">
        </div>` : ""}
      </div>
    </section>`;
  }
  return `    <section class="ods-hero">
      <div class="ods-hero__inner">
        <div class="ods-hero__copy">
          <p class="site-hero-back"><a class="ods-link" href="${homeHref(depth)}">← トップへ戻る</a></p>
          <h1 class="ods-heading ods-heading--1">${esc(heading)}</h1>
          ${lead ? `<p class="ods-hero__lead">${esc(lead)}</p>` : ""}
          ${issueDate ? `<p class="site-hero-issue"><time datetime="${esc(issueDate)}">${esc(issueDate)}</time></p>` : ""}
        </div>
      </div>
    </section>`;
}

function renderSources(article) {
  const items = (article.sources ?? [])
    .map((src) => {
      const label = src.label || (isXUrl(src.url) ? "引用元" : "補足");
      const author = src.author ? `${esc(src.author)} ・ ` : "";
      return `                <li>
                  <a class="ods-link site-external-link" href="${esc(src.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(label)}</span>${EXTERNAL_ICON}</a>
                  <span class="article-source__meta">${author}${esc(src.url)}</span>
                </li>`;
    })
    .join("\n");
  return `            <div class="article-block">
              <p class="article-block__label">出典</p>
              <ul class="article-sources">
${items}
              </ul>
            </div>`;
}

function renderTips(article) {
  if (!article.tips?.length) return "";
  const items = article.tips.map((tip) => `                <li class="ods-list__item">${esc(tip)}</li>`).join("\n");
  return `            <div class="article-block">
              <p class="article-block__label">実用Tips</p>
              <ul class="ods-list ods-list--bullet">
${items}
              </ul>
            </div>`;
}

function renderIndexCard(article, issueDate, categories, depth) {
  const href = articleAnchorHref(depth, issueDate, article.id);
  return `            <li>
              <article class="ods-card site-article-card" data-article-id="${esc(article.id)}">
                <div class="site-article-card__head">
                  <p class="site-article-card__meta"><time datetime="${esc(issueDate)}">${esc(issueDate)}</time> ・ ${esc(issueDate)}号</p>
                  ${renderBookmarkToggle(article.id)}
                </div>
                <h3 class="ods-heading ods-heading--3"><a class="ods-link" href="${esc(href)}">${esc(article.title)}</a></h3>
                <p class="site-article-card__summary">${esc(article.summary)}</p>
                ${renderCategoryTags(article, categories, depth)}
              </article>
            </li>`;
}

function renderIssueArticle(article, categories, depth) {
  return `          <article class="ods-card article-card" id="article-${esc(article.id)}" data-article-id="${esc(article.id)}">
            <div class="article-card__head">
              <h3 class="ods-heading ods-heading--3">${esc(article.title)}</h3>
              ${renderBookmarkToggle(article.id)}
            </div>
            <div class="article-block">
              <p class="article-block__label">要約</p>
              <p class="article-block__text">${esc(article.summary)}</p>
            </div>
${renderTips(article)}
${renderSources(article)}
            ${renderCategoryTags(article, categories, depth)}
          </article>`;
}

function groupedByPillar(issue, categories) {
  const articles = publishedArticles(issue);
  return (categories.pillars ?? [])
    .map((pillar) => ({
      pillar,
      articles: articles.filter((a) => a.pillar === pillar.id),
    }))
    .filter((group) => group.articles.length > 0);
}

function renderBacknumber(issuesNewestFirst, depth = 0) {
  if (issuesNewestFirst.length === 0) {
    return `          <li class="ods-list__date-item">
            <p class="archive-item__empty">公開済みの号はまだありません。</p>
          </li>`;
  }
  return issuesNewestFirst
    .map((x) => {
      const count = publishedArticles(x.json).length;
      return `          <li class="ods-list__date-item">
            <time class="ods-list__date" datetime="${esc(x.json.issueDate)}">${esc(x.json.issueDate)}</time>
            <div class="archive-item__main">
              <div class="archive-item__head">
                <a class="ods-link archive-item__issue" href="${issueHref(depth, x.json.issueDate)}">${esc(x.json.issueDate)}号</a>
                <span class="archive-item__count">${count}件</span>
              </div>
              <p class="archive-item__sections">Frontend Trends ／ AI Coding Trends</p>
            </div>
          </li>`;
    })
    .join("\n");
}

export function collectPublishedArticles(issuesOldestFirst, categories) {
  const pillars = pillarMap(categories);
  const subs = subcategoryMap(categories);
  const newestFirst = [...publicIssues(issuesOldestFirst)].reverse();
  const articles = [];
  for (const issue of newestFirst) {
    for (const article of publishedArticles(issue.json)) {
      const pillar = pillars.get(article.pillar);
      const sub = subs.get(article.subcategoryId);
      const searchParts = [
        article.title,
        article.summary,
        ...(article.tips ?? []),
        pillar?.nameEn,
        sub?.name,
        article.pillar,
        article.subcategoryId,
        ...(article.sources ?? []).flatMap((src) => [src.author, src.label, src.url]),
        issue.json.issueDate,
      ];
      articles.push({
        id: article.id,
        date: issue.json.issueDate,
        pillar: article.pillar,
        subcategoryId: article.subcategoryId,
        pillarLabel: pillar?.nameEn ?? article.pillar,
        subcategoryLabel: sub?.name ?? article.subcategoryId,
        title: article.title,
        summary: article.summary,
        url: `./issues/${issue.json.issueDate}.html#article-${article.id}`,
        searchText: searchParts.filter(Boolean).join(" "),
      });
    }
  }
  return articles;
}

export function buildArticlesIndex(site, categories, issuesOldestFirst) {
  const published = publicIssues(issuesOldestFirst);
  return {
    site_name: site.name,
    updated: published.at(-1)?.json.issueDate ?? null,
    pillars: (categories.pillars ?? []).map((p) => ({ id: p.id, label: p.nameEn })),
    subcategories: (categories.subcategories ?? []).map((c) => ({ id: c.id, pillarId: c.pillarId, label: c.name })),
    articles: collectPublishedArticles(issuesOldestFirst, categories),
  };
}

function renderFilterChips(articles, categories) {
  const pillarCounts = new Map((categories.pillars ?? []).map((p) => [p.id, 0]));
  const subCounts = new Map((categories.subcategories ?? []).map((c) => [c.id, 0]));
  for (const article of articles) {
    if (pillarCounts.has(article.pillar)) pillarCounts.set(article.pillar, pillarCounts.get(article.pillar) + 1);
    if (subCounts.has(article.subcategoryId)) subCounts.set(article.subcategoryId, subCounts.get(article.subcategoryId) + 1);
  }
  const pillarChips = [
    `            <button class="site-filter-chip" type="button" data-category-filter="" aria-pressed="true">すべて (${articles.length})</button>`,
    ...(categories.pillars ?? []).map(
      (p) =>
        `            <button class="site-filter-chip" type="button" data-category-filter="${esc(p.id)}" aria-pressed="false">${esc(p.nameEn)} (${pillarCounts.get(p.id) ?? 0})</button>`
    ),
  ];
  const subChips = (categories.subcategories ?? []).map(
    (c) =>
      `            <button class="site-filter-chip site-filter-chip--sub" type="button" data-category-filter="${esc(c.id)}" data-pillar="${esc(c.pillarId)}" aria-pressed="false">${esc(c.name)} (${subCounts.get(c.id) ?? 0})</button>`
  );
  return `${pillarChips.join("\n")}
${subChips.join("\n")}`;
}

function renderListArticleCard(article, depth) {
  const href = articleAnchorHref(depth, article.date, article.id);
  return `            <li data-article-item data-article-id="${esc(article.id)}" data-pillar="${esc(article.pillar)}" data-subcategory="${esc(article.subcategoryId)}" data-search="${esc(article.searchText)}">
              <article class="ods-card site-article-card" data-article-id="${esc(article.id)}">
                <div class="site-article-card__head">
                  <p class="site-article-card__meta">${esc(article.date)}号</p>
                  ${renderBookmarkToggle(article.id)}
                </div>
                <h2 class="ods-heading ods-heading--3"><a class="ods-link" href="${esc(href)}">${esc(article.title)}</a></h2>
                <p class="site-article-card__summary">${esc(article.summary)}</p>
                <p class="site-category-tags"><a class="site-category-tag" href="${esc(articlesHref(depth, article.pillar))}">${esc(article.pillarLabel)}</a><a class="site-category-tag" href="${esc(articlesHref(depth, article.subcategoryId))}">${esc(article.subcategoryLabel)}</a></p>
              </article>
            </li>`;
}

export function renderIndexPage(site, categories, issuesOldestFirst) {
  const published = publicIssues(issuesOldestFirst);
  const newestFirst = [...published].reverse();
  const latest = newestFirst[0] ?? null;
  const title = `${site.name} — ${site.tagline}`;
  let body;
  if (!latest) {
    body = `${renderLead(site, { showFrequency: true, showIllustration: true })}
    <section class="site-section" aria-labelledby="preparing-heading">
      <div class="site-container">
        <div class="preparing-notice">
          <h2 class="ods-heading ods-heading--2" id="preparing-heading">第1号準備中</h2>
          <p>最初の号を準備しています。公開までしばらくお待ちください。</p>
        </div>
      </div>
    </section>`;
  } else {
    const groups = groupedByPillar(latest.json, categories);
    const frontend = groups.find((g) => g.pillar.id === "frontend");
    const ai = groups.find((g) => g.pillar.id === "ai-coding");
    const feCards = (frontend?.articles ?? []).map((a) => renderIndexCard(a, latest.json.issueDate, categories, 0)).join("\n");
    const aiCards = (ai?.articles ?? []).map((a) => renderIndexCard(a, latest.json.issueDate, categories, 0)).join("\n");
    body = `${renderLead(site, { issueDate: latest.json.issueDate, showFrequency: true, showIllustration: true })}

    <div class="site-section">
      <div class="site-container">
        <section class="weekly-summary" aria-labelledby="today-heading">
          <h2 class="ods-heading ods-heading--2" id="today-heading">今日の注目トレンド</h2>
          <p class="weekly-summary__text">${esc(latest.json.summary)}</p>
        </section>

        <section class="trend-tabs" aria-label="トレンド">
          <div class="trend-tabs__list" role="tablist" aria-label="トレンドの種類">
            <button class="trend-tab" role="tab" type="button" id="tab-frontend" aria-controls="panel-frontend" aria-selected="true">Frontend Trends</button>
            <button class="trend-tab" role="tab" type="button" id="tab-ai-coding" aria-controls="panel-ai-coding" aria-selected="false" tabindex="-1">AI Coding Trends</button>
          </div>
          <div class="trend-panel" role="tabpanel" id="panel-frontend" aria-labelledby="tab-frontend" tabindex="0">
            <p class="pillar-section__desc">${esc(categories.pillars[0].description)}</p>
            <ul class="pillar-grid">
${feCards}
            </ul>
          </div>
          <div class="trend-panel" role="tabpanel" id="panel-ai-coding" aria-labelledby="tab-ai-coding" tabindex="0" hidden>
            <p class="pillar-section__desc">${esc(categories.pillars[1].description)}</p>
            <ul class="pillar-grid">
${aiCards}
            </ul>
          </div>
        </section>
        <div class="site-section__actions">
          <a class="ods-button ods-button--primary" href="${issueHref(0, latest.json.issueDate)}">この号のページを開く</a>
        </div>
      </div>
    </div>

    <section class="site-section site-section--subtle" id="backnumber" aria-labelledby="backnumber-heading">
      <div class="site-container">
        <div class="site-section__head">
          <h2 class="ods-heading ods-heading--2" id="backnumber-heading">バックナンバー</h2>
          <p><a class="ods-link" href="${archiveHref(0)}">バックナンバー一覧を見る</a></p>
        </div>
        <ul class="ods-list ods-list--date">
${renderBacknumber(newestFirst.slice(0, 7), 0)}
        </ul>
      </div>
    </section>`;
  }

  return wrapPage({
    site,
    title,
    description: site.description,
    canonical: absUrl(site, "/"),
    depth: 0,
    current: "top",
    latestDate: latest?.json.issueDate,
    main: body,
  });
}

export function renderIssuePage(site, categories, entry, issuesOldestFirst) {
  const published = publicIssues(issuesOldestFirst);
  const idx = published.findIndex((x) => x.json.issueDate === entry.json.issueDate);
  const prev = idx > 0 ? published[idx - 1] : null;
  const next = idx < published.length - 1 ? published[idx + 1] : null;
  const latestDate = published.at(-1)?.json.issueDate;
  const share = shareOnXHref(site, {
    text: `${site.name} ${entry.json.issueDate}号\n${site.tagline}`,
    url: absUrl(site, `/issues/${entry.json.issueDate}.html`),
  });
  const groups = groupedByPillar(entry.json, categories)
    .map(
      (group) => `        <section class="article-section" id="pillar-${esc(group.pillar.id)}" aria-labelledby="pillar-heading-${esc(group.pillar.id)}">
          <h2 class="ods-heading ods-heading--2 article-section__title" id="pillar-heading-${esc(group.pillar.id)}">${esc(group.pillar.nameEn)}</h2>
          <p class="article-section__en">${esc(group.pillar.description)}</p>
          <div class="article-stack">
${group.articles.map((article) => renderIssueArticle(article, categories, 1)).join("\n")}
          </div>
        </section>`
    )
    .join("\n\n");

  const prevLink = prev
    ? `<a class="ods-button ods-button--secondary" href="${issueHref(1, prev.json.issueDate)}">前の号（${esc(prev.json.issueDate)}）</a>`
    : `<p class="issue-footer-nav__note">最初の号です</p>`;
  const nextLink = next
    ? `<a class="ods-button ods-button--secondary" href="${issueHref(1, next.json.issueDate)}">次の号（${esc(next.json.issueDate)}）</a>`
    : `<a class="ods-button ods-button--secondary" href="${archiveHref(1)}">バックナンバー一覧へ戻る</a>`;

  const main = `${renderLead(site, { depth: 1, heading: `${entry.json.issueDate}号`, lead: entry.json.summary, issueDate: entry.json.issueDate })}

    <div class="site-section">
      <div class="site-container site-container--reading">
        <p class="site-section__actions">
          <a class="ods-button site-share-btn site-share-btn--ink" href="${esc(share)}" target="_blank" rel="noopener noreferrer">${X_SHARE_ICON}<span>Xでシェアする</span></a>
        </p>
${groups}
        <nav class="issue-footer-nav" aria-label="号の移動">
          ${prevLink}
          ${nextLink}
        </nav>
      </div>
    </div>`;

  return wrapPage({
    site,
    title: `${entry.json.issueDate}号｜${site.name}`,
    description: entry.json.summary,
    canonical: absUrl(site, `/issues/${entry.json.issueDate}.html`),
    depth: 1,
    current: "issue",
    latestDate,
    main,
  });
}

export function renderArticlesPage(site, categories, issuesOldestFirst) {
  const articles = collectPublishedArticles(issuesOldestFirst, categories);
  const latestDate = publicIssues(issuesOldestFirst).at(-1)?.json.issueDate;
  const list =
    articles.length > 0
      ? articles.map((article) => renderListArticleCard(article, 0)).join("\n")
      : `            <li><p class="site-articles-status">公開中の記事はありません。</p></li>`;
  const main = `${renderLead(site, { heading: "記事一覧", lead: "公開中の記事を、分野やキーワードで横断して探せます。" })}

    <div class="site-section site-section--articles">
      <div class="site-container">
        <div class="site-articles" data-articles-root>
          <form class="site-articles-search" role="search" data-articles-search hidden>
            <label class="site-sr-only" for="articles-search">記事を検索</label>
            <div class="site-articles-search__field">
              <input class="site-articles-search__input" id="articles-search" type="search" name="q" autocomplete="off" enterkeyhint="search" placeholder="キーワードで検索（例：React, Claude Code）" data-articles-search-input>
              <button class="site-articles-search__clear" type="button" hidden data-articles-search-clear aria-label="検索をクリア"><span aria-hidden="true">×</span></button>
            </div>
          </form>
          <p class="site-articles-count" data-articles-count aria-live="polite">${articles.length}件の記事</p>
          <div class="site-filter-bar" role="group" aria-label="カテゴリで絞り込む" data-articles-filters>
${renderFilterChips(articles, categories)}
          </div>
          <p class="site-articles-status" data-articles-status hidden></p>
          <div class="site-articles-empty" data-articles-empty hidden>
            <p data-articles-empty-message>該当する記事がありません</p>
            <button class="ods-button ods-button--secondary" type="button" data-articles-empty-clear>検索をクリア</button>
          </div>
          <noscript>
            <p class="site-articles-status">カテゴリでの絞り込みと検索には JavaScript が必要です。以下は公開中の記事一覧です。</p>
          </noscript>
          <ul class="site-articles-list" data-articles-list>
${list}
          </ul>
          <div class="site-articles-load-more-wrap" data-articles-load-more-wrap hidden>
            <button class="ods-button ods-button--secondary site-articles-load-more" type="button" data-articles-load-more hidden></button>
          </div>
        </div>
      </div>
    </div>`;

  return wrapPage({
    site,
    title: `記事一覧｜${site.name}`,
    description: `${site.name} の公開中の記事を、分野やキーワードで横断して探せる一覧です。`,
    canonical: absUrl(site, "/articles.html"),
    depth: 0,
    current: "articles",
    latestDate,
    main,
  });
}

export function renderBookmarksPage(site, latestDate) {
  const main = `${renderLead(site, { heading: "お気に入り", lead: "このブラウザでお気に入りに登録した記事を、あとから読み返せます。" })}

    <div class="site-section">
      <div class="site-container site-container--reading">
        <p class="site-bookmarks-note">お気に入りの記事IDは、このブラウザの中だけ（localStorage）に残ります。ほかの端末やブラウザとは同期されません。</p>
        <div class="site-bookmarks" data-bookmarks-root data-articles-src="./data/articles.json">
          <p class="site-bookmarks-status" data-bookmarks-status hidden></p>
          <noscript><p class="site-bookmarks-status">お気に入りの表示には JavaScript が必要です。</p></noscript>
          <div class="site-bookmarks-empty" data-bookmarks-empty hidden>
            <h2 class="ods-heading ods-heading--2">お気に入りはまだありません</h2>
            <p>記事カードのハートのボタンから、あとで読み返したい記事をお気に入りに追加できます。</p>
            <p class="site-bookmarks-empty__actions">
              <a class="ods-button ods-button--primary" href="${articlesHref(0)}">記事一覧を見る</a>
              <a class="ods-button ods-button--secondary" href="${homeHref(0)}">トップへ戻る</a>
            </p>
          </div>
          <ul class="site-bookmarks-list" data-bookmarks-list hidden></ul>
        </div>
      </div>
    </div>`;
  return wrapPage({
    site,
    title: `お気に入り｜${site.name}`,
    description: `このブラウザでお気に入りに登録した ${site.name} の記事一覧です。`,
    canonical: absUrl(site, "/bookmarks.html"),
    depth: 0,
    current: "bookmarks",
    latestDate,
    main,
  });
}

export function renderArchivePage(site, issuesOldestFirst) {
  const published = publicIssues(issuesOldestFirst);
  const newestFirst = [...published].reverse();
  const latestDate = published.at(-1)?.json.issueDate;
  const main = `${renderLead(site, { heading: "バックナンバー", lead: "これまでの号を日付順にまとめています。" })}
    <section class="site-section" aria-labelledby="archive-heading">
      <div class="site-container">
        <div class="site-section__head">
          <h2 class="ods-heading ods-heading--2" id="archive-heading">全${published.length}号</h2>
        </div>
        <ul class="ods-list ods-list--date">
${renderBacknumber(newestFirst, 0)}
        </ul>
      </div>
    </section>`;
  return wrapPage({
    site,
    title: `バックナンバー｜${site.name}`,
    description: `${site.name} のバックナンバー一覧です。`,
    canonical: absUrl(site, "/archive.html"),
    depth: 0,
    current: "archive",
    latestDate,
    main,
  });
}

export function renderAboutPage(site, aboutMain, latestDate) {
  return wrapPage({
    site,
    title: `このサイトについて｜${site.name}`,
    description: `${site.name} の編集方針、2つの視点、AIの利用、訂正・削除窓口をまとめています。`,
    canonical: absUrl(site, "/about.html"),
    depth: 0,
    current: "about",
    latestDate,
    main: aboutMain.replace(/\n$/, ""),
  });
}

export function renderSitemap(site, issuesOldestFirst, lastmod) {
  const published = publicIssues(issuesOldestFirst);
  const urls = [
    { loc: absUrl(site, "/"), lastmod },
    { loc: absUrl(site, "/articles.html"), lastmod },
    { loc: absUrl(site, "/bookmarks.html"), lastmod },
    { loc: absUrl(site, "/archive.html"), lastmod },
    { loc: absUrl(site, "/about.html"), lastmod },
    ...published.map((x) => ({ loc: absUrl(site, `/issues/${x.json.issueDate}.html`), lastmod: x.json.issueDate })),
  ];
  const body = urls
    .map((u) => `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${esc(u.lastmod)}</lastmod>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

export function renderRobots(site) {
  return `User-agent: *
Allow: /

Sitemap: ${absUrl(site, "/sitemap.xml")}
`;
}
