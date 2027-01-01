::kiritan{switcher}

:::kiritan{locale=en}
# Examples

Small apps that you can run from a clone of this repository, or copy into your own project. Each file exports a Hono app and works without the others.

| File | Shows | Try |
| --- | --- | --- |
| [`basic.ts`](basic.ts) | One route in RSS, Atom and JSON Feed | `curl -H "Accept: application/feed+json" localhost:3000/feed`, or open `/feed?format=atom` |
| [`podcast.ts`](podcast.ts) | A podcast with enclosures and Podcasting 2.0 tags | `curl localhost:3000/podcast.xml` |
| [`discovery.ts`](discovery.ts) | `<link>` tags, the `Link` header and an OPML list | `curl -i localhost:3000/` and `curl localhost:3000/subscriptions.opml` |
| [`websub.ts`](websub.ts) | WebSub hub links, and telling the hub about a new post | `curl -i localhost:3000/feed.xml` |
| [`pagination.ts`](pagination.ts) | A two-item page with RFC 5005 paging links | `curl -i 'localhost:3000/feed?page=2'`, or try `?page=99` for the last page |

To run one, you need Node.js 22.18+ or 24.11+ and [pnpm](https://pnpm.io):
:::
:::kiritan{locale=ja}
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
:::

```sh
pnpm install
pnpm example basic # http://localhost:3000
```

:::kiritan{locale=en}
Set `PORT` to use another port. In your own project, install `hono` and `hono-feed` and start the app the way your runtime does, for example with `wrangler dev` or `bun run`.

`websub.ts` points to a hub that doesn't exist, so `POST /posts` answers `{"hubAccepted":false}` until you set your own `HUB` and `SITE`.
:::
:::kiritan{locale=ja}
別のポートを使うときは `PORT` を指定します。自分のプロジェクトでは `hono` と `hono-feed` をインストールし、`wrangler dev` や `bun run` など、使っているランタイムの方法でアプリを起動してください。

`websub.ts` に書いてあるハブは実在しません。そのため、`HUB` と `SITE` を自分のものに変えるまで、`POST /posts` は `{"hubAccepted":false}` を返します。
:::
