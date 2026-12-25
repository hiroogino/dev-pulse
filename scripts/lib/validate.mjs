import { EXPECTED_PILLARS, EXPECTED_SITE, EXPECTED_SUBCATEGORIES, SITE_FIELDS } from "./config.mjs";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const ISSUE_STATUSES = new Set(["published", "draft", "unpublished"]);
export const PILLAR_IDS = new Set(EXPECTED_PILLARS.map((p) => p.id));
export const SUBCATEGORY_IDS = new Set(EXPECTED_SUBCATEGORIES.map((c) => c.id));
export const SUBCATEGORY_PILLAR = new Map(EXPECTED_SUBCATEGORIES.map((c) => [c.id, c.pillarId]));

export function isValidDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function isIso8601(s) {
  if (typeof s !== "string" || !s.trim()) return false;
  return Number.isFinite(Date.parse(s));
}

export function isPublished(status) {
  return status === "published";
}

export function publishedArticles(issue) {
  return (issue?.articles ?? []).filter((article) => isPublished(article?.status));
}

export function isPublicIssue(issue) {
  return isPublished(issue?.status) && publishedArticles(issue).length > 0;
}

export function validateSite(site) {
  const errors = [];
  if (typeof site !== "object" || site === null || Array.isArray(site)) {
    return ["config/site.json: ルートはオブジェクトにしてください"];
  }
  for (const key of SITE_FIELDS) {
    if (typeof site[key] !== "string" || !site[key].trim()) {
      errors.push(`config/site.json: ${key} は空でない文字列にしてください`);
    }
  }
  if (typeof site.contactFormUrl !== "string") {
    errors.push("config/site.json: contactFormUrl は文字列にしてください（未作成なら空文字）");
  } else if (site.contactFormUrl && !/^https:\/\//.test(site.contactFormUrl)) {
    errors.push("config/site.json: contactFormUrl は空文字か https の URL にしてください");
  }
  if (site.name && site.name !== EXPECTED_SITE.name) {
    errors.push(`config/site.json: name は "${EXPECTED_SITE.name}" にしてください`);
  }
  if (site.tagline && site.tagline !== EXPECTED_SITE.tagline) {
    errors.push(`config/site.json: tagline は "${EXPECTED_SITE.tagline}" にしてください`);
  }
  if (site.baseUrl && !/^https:\/\//.test(site.baseUrl)) {
    errors.push("config/site.json: baseUrl は https の URL にしてください");
  }
  if (site.operatorUrl && !/^https:\/\//.test(site.operatorUrl)) {
    errors.push("config/site.json: operatorUrl は https の URL にしてください");
  }
  return errors;
}

export function validateCategories(categories) {
  const errors = [];
  if (typeof categories !== "object" || categories === null || Array.isArray(categories)) {
    return ["config/categories.json: ルートはオブジェクトにしてください"];
  }
  if (!Array.isArray(categories.pillars) || categories.pillars.length !== EXPECTED_PILLARS.length) {
    errors.push(`config/categories.json: pillars は ${EXPECTED_PILLARS.length} 件にしてください`);
  } else {
    EXPECTED_PILLARS.forEach((expected, i) => {
      const actual = categories.pillars[i];
      if (!actual || actual.id !== expected.id || actual.nameEn !== expected.nameEn) {
        errors.push(`config/categories.json: pillars[${i}] が期待値と一致しません`);
      }
    });
  }
  if (!Array.isArray(categories.subcategories) || categories.subcategories.length !== EXPECTED_SUBCATEGORIES.length) {
    errors.push(`config/categories.json: subcategories は ${EXPECTED_SUBCATEGORIES.length} 件にしてください`);
  } else {
    EXPECTED_SUBCATEGORIES.forEach((expected, i) => {
      const actual = categories.subcategories[i];
      if (!actual || actual.id !== expected.id || actual.pillarId !== expected.pillarId || actual.name !== expected.name) {
        errors.push(`config/categories.json: subcategories[${i}] が期待値と一致しません`);
      }
    });
  }
  return errors;
}

function isHttpUrl(url) {
  return typeof url === "string" && /^https?:\/\//.test(url);
}

export function validateIssue(issue, file, options = {}) {
  const errors = [];
  const err = (msg) => errors.push(`${file}: ${msg}`);
  const matchFileName = options.matchFileName ?? DATE_RE.test(String(file).replace(/\.json$/, ""));

  if (typeof issue !== "object" || issue === null || Array.isArray(issue)) {
    err("ルートはオブジェクトにしてください");
    return errors;
  }

  if (!isValidDate(issue.issueDate)) err(`issueDate が YYYY-MM-DD 形式の正しい日付ではありません: ${issue.issueDate}`);
  else if (matchFileName && `${issue.issueDate}.json` !== pathBasename(file)) {
    err(`issueDate (${issue.issueDate}) とファイル名が一致しません`);
  }

  if (!isIso8601(issue.publishedAt)) err("publishedAt は ISO-8601 形式にしてください");
  if (typeof issue.summary !== "string" || !issue.summary.trim()) err("summary がありません");
  if (!ISSUE_STATUSES.has(issue.status)) {
    err('status は "published" / "draft" / "unpublished" のいずれかにしてください');
  }
  if (!Array.isArray(issue.articles)) {
    err("articles は配列にしてください");
    return errors;
  }

  const titles = new Set();
  issue.articles.forEach((article, i) => {
    const w = `articles[${i}]`;
    if (typeof article !== "object" || article === null || Array.isArray(article)) {
      err(`${w} はオブジェクトにしてください`);
      return;
    }
    if (typeof article.id !== "string" || !article.id.trim()) err(`${w}.id がありません`);
    if (!PILLAR_IDS.has(article.pillar)) err(`${w}.pillar は frontend または ai-coding にしてください`);
    if (!SUBCATEGORY_IDS.has(article.subcategoryId)) err(`${w}.subcategoryId が不正です`);
    else if (SUBCATEGORY_PILLAR.get(article.subcategoryId) !== article.pillar) {
      err(`${w}.subcategoryId は pillar と一致させてください`);
    }
    if (typeof article.title !== "string" || !article.title.trim()) err(`${w}.title がありません`);
    else if (titles.has(article.title)) err(`${w}.title が同じ号の中で重複しています`);
    else titles.add(article.title);
    if (typeof article.summary !== "string" || !article.summary.trim()) err(`${w}.summary がありません`);
    if (!Array.isArray(article.tips) || article.tips.some((t) => typeof t !== "string" || !t.trim())) {
      err(`${w}.tips は空でない文字列の配列にしてください`);
    }
    if (!Array.isArray(article.sources) || article.sources.length === 0) {
      err(`${w}.sources は1件以上の配列にしてください`);
    } else {
      article.sources.forEach((src, si) => {
        if (!isHttpUrl(src?.url)) err(`${w}.sources[${si}].url は http(s) の URL にしてください`);
      });
    }
    if (!ISSUE_STATUSES.has(article.status)) {
      err(`${w}.status は "published" / "draft" / "unpublished" のいずれかにしてください`);
    }
  });

  return errors;
}

function pathBasename(file) {
  return String(file).split("/").pop();
}

export function collectDuplicateIds(issues) {
  const seen = new Map();
  const errors = [];
  for (const { file, json } of issues) {
    for (const [i, article] of (json.articles ?? []).entries()) {
      const id = article?.id;
      if (typeof id !== "string" || !id.trim()) continue;
      if (seen.has(id)) errors.push(`${file}: articles[${i}].id (${id}) が ${seen.get(id)} と重複しています`);
      else seen.set(id, `${file} articles[${i}]`);
    }
  }
  return errors;
}
