[English](README.md) | **日本語**

# サンプル

このリポジトリを clone して実行することも、自分のプロジェクトにコピーして使うこともできる小さなアプリです。どのファイルも Hono のアプリを 1 つ export していて、ほかのファイルには依存しません。

| ファイル | 内容 | 試し方 |
| --- | --- | --- |
| [`basic.ts`](basic.ts) | 1 つのルートで RSS、Atom、JSON Feed を配信する | `curl -H "Accept: application/feed+json" localhost:3000/feed` を実行するか、`/feed?format=atom` を開く |
| [`podcast.ts`](podcast.ts) | 音声ファイルと Podcasting 2.0 のタグを含むポッドキャスト | `curl localhost:3000/podcast.xml` |
| [`discovery.ts`](discovery.ts) | `<link>` タグ、`Link` ヘッダー、OPML のリスト | `curl -i localhost:3000/` と `curl localhost:3000/subscriptions.opml` |
| [`websub.ts`](websub.ts) | WebSub のハブへのリンクと、新しい記事のハブへの通知 | `curl -i localhost:3000/feed.xml` |
| [`pagination.ts`](pagination.ts) | RFC 5005 のページングリンクを持つ 2 件ずつのページ | `curl -i 'localhost:3000/feed?page=2'` を実行するか、`?page=99` で最後のページを試す |

実行には Node.js 22.18 以上または 24.11 以上と [pnpm](https://pnpm.io) が必要です。

```sh
pnpm install
pnpm example basic # http://localhost:3000
```

別のポートを使うときは `PORT` を指定します。自分のプロジェクトでは `hono` と `hono-feed` をインストールし、`wrangler dev` や `bun run` など、使っているランタイムの方法でアプリを起動してください。

`websub.ts` に書いてあるハブは実在しません。そのため、`HUB` と `SITE` を自分のものに変えるまで、`POST /posts` は `{"hubAccepted":false}` を返します。
