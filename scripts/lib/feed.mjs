import { absUrl } from "./config.mjs";
import { esc, rfc822Date } from "./markup.mjs";
import { isPublicIssue } from "./validate.mjs";

export function issueTitle(site, issue) {
  return `${site.name} ${issue.issueDate}号`;
}

export function renderFeed(site, issuesOldestFirst) {
  const published = issuesOldestFirst.filter((x) => isPublicIssue(x.json));
  const items = [...published]
    .reverse()
    .map((x) => {
      const url = absUrl(site, `/issues/${x.json.issueDate}.html`);
      return `    <item>
      <title>${esc(issueTitle(site, x.json))}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="true">${esc(url)}</guid>
      <pubDate>${esc(rfc822Date(x.json.publishedAt))}</pubDate>
      <description>${esc(x.json.summary)}</description>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(site.name)}</title>
    <link>${esc(absUrl(site, "/"))}</link>
    <description>${esc(site.description)}</description>
    <language>ja</language>
${items ? `${items}\n` : ""}  </channel>
</rss>
`;
}

export function validateFeedXml(xml, { publishedCount }) {
  const errors = [];
  if (!xml.startsWith("<?xml")) errors.push("feed.xml: XML 宣言がありません");
  if (!/<rss\b[^>]*version="2\.0"/.test(xml)) errors.push("feed.xml: RSS 2.0 ではありません");
  if (!/<channel>/.test(xml) || !/<\/channel>/.test(xml)) errors.push("feed.xml: channel がありません");
  const items = xml.match(/<item>/g) ?? [];
  if (items.length !== publishedCount) {
    errors.push(`feed.xml: item 数 (${items.length}) が公開号数 (${publishedCount}) と一致しません`);
  }
  if (publishedCount > 0) {
    if (!/<guid isPermaLink="true">/.test(xml)) errors.push("feed.xml: guid isPermaLink がありません");
    if (!/<pubDate>/.test(xml)) errors.push("feed.xml: pubDate がありません");
  }
  return errors;
}
