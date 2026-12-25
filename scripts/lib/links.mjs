export function normalizeUrl(raw) {
  try {
    const u = new URL(raw);
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return String(raw);
  }
}

export function isXUrl(raw) {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return host === "x.com" || host === "www.x.com" || host === "twitter.com" || host === "www.twitter.com";
  } catch {
    return false;
  }
}

export function extractXPost(raw) {
  try {
    const u = new URL(raw);
    const m = u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})/);
    if (!m) return null;
    return { account: m[1], postId: m[2] };
  } catch {
    return null;
  }
}

export function extractXAccount(raw) {
  try {
    const u = new URL(raw);
    const m = u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
    return m ? m[1] : "";
  } catch {
    return "";
  }
}

export function collectIssueLinks(issue, file, { publishedOnly = true } = {}) {
  const rows = [];
  for (const [i, article] of (issue.articles ?? []).entries()) {
    if (publishedOnly && article.status !== "published") continue;
    for (const [si, src] of (article.sources ?? []).entries()) {
      if (src?.url) rows.push({ file, where: `${file} articles[${i}].sources[${si}]`, url: src.url });
    }
  }
  return rows;
}
