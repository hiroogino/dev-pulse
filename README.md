# Dev Pulse.

フロントエンドとAIコーディング。2つの視点からWeb開発の現在と未来を読み解く日刊メディアです。
`node scripts/build.mjs` でトップ・記事一覧・お気に入り・バックナンバー・号別ページ・RSS・サイトマップを生成し、GitHub Pages で配信します。

- サイト: https://hiroogino.github.io/dev-pulse/
- 更新: 毎日
- 運営: hiroZkZk（[@hiroHTMLCSSzkzk](https://x.com/hiroHTMLCSSzkzk)）

## フォルダ構成

```
dev-pulse/
├── index.html                 トップページ（scripts/build.mjs が自動生成）
├── articles.html              記事一覧・検索・カテゴリ絞り込み（自動生成）
├── bookmarks.html             お気に入り（自動生成）
├── archive.html               バックナンバー（自動生成）
├── about.html                 このサイトについて（自動生成）
├── issues/YYYY-MM-DD.html     号別ページ（自動生成）
├── ds/                        ODS の CSS
├── site.css                   ページ固有レイアウト
├── site.js                    メニュー、タブ、検索、お気に入り、上へ戻る
├── ogp.png                    共通 OGP 画像（1200×630）
├── config/                    サイト設定・カテゴリ・計測
├── data/issues/YYYY-MM-DD.json  1号分のデータ
├── source/posts/              移行元 Markdown（任意）
├── templates/about-main.html  「このサイトについて」本文
└── scripts/                   build / check / test / migrate
```

## 新しい号の追加

1. `data/issues/YYYY-MM-DD.json` を追加する
2. 各記事に `pillar`（`frontend` または `ai-coding`）と `subcategoryId` を付ける
3. 次を実行する

```bash
node scripts/build.mjs
node scripts/check.mjs --offline
node scripts/test.mjs
```

過去号の Markdown から作り直す場合は `node scripts/migrate.mjs` を使います。

## JSON スキーマ（1号分）

```jsonc
{
  "issueDate": "2026-12-25",
  "publishedAt": "2026-12-25T07:30:00+09:00",
  "summary": "その日の注目トレンド",
  "status": "published",
  "articles": [
    {
      "id": "stable-article-id",
      "pillar": "frontend",
      "subcategoryId": "react-next-vue",
      "title": "見出し",
      "summary": "要約",
      "tips": ["実用Tips"],
      "sources": [{ "url": "https://example.com", "author": "@example", "label": "引用元" }],
      "status": "published"
    }
  ]
}
```

## テスト

```bash
node scripts/test.mjs
```
