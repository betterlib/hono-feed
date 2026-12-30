<div align="center">
  <a href="https://github.com/betterlib/hono-feed">
    <img src="./assets/logo.png" width="500" height="auto" alt="hono-feed"/>
  </a>
</div>

<hr />

::kiritan{switcher}

[![npm](https://img.shields.io/npm/v/hono-feed)](https://www.npmjs.com/package/hono-feed) [![npm](https://img.shields.io/npm/dm/hono-feed)](https://www.npmjs.com/package/hono-feed) [![GitHub Workflow Status](https://img.shields.io/github/actions/workflow/status/betterlib/hono-feed/ci.yml?branch=main)](https://github.com/betterlib/hono-feed/actions) [![GitHub](https://img.shields.io/github/license/betterlib/hono-feed)](https://github.com/betterlib/hono-feed/blob/main/LICENSE) [![GitHub commit activity](https://img.shields.io/github/commit-activity/m/betterlib/hono-feed)](https://github.com/betterlib/hono-feed/pulse) [![GitHub last commit](https://img.shields.io/github/last-commit/betterlib/hono-feed)](https://github.com/betterlib/hono-feed/commits/main)

:::kiritan{locale=en}
> RSS, Atom and JSON Feed for [Hono](https://hono.dev) — done right.

Serving a feed sounds simple, but the details bite: dates have to be in the exact format each spec wants, text has to be XML-escaped, conditional requests should return `304`, and readers ask for different formats through the `Accept` header. `hono-feed` takes care of all of that. You describe your feed once; it returns a correct HTTP `Response`.

> [!NOTE]
> No runtime dependencies and only Web Standard APIs, so it runs wherever Hono runs: Cloudflare Workers, Deno, Bun and Node.js. `hono` is a peer dependency, and both v4 and v5 are supported (`^4 || ^5.0.0-0 || >=5`). hono-feed itself runs on Node.js 20 or later. Hono v5 is ESM-only and needs Node.js 22.12 or later, where `require()` can still load it. On Node.js 20, use Hono v4.
>   
> The `>=5` part of the range also accepts Hono majors that don't exist yet, so that a new one doesn't block your install. It isn't a promise that they work. hono-feed uses only a small part of Hono's API, and a weekly CI run tests it with the newest releases and prereleases of Hono. If a new major breaks something, the fix comes in a new version of hono-feed.
:::
:::kiritan{locale=ja}
> [Hono](https://hono.dev) で RSS、Atom、JSON Feed を仕様どおりに配信するためのライブラリです。

フィードの配信は簡単そうに見えて、細かいところで間違えやすいものです。日付は仕様ごとに決まった形式で書き、テキストは XML エスケープし、条件付きリクエストには `304` を返す必要があります。リーダーによって、`Accept` ヘッダーで求めるフォーマットも違います。`hono-feed` はこれらをまとめて処理します。フィードの内容を一度書けば、正しい HTTP の `Response` が返ります。

> [!NOTE]
> 実行時の依存はなく、Web 標準の API だけを使っています。そのため Cloudflare Workers、Deno、Bun、Node.js など、Hono が動く環境ならどこでも動きます。`hono` は peer dependency で、v4 と v5 に対応しています (`^4 || ^5.0.0-0 || >=5`)。hono-feed 自体は Node.js 20 以上で動きます。Hono v5 は ESM 専用で Node.js 22.12 以上が必要ですが、このバージョンの Node.js なら `require()` でも読み込めます。Node.js 20 では Hono v4 を使ってください。
>   
> 範囲の `>=5` には、まだリリースされていない Hono のメジャーバージョンも含まれます。新しいメジャーバージョンが出たときに、インストールできなくなるのを防ぐためです。動作を保証するものではありません。hono-feed が使う Hono の API はごく一部で、CI でも毎週、Hono の最新のリリースとプレリリースを使ってテストしています。新しいメジャーバージョンで問題が起きた場合は、hono-feed の新しいバージョンで修正します。
:::

:::kiritan{locale=en}
## Why hono-feed?

Hono has no feed helper, so the usual options are to write the XML by hand, or to use a general feed library and build the HTTP handling around it. hono-feed replaces both.

### vs. hand-rolling the XML
:::
:::kiritan{locale=ja}
## なぜ hono-feed か

Hono にはフィード用のヘルパーがありません。そのため、XML を手書きするか、汎用のフィードライブラリを使って HTTP の処理を自分で書くことになります。hono-feed は、そのどちらの代わりにも使えます。

### 手書き XML との比較
:::

```ts
import { Hono } from 'hono'

const app = new Hono()

// Before — fine in a demo, fragile in production
app.get('/feed', (c) => {
  const items = posts
    .map(
      (p) => `<item>
      <title>${p.title}</title>
      <link>${p.url}</link>
      <pubDate>${p.date.toUTCString()}</pubDate>
      <description>${p.body}</description>
    </item>`,
    )
    .join('')

  const xml = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <title>Example Blog</title>
  ${items}
</channel></rss>`

  return c.body(xml, 200, { 'Content-Type': 'application/rss+xml' })
})
```

:::kiritan{locale=en}
A title containing `&` or `<` makes the XML invalid, and `toUTCString()` doesn't quite produce the RFC 822 date RSS expects. There is also no Atom or JSON output, no `ETag` / `304`, no `HEAD` handling and no caching headers.
:::
:::kiritan{locale=ja}
タイトルに `&` や `<` が含まれると、XML として不正になります。`toUTCString()` の出力は、RSS が求める RFC 822 形式の日付と厳密には一致しません。Atom や JSON の出力もなく、`ETag` / `304`、`HEAD` リクエストへの対応、キャッシュヘッダーもありません。
:::

```ts
import { Hono } from 'hono'
import { serveFeed } from 'hono-feed'

const app = new Hono()

// After — correct by construction, and shorter
app.get('/feed', (c) =>
  serveFeed(c, {
    options: { title: 'Example Blog', link: 'https://example.com/', author: { name: 'You' } },
    items: posts.map((p) => ({ title: p.title, link: p.url, published: p.date, content: p.body })),
  }),
)
```

:::kiritan{locale=en}
### vs. a feed library

Libraries like [`feed`](https://github.com/jpmonette/feed) or [`rss`](https://github.com/dylang/node-rss) handle escaping and date formats, but they return a *string*. You still write the HTTP handling yourself:
:::
:::kiritan{locale=ja}
### フィードライブラリとの比較

[`feed`](https://github.com/jpmonette/feed) や [`rss`](https://github.com/dylang/node-rss) のようなライブラリは、エスケープや日付形式を処理します。ただし返すのは*文字列*なので、HTTP の処理は自分で書く必要があります。
:::

```ts
import { Hono } from 'hono'
import { Feed as FeedKit } from 'feed'

const app = new Hono()

// Before — the library builds the document; you build the response
app.get('/feed', (c) => {
  const feed = new FeedKit({
    title: 'Example Blog',
    id: 'https://example.com/',
    link: 'https://example.com/',
    copyright: '',
  })
  for (const p of posts) {
    feed.addItem({ title: p.title, link: p.url, date: p.date, content: p.body })
  }

  // Format choice, Content-Type, negotiation, ETag/304, HEAD and caching are all up to you:
  return c.body(feed.rss2(), 200, { 'Content-Type': 'application/rss+xml' })
})
```

:::kiritan{locale=en}
With hono-feed, this is the same single `serveFeed` call as the previous example, and negotiation, `304` and caching come with it.

Portability is the other difference. Many feed libraries are written for Node.js and use its built-in modules (`Buffer`, `stream`, `fs`), directly or through their dependencies. On Cloudflare Workers, Vercel Edge, Deno or Bun, that can mean adding polyfills, enabling a `nodejs_compat` flag, or not running at all. hono-feed has **no dependencies** and uses only Web Standard APIs, so the same code runs unchanged on all of them.

| | Hand-rolled | A feed library | hono-feed |
| --- | --- | --- | --- |
| XML escaping & date formats | your job | handled | handled |
| RSS + Atom + JSON | one format, more routes | usually all three | all three, negotiated |
| HTTP layer (negotiation, `ETag` / `304`, `HEAD`, caching) | DIY | DIY | built in |
| Output | a string | a string | a `Response` |
| Workers / Vercel / Deno / Bun / Node | up to your code | depends on its deps | runs everywhere (Web Standard) |
:::
:::kiritan{locale=ja}
hono-feed なら、前の例と同じ `serveFeed` の呼び出し 1 つで済み、ネゴシエーション、`304`、キャッシュも処理されます。

もう 1 つの違いは、動く環境の広さです。多くのフィードライブラリは Node.js 向けに書かれていて、`Buffer`、`stream`、`fs` などの組み込みモジュールを、直接または依存パッケージを通して使います。Cloudflare Workers、Vercel Edge、Deno、Bun では、ポリフィルの追加や `nodejs_compat` フラグの有効化が必要になったり、そもそも動かなかったりします。hono-feed は**依存がなく**、Web 標準の API だけを使うので、同じコードがどの環境でもそのまま動きます。

| | 手書き | フィードライブラリ | hono-feed |
| --- | --- | --- | --- |
| XML エスケープと日付形式 | 自分で対応 | 対応済み | 対応済み |
| RSS + Atom + JSON | 1 形式ごとにルートが増える | たいてい 3 つとも対応 | 3 つとも対応、ネゴシエーション付き |
| HTTP の層 (ネゴシエーション、`ETag` / `304`、`HEAD`、キャッシュ) | 自前 | 自前 | 組み込み済み |
| 出力 | 文字列 | 文字列 | `Response` |
| Workers / Vercel / Deno / Bun / Node | コード次第 | 依存パッケージ次第 | どこでも動く (Web 標準) |
:::

:::kiritan{locale=en}
## Install
:::
:::kiritan{locale=ja}
## インストール
:::

```sh
npm install hono-feed # or: pnpm add hono-feed / bun add hono-feed
```

:::kiritan{locale=en}
The examples below use ESM `import`. With CommonJS, `require('hono-feed')` and every subpath (`hono-feed/renderer`, `hono-feed/discovery`, …) export the same names.
:::
:::kiritan{locale=ja}
以降の例は ESM の `import` で書いています。CommonJS でも、`require('hono-feed')` や各サブパス (`hono-feed/renderer`、`hono-feed/discovery` など)から同じ名前を読み込めます。
:::

:::kiritan{locale=en}
## Quick start

Build a feed, add your items, and hand it to `serveFeed`:
:::
:::kiritan{locale=ja}
## クイックスタート

フィードを作り、記事を追加して、`serveFeed` に渡します。
:::

```ts
import { Hono } from 'hono'
import { Feed, serveFeed } from 'hono-feed'

const app = new Hono()

app.get('/feed', (c) => {
  const feed = new Feed({
    title: 'Example Blog',
    link: 'https://example.com/',
    description: 'Notes and writing',
    author: { name: 'You' }, // Atom requires an author on the feed or on every item
    updated: new Date(),
  })

  feed.addItem({
    title: 'Hello, world',
    link: 'https://example.com/hello',
    published: new Date('2026-06-29'),
    content: '<p>My first post.</p>',
  })

  // Looks at the Accept header and replies with RSS, Atom or JSON (RSS by default).
  return serveFeed(c, feed)
})

export default app
```

:::kiritan{locale=en}
This one endpoint serves all three formats without extra routes. A feed reader gets RSS, and a client that asks for `application/json` gets JSON Feed.

To pass plain data instead of using the builder, give `serveFeed` an object:
:::
:::kiritan{locale=ja}
このエンドポイント 1 つで、ルートを増やさずに 3 つのフォーマットを配信できます。フィードリーダーには RSS が、`application/json` を求めるクライアントには JSON Feed が返ります。

ビルダーを使わずにデータをそのまま渡す場合は、オブジェクトを `serveFeed` に渡します。
:::

```ts
return serveFeed(c, { options: { title: 'Example Blog', updated: new Date() }, items: [] })
```

:::kiritan{locale=en}
For complete apps that you can run, see the [examples](examples/README.md): content negotiation, a podcast, feed discovery with OPML, and WebSub.

## Choosing the format

By default the format is negotiated. To pin an endpoint to one format, as with the classic `/rss.xml`, `/atom.xml` and `/feed.json`, set `format`:
:::
:::kiritan{locale=ja}
そのまま実行できるアプリは[サンプル](examples/README.ja.md)にあります。フォーマットの自動選択、ポッドキャスト、フィードの発見と OPML、WebSub の 4 つです。

## フォーマットの選び方

既定では、フォーマットはネゴシエーションで決まります。`/rss.xml`、`/atom.xml`、`/feed.json` のように、エンドポイントごとにフォーマットを固定したい場合は `format` を指定します。
:::

```ts
import { Hono } from 'hono'
import { serveFeed } from 'hono-feed'

const app = new Hono()

// `buildFeed()` stands for your own function that returns a Feed (or `{ options, items }`).
app.get('/rss.xml', (c) => serveFeed(c, buildFeed(), { format: 'rss' }))
app.get('/atom.xml', (c) => serveFeed(c, buildFeed(), { format: 'atom' }))
app.get('/feed.json', (c) => serveFeed(c, buildFeed(), { format: 'json' }))
```

:::kiritan{locale=en}
When `format` isn't set, `serveFeed` works through these in order until one matches:

1. `?format=rss|atom|json` in the query — only if you opt in with `detectFromQuery: true` (or just `detectFormatFromQuery: true`)
2. A URL extension like `.rss` / `.atom` / `.json` / `.xml` — on by default
3. The `Accept` header, honouring q-values
4. `defaultFormat` (which is `'rss'`)

`application/xml` and `text/xml` in the `Accept` header fit both RSS and Atom. They select Atom when `defaultFormat` is `'atom'`, and RSS otherwise. Browsers send `application/xml` too.

Negotiated responses carry `Vary: Accept`, so caches store each format separately. Pinned ones don't, since they never change with the header.

### Choosing a version from the query

`detectFromQuery: true` also lets `?version=` choose the version. The value is read as the version type of the chosen format: `RssVersion` for `rss`, `AtomVersion` for `atom` and `JsonFeedVersion` for `json`. A version set in code, such as `rssVersion` in `serveFeed(...)`, always takes precedence over the query.
:::
:::kiritan{locale=ja}
`format` を指定しない場合、`serveFeed` は次の順に確認し、最初に一致したものを使います。

1. クエリの `?format=rss|atom|json`。`detectFromQuery: true` (または `detectFormatFromQuery: true` だけ)で有効にした場合のみ
2. `.rss` / `.atom` / `.json` / `.xml` のような URL の拡張子。既定で有効
3. `Accept` ヘッダー (q 値を考慮)
4. `defaultFormat` (既定は `'rss'`)

`Accept` ヘッダーの `application/xml` と `text/xml` は RSS と Atom のどちらにも当てはまります。`defaultFormat` が `'atom'` なら Atom、それ以外なら RSS を選びます。ブラウザーの `Accept` ヘッダーにも `application/xml` が含まれます。

ネゴシエーションしたレスポンスには `Vary: Accept` が付くので、キャッシュはフォーマットごとに分けて保存されます。フォーマットを固定したエンドポイントは、ヘッダーで内容が変わらないので付きません。

### クエリでバージョンを選ぶ

`detectFromQuery: true` にすると、`?version=` でバージョンも選べるようになります。値は、決まったフォーマットのバージョンの型として解釈します。`rss` なら `RssVersion`、`atom` なら `AtomVersion`、`json` なら `JsonFeedVersion` です。`serveFeed(...)` に渡した `rssVersion` などのように、コードで指定したバージョンは常にクエリより優先されます。
:::

```ts
app.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true }))
// GET /feed?format=rss&version=0.91
```

:::kiritan{locale=en}
A value outside the accepted set (see [Feed versions](#feed-versions)) answers `400 Bad Request`. A valid value that the feed data can't satisfy, such as `?version=0.91` without `language` or `?format=atom` without an author, answers `422 Unprocessable Entity` instead of throwing, because the request caused the failure. The same failure with a format or version set in code still throws, because that is a bug in the route. Data that is invalid in every format, such as a missing feed title, always throws. Both error responses send `Cache-Control: no-store` whatever `cacheControl` says, because the same URL can succeed once the feed data changes.

`detectFromQuery` turns on both `detectFormatFromQuery` and `detectVersionFromQuery`. Set one of them instead to detect only the format or only the version:
:::
:::kiritan{locale=ja}
受け付ける値 ([フィードのバージョン](#フィードのバージョン)を参照)以外には `400 Bad Request` を返します。値は有効でもフィードのデータが条件を満たさない場合、たとえば `language` がないのに `?version=0.91` を指定した場合や、`author` がないのに `?format=atom` を指定した場合は、例外を投げずに `422 Unprocessable Entity` を返します。原因がリクエストにあるためです。コードで指定したフォーマットやバージョンが同じ理由で失敗したときは、ルートの不具合なので例外を投げます。フィードのタイトルがないなど、どのフォーマットでも不正なデータの場合は常に例外を投げます。どちらのエラーレスポンスも、`cacheControl` の設定にかかわらず `Cache-Control: no-store` を付けます。フィードのデータが変われば、同じ URL でも成功するようになるためです。

`detectFromQuery` は `detectFormatFromQuery` と `detectVersionFromQuery` の両方を有効にします。フォーマットだけ、またはバージョンだけを検出したい場合は、どちらか一方を指定します。
:::

```ts
// Only ?format= is honoured; ?version= (if present) is ignored.
app.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFormatFromQuery: true }))
```

:::kiritan{locale=en}
Both query parameter names can be changed, for example to keep URLs short:
:::
:::kiritan{locale=ja}
どちらのクエリパラメーター名も変更できます。たとえば URL を短くしたいときに使えます。
:::

```ts
app.get('/feed', (c) =>
  serveFeed(c, buildFeed(), {
    detectFromQuery: true,
    formatQueryParam: 'f',
    versionQueryParam: 'v',
  }),
)
// GET /feed?f=rss&v=0.91
```

:::kiritan{locale=en}
## Cache-Control

`cacheControl` accepts the header value as a string. Hand-written directives are easy to get subtly wrong, with a missing comma or a misspelled directive, so it also accepts a `CacheControlDirectives` object:
:::
:::kiritan{locale=ja}
## Cache-Control

`cacheControl` には、ヘッダーの値を文字列で渡せます。ただ、ディレクティブを手書きすると、カンマの付け忘れや綴りの誤りに気づきにくいので、`CacheControlDirectives` オブジェクトも受け付けます。
:::

```ts
app.get('/feed', (c) =>
  serveFeed(c, buildFeed(), {
    cacheControl: { public: true, maxAge: 600, staleWhileRevalidate: 60 },
  }),
)
// Cache-Control: public, max-age=600, stale-while-revalidate=60
```

| Field | Directive |
| --- | --- |
| `public` / `private` | `public` / `private` |
| `noStore` / `noCache` | `no-store` / `no-cache` |
| `maxAge` / `sMaxAge` | `max-age=<n>` / `s-maxage=<n>` |
| `mustRevalidate` / `proxyRevalidate` | `must-revalidate` / `proxy-revalidate` |
| `immutable` | `immutable` |
| `staleWhileRevalidate` / `staleIfError` | `stale-while-revalidate=<n>` / `stale-if-error=<n>` |

:::kiritan{locale=en}
`false` omits the header.

Prefer the object when its fields cover what you need, since it can't misspell a directive or drop a comma. The string form remains fully supported; use it for directives and vendor extensions that `CacheControlDirectives` doesn't have.

## Extra response headers

`serveFeed` sends `Content-Language` in every format when the feed's `language` is a valid language tag, such as `en-US`. An invalid one, such as `en_US`, only leaves the header out. Three options change that header or add others:

- `contentLanguage` overrides `Content-Language` with a language tag or a comma-separated list, such as `'en-US'` or `'en, ja'`, and throws for an invalid tag. `false` omits the header. Set it together with `etagFrom` if a `304` should carry the header too, because that `304` is answered before the feed's `language` is known.
- `robots` sends `X-Robots-Tag`. `robots: 'noindex'` keeps the feed out of search results, while readers can still fetch it.
- `contentDisposition` sends `Content-Disposition`. Pass `{ filename: 'feed.xml' }` for `inline; filename="feed.xml"`, add `type: 'attachment'` to make browsers download the feed instead of rendering it, or pass a raw string to send it as-is. A non-ASCII filename also gets an RFC 8187 `filename*`. Control characters in any of these values throw, so a value taken from user input can't split the header.

```ts
serveFeed(c, input, {
  robots: 'noindex',
  contentDisposition: { filename: 'feed.xml', type: 'attachment' },
})
```

For CORS, use `hono/cors`; it already covers a feed fetched from a browser.

## Skipping work on a 304

By default, `serveFeed` computes the ETag from the serialized body, so it can answer `304` only *after* your code has built the whole feed. If `input` comes from a database, every poll that finds nothing new still runs the query, and feed readers poll often.

Two options avoid that, and they can be combined:

- `etagFrom` returns a value that is cheap to get before serializing, such as a content revision or a `max(updated_at)` result. `serveFeed` compares it with `If-None-Match` *before* touching `input`, and answers `304` right away on a match.
- A lazy `input`, a function `(): FeedInput | Feed | Promise<...>` in place of the value, is called only when a response body is needed, so it never runs when `etagFrom` already answered `304`.
:::
:::kiritan{locale=ja}
`false` を指定すると、ヘッダーを送りません。

必要なディレクティブがオブジェクトの項目でそろうなら、オブジェクト形式をおすすめします。ディレクティブ名の誤りやカンマの付け忘れが起きないためです。文字列形式も引き続きサポートしています。`CacheControlDirectives` にないディレクティブやベンダー拡張は、文字列で指定してください。

## 追加のレスポンスヘッダー

`serveFeed` は、フィードの `language` が `en-US` のような正しい言語タグなら、どのフォーマットでも `Content-Language` を送ります。`en_US` のような不正な値の場合は、ヘッダーを付けないだけでフィードはそのまま返します。次の 3 つのオプションで、このヘッダーを変えたり、ほかのヘッダーを追加したりできます。

- `contentLanguage` は、`Content-Language` を `'en-US'` のような言語タグや、`'en, ja'` のようなカンマ区切りの一覧で上書きします。不正なタグを渡すと例外を投げます。`false` を渡すとヘッダーを送りません。`etagFrom` による `304` はフィードの `language` が分かる前に返るので、その `304` にもヘッダーを付けたい場合は、このオプションを指定します。
- `robots` は `X-Robots-Tag` を送ります。`robots: 'noindex'` を指定すると、フィードは検索結果に出なくなり、リーダーからは引き続き取得できます。
- `contentDisposition` は `Content-Disposition` を送ります。`{ filename: 'feed.xml' }` なら `inline; filename="feed.xml"` になります。`type: 'attachment'` を追加すると、ブラウザーで表示せずダウンロードさせます。文字列を渡した場合は、そのまま送ります。ファイル名が ASCII 以外なら、RFC 8187 の `filename*` も付きます。どの値も制御文字を含むと例外を投げるので、ユーザー入力から作った値でヘッダーが分割されることはありません。

```ts
serveFeed(c, input, {
  robots: 'noindex',
  contentDisposition: { filename: 'feed.xml', type: 'attachment' },
})
```

CORS は `hono/cors` で対応できるので、このパッケージでは扱いません。

## 304 で処理を省く

既定では、`serveFeed` はシリアライズした本文から ETag を計算します。そのため `304` を返せるのは、フィードを最後まで組み立てた*後*です。`input` をデータベースから読み込んでいる場合、新しい記事がないポーリングでも毎回クエリを実行することになります。フィードリーダーは頻繁にポーリングするので、この無駄は積み重なります。

次の 2 つのオプションで、この無駄を省けます。併用もできます。

- `etagFrom` には、シリアライズ前に低コストで取れる値を返す関数を渡します。コンテンツのリビジョンや `max(updated_at)` の結果などです。`serveFeed` は `input` に触れる*前*に、この値を `If-None-Match` と照合し、一致すればすぐに `304` を返します。
- `input` に値ではなく関数 `(): FeedInput | Feed | Promise<...>` を渡すと、レスポンスの本文が必要になったときにだけ呼ばれます。`etagFrom` で `304` を返した場合は呼ばれません。
:::

```ts
app.get('/feed', (c) =>
  serveFeed(
    c,
    () => db.getFeedInput(), // only called when a body is actually needed
    { etagFrom: () => db.getRevision() }, // cheap: no need to load the full feed
  ),
)
```

:::kiritan{locale=en}
`etagFrom` may return a value or a `Promise`. Once `etagFrom` or a lazy `input` is used, `serveFeed` returns `Response | Promise<Response>`, and its overloads give TypeScript that type automatically. A plain call, as in the other examples, still returns `Response`.

Things to know:

- Only `If-None-Match` can be checked this early, because there is no `updated` date yet for `If-Modified-Since`. RFC 9110 §13.1.3 has a request with `If-None-Match` ignore `If-Modified-Since` anyway, so the common revalidation case is covered. A request with only `If-Modified-Since` resolves `input` as usual.
- On a miss, the `etagFrom` value becomes the response's `ETag`, and the `etag` option is ignored. It is used as-is or wrapped in `W/"…"` by the same rule as a custom `etag` function. A tag that contains `"`, a space, a control character or a character outside Latin-1 throws, quoted or not, since it would be a malformed ETag ([RFC 9110 §8.8.3](https://www.rfc-editor.org/rfc/rfc9110#section-8.8.3)).
- `strictAccept`'s `406` and an invalid `?version=`'s `400` are both resolved before `etagFrom` or `input` are ever touched.

## Sharing options with middleware

Instead of repeating the same options on every route, set them once with `feedMiddleware`. Each call can still override them.
:::
:::kiritan{locale=ja}
`etagFrom` は値でも `Promise` でも返せます。`etagFrom` か関数の `input` を使うと、`serveFeed` の戻り値の型は `Response | Promise<Response>` になります。この型はオーバーロードで決まるので、TypeScript が自動で判別します。ほかの例のような通常の呼び出しは、引き続き `Response` を返します。

注意点は次のとおりです。

- この段階で確認できるのは `If-None-Match` だけです。`If-Modified-Since` と比べる `updated` の日付が、まだないためです。RFC 9110 §13.1.3 では、`If-None-Match` を含むリクエストは `If-Modified-Since` を無視するので、よくある再検証はこれで処理できます。`If-Modified-Since` だけを持つリクエストでは、通常どおり `input` を解決します。
- 一致しなかった場合は、`etagFrom` の値がレスポンスの `ETag` になります (`etag` オプションは無視されます)。値をそのまま使うか `W/"…"` で包むかは、独自の `etag` 関数と同じ規則です。値に `"`、空白、制御文字、Latin-1 の範囲外の文字が含まれていると、引用符で囲んであっても例外を投げます。ETag として不正な形になるためです ([RFC 9110 §8.8.3](https://www.rfc-editor.org/rfc/rfc9110#section-8.8.3))。
- `strictAccept` による `406` と、不正な `?version=` による `400` は、`etagFrom` や `input` に触れる前に判定されます。

## ミドルウェアでオプションを共有する

すべてのルートに同じオプションを書く代わりに、`feedMiddleware` で一度だけ設定できます。呼び出しごとに上書きもできます。
:::

```ts
import { Hono } from 'hono'
import { feedMiddleware, type FeedMiddlewareEnv } from 'hono-feed'

const app = new Hono<FeedMiddlewareEnv>()

app.use('*', feedMiddleware({ cacheControl: 'public, max-age=600' }))

// c.var.serveFeed already has the options above.
app.get('/feed', (c) => c.var.serveFeed(buildFeed()))
```

:::kiritan{locale=en}
## Using `c.render()`

If you prefer Hono's renderer pattern, `feedRenderer` connects `serveFeed` to `c.render`, the way `jsxRenderer` does for HTML. Pass it as route middleware and return `c.render(input)`:
:::
:::kiritan{locale=ja}
## `c.render()` を使う

Hono のレンダラーの書き方に合わせたい場合は、`feedRenderer` を使うと `c.render` から `serveFeed` を呼べます。`jsxRenderer` が HTML で行うのと同じ仕組みです。ルートのミドルウェアとして渡し、`c.render(input)` を返してください。
:::

```ts
import { Hono } from 'hono'
import { feedRenderer } from 'hono-feed/renderer'

const app = new Hono()

app.get('/feed', feedRenderer({ baseUrl: 'https://example.com' }), (c) =>
  c.render(buildFeed(), { format: 'atom' }),
)
```

:::kiritan{locale=en}
> [!NOTE]
> `feedRenderer` augments Hono's global `ContextRenderer` type, so importing `hono-feed/renderer` anywhere makes `c.render()` accept a feed across your whole project. `jsxRenderer` makes the same trade-off. Because it has its own entry point, the augmentation applies only if you import it. To keep the helper scoped to a route, use [`feedMiddleware`](#sharing-options-with-middleware) instead.

## Static site generation

Hono's [`toSSG`](https://hono.dev/docs/helpers/ssg) can write feeds to files at build time. It picks the file extension from the response's `Content-Type` but doesn't know the feed MIME types, so without a mapping a JSON feed would be saved as `feed.json.html`. `feedExtensionMap` maps them to `.xml` (RSS and Atom) and `.json`. Merge it with Hono's `defaultExtensionMap`, because `toSSG` replaces its own map with the one you pass:
:::
:::kiritan{locale=ja}
> [!NOTE]
> `feedRenderer` は Hono のグローバルな `ContextRenderer` 型を拡張します。そのため、どこかで `hono-feed/renderer` を import すると、プロジェクト全体で `c.render()` がフィードを受け取る型になります。`jsxRenderer` も同じトレードオフを持っています。専用のエントリーポイントに分けてあるので、型の拡張は import したときだけ有効になります。ヘルパーを使えるルートを限りたい場合は、代わりに [`feedMiddleware`](#ミドルウェアでオプションを共有する) を使ってください。

## 静的サイト生成

Hono の [`toSSG`](https://hono.dev/docs/helpers/ssg) を使うと、ビルド時にフィードをファイルとして書き出せます。`toSSG` はレスポンスの `Content-Type` からファイルの拡張子を決めますが、フィードの MIME タイプを知らないため、対応づけがないと JSON のフィードが `feed.json.html` として保存されます。`feedExtensionMap` は、これらを `.xml` (RSS と Atom)と `.json` に対応づけます。`toSSG` は渡されたマップを自身のマップの代わりに使うので、Hono の `defaultExtensionMap` と合成して渡してください。
:::

```ts
import { Hono } from 'hono'
import { defaultExtensionMap, toSSG } from 'hono/ssg'
import { feedExtensionMap, serveFeed } from 'hono-feed'

const app = new Hono()
app.get('/rss', (c) => serveFeed(c, buildFeed(), { format: 'rss' })) // -> rss.xml
app.get('/feed.json', (c) => serveFeed(c, buildFeed(), { format: 'json' })) // -> feed.json

await toSSG(app, fs, { extensionMap: { ...defaultExtensionMap, ...feedExtensionMap } })
```

:::kiritan{locale=en}
## What goes in a feed

`new Feed(options)` describes the channel, and `feed.addItem(item)` adds an entry. Only the feed's `title` is required in every format. The other fields are optional in the shared model, and each maps to the matching field of every format. Each format also checks the fields *its own spec* requires (see the table after the example).
:::
:::kiritan{locale=ja}
## フィードに含める内容

`new Feed(options)` でチャンネルの情報を指定し、`feed.addItem(item)` で記事を追加します。どのフォーマットでも必須なのは、フィードの `title` だけです。ほかの項目は共通モデルでは省略可能で、各フォーマットの対応する項目に変換されます。さらに各フォーマットは、*その仕様*が必須とする項目があるかを確認します (例の後の表を参照)。
:::

```ts
import { Feed } from 'hono-feed'

const feed = new Feed({
  title: 'Example Blog', // required
  link: 'https://example.com/',
  description: 'Notes and writing',
  language: 'en',
  author: { name: 'Ada', email: 'ada@example.com' },
  updated: new Date(),
})

feed.addItem({
  title: 'Hello, world',
  link: 'https://example.com/hello',
  description: 'A short summary',
  content: '<p>The full HTML body.</p>',
  published: new Date('2026-06-29'),
  categories: [{ term: 'intro' }],
})
```

:::kiritan{locale=en}
Rather than emit a document that violates its spec, `serveFeed` checks these requirements first and throws a `TypeError` when one is missing:

| Format | The feed needs | Every item needs |
| --- | --- | --- |
| RSS | `link` (falls back to `feedUrl`, then the request URL) | `title` or `description` |
| Atom | an `author` (here, or on every item) · `updated` when there are no items · `id` must be an absolute IRI | `id` or `link` (ids must be absolute IRIs) · `updated` or `published` · `link`, `content` or `contentText` |
| JSON Feed | — | `id` or `link` · `content`, `contentText` or `description` |

Deprecated versions add a few more, such as `language` for RSS 0.91, with equally specific error messages.

An item can go without a `title`, as short posts on a microblog do. RSS 2.0 and JSON Feed leave the title out, and Atom emits an empty `<title>`, because its spec requires the element. In RSS, such an item needs a `description`: `content` alone doesn't satisfy the spec. RSS 0.90, 0.91, 1.0 and 1.1 require a title on every item, so they throw without one.

`Enclosure.length` is optional in the shared model, but RSS's `<enclosure>` requires the attribute. When it's unset, RSS emits `length="0"`, following the RSS Best Practices Profile ("If the length of an enclosure cannot be determined, a publisher SHOULD use a length of zero"). JSON Feed omits `size_in_bytes` instead, since it's optional there.

An item can have several enclosures. RSS keeps only the first, as the RSS Best Practices Profile recommends one per item. Atom limits only `rel="alternate"` links ([RFC 4287 §4.1.2](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.2)), so it emits a `<link rel="enclosure">` for each one, and JSON Feed lists them all in `attachments`.

Set `contentText` to give an item a plain-text body besides its `description` (the summary) and `content` (the HTML body). JSON Feed emits it as `content_text`, next to `content_html` when both are set. Atom allows one content element per entry ([RFC 4287 §4.1.2](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.2)), so it emits `<content type="text">` only when `content` is unset. RSS leaves it out, because its body fields hold HTML.

`description` may contain HTML. RSS readers display it as HTML, and Atom marks the `<summary>` as HTML when the text has a tag or a character reference such as `&amp;`. JSON Feed defines `summary` as plain text, so readers may show the tags.

An item's `comments` URL becomes `<comments>` in RSS 2.0 and `<link rel="replies">` (RFC 4685) in Atom 1.0; JSON Feed has no equivalent.

Set `commentCount` to also say how many comments an item has. It becomes `<slash:comments>` in RSS 2.0 and `<thr:total>` (RFC 4685) in Atom 1.0, with the namespace declared automatically; JSON Feed has no equivalent. A new count changes the feed's body and so its `ETag`, so readers download the whole feed again whenever a count changes.

A few more fields map to only some formats. On the feed: `favicon` becomes Atom's `<icon>` and JSON Feed's `favicon`; `generator` names the software that produced the feed in RSS 2.0 and Atom, and defaults to `'hono-feed'`; `ttl` is RSS 2.0's `<ttl>`, in minutes; `expired` and `userComment` are JSON Feed's `expired` and `user_comment`; `contributors` lists people who contributed to the feed without being its authors, as Atom `<contributor>` elements. On an item, `contributors` does the same per entry, `externalUrl` is JSON Feed's `external_url` for linkblog-style posts, and `bannerImage` is its `banner_image`. An author's `avatar` is JSON Feed's `avatar`. Fields a format has no equivalent for are left out of that format.

> [!TIP]
> hono-feed escapes XML for you but doesn't encode HTML entities. To turn arbitrary text into safe HTML for `content` or `description`, use [`he`](https://www.npmjs.com/package/he) (`he.encode(text)`) with [`@types/he`](https://www.npmjs.com/package/@types/he) for its TypeScript types.
:::
:::kiritan{locale=ja}
仕様に反するドキュメントを出力しないよう、`serveFeed` は事前にフォーマットごとの要件を確認し、満たされていなければ `TypeError` を投げます。

| フォーマット | フィードに必要なもの | 各記事に必要なもの |
| --- | --- | --- |
| RSS | `link` (なければ `feedUrl`、さらにリクエスト URL で代替) | `title` または `description` |
| Atom | `author` (フィードか、すべての記事のどちらかに) · 記事がないときは `updated` · `id` は絶対 IRI | `id` または `link` (id は絶対 IRI) · `updated` または `published` · `link`、`content`、`contentText` のいずれか |
| JSON Feed | なし | `id` または `link` · `content`、`contentText`、`description` のいずれか |

非推奨のバージョンでは、要件がいくつか増えます。たとえば RSS 0.91 では `language` が必須です。これらも同じように具体的なエラーメッセージで知らせます。

マイクロブログの短い投稿のように、記事の `title` は省略できます。省略すると、RSS 2.0 と JSON Feed ではタイトルを出力しません。Atom では仕様上 `<title>` が必須なので、空の `<title>` を出力します。RSS でタイトルを省略した記事には `description` が必要です。`content` だけでは仕様を満たしません。RSS 0.90、0.91、1.0、1.1 ではすべての記事にタイトルが必須なので、省略すると例外を投げます。

`Enclosure.length` は共通モデルでは省略可能ですが、RSS の `<enclosure>` ではこの属性が必須です。未設定の場合、RSS Best Practices Profile ("If the length of an enclosure cannot be determined, a publisher SHOULD use a length of zero")に従い、RSS は `length="0"` を出力します。JSON Feed では省略可能なので、代わりに `size_in_bytes` を出力しません。

記事には enclosure を複数設定できます。RSS Best Practices Profile は 1 記事に 1 つを推奨しているので、RSS は最初の 1 つだけを出力します。Atom で数が制限されているのは `rel="alternate"` のリンクだけなので ([RFC 4287 §4.1.2](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.2))、enclosure ごとに `<link rel="enclosure">` を出力します。JSON Feed では全部を `attachments` に入れます。

`contentText` を使うと、`description` (要約)や `content` (HTML の本文)とは別に、プレーンテキストの本文を設定できます。JSON Feed では `content_text` になり、`content` もあれば `content_html` と並べて出力します。Atom のエントリに入れられる content 要素は 1 つだけなので ([RFC 4287 §4.1.2](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.2))、`content` がないときだけ `<content type="text">` を出力します。RSS の本文の項目には HTML が入るため、RSS では出力しません。

`description` には HTML も書けます。RSS リーダーは HTML として表示します。Atom では、タグや `&amp;` のような文字参照を含むときに `<summary>` を HTML として出力します。JSON Feed の `summary` はプレーンテキストと決められているので、タグがそのまま表示されることがあります。

記事の `comments` の URL は、RSS 2.0 では `<comments>`、Atom 1.0 では `<link rel="replies">` (RFC 4685)になります。JSON Feed には対応するものがありません。

`commentCount` を設定すると、記事のコメント数も出力できます。RSS 2.0 では `<slash:comments>`、Atom 1.0 では `<thr:total>` (RFC 4685)になり、名前空間は自動で宣言されます。JSON Feed には対応するものがありません。コメント数が変わるとフィードの本文が変わり、`ETag` も変わります。そのため、数が変わるたびにリーダーはフィード全体をダウンロードし直します。

一部のフォーマットにだけ対応する項目もいくつかあります。フィード側では、`favicon` が Atom の `<icon>` と JSON Feed の `favicon` になります。`generator` はフィードを生成したソフトウェア名で、RSS 2.0 と Atom に出力され、既定値は `'hono-feed'` です。`ttl` は RSS 2.0 の `<ttl>` で、単位は分です。`expired` と `userComment` は JSON Feed の `expired` と `user_comment` です。`contributors` は著者ではない貢献者を Atom の `<contributor>` として列挙します。記事側では、`contributors` が記事ごとの貢献者、`externalUrl` がリンクブログ形式の投稿向けの JSON Feed `external_url`、`bannerImage` が `banner_image` です。著者の `avatar` は JSON Feed の `avatar` です。対応する項目がないフォーマットでは、その項目は出力されません。

> [!TIP]
> hono-feed は XML エスケープを行いますが、HTML エンティティのエンコードは行いません。任意のテキストを `content` や `description` に入れる安全な HTML に変換したいときは、[`he`](https://www.npmjs.com/package/he) (`he.encode(text)`)と、型定義の [`@types/he`](https://www.npmjs.com/package/@types/he) を使ってください。
:::

:::kiritan{locale=en}
## Absolute URLs in content

`baseUrl` turns URL *fields* (`link`, `enclosure.url`, …) into absolute URLs, but not the HTML in `content` or `description`. A feed reader has no page to resolve `<img src="/a.png">` or `<a href="/post">` against, so images and links in HTML from a CMS stop working. Set `absolutizeContent: true` in the feed options to rewrite them:

```ts
new Feed({ title: 'Blog', link: 'https://example.com/', absolutizeContent: true })
// <img src="/a.png"> -> <img src="https://example.com/a.png">
```

It resolves relative `src`, `href`, `poster` and `srcset` values in start tags against `baseUrl`. `serveFeed` defaults `baseUrl` to the request origin, and with no base at all nothing is rewritten. Text, comments, CDATA and the contents of `<script>` and `<style>` are left alone, and so is any value that is already absolute, a fragment, or another scheme such as `mailto:` or `data:`. It applies to RSS, Atom and JSON Feed, and is off by default.

## Security notes

hono-feed escapes every value for the format it goes into. Three things depend on your app:

- Sanitize HTML you didn't write yourself before you put it in `content` or `description`. hono-feed passes it on as it is, and not every feed reader removes scripts.
- Set `cacheControl` on a feed that needs a login or differs per user, for example `{ private: true, maxAge: 600 }` or `{ noStore: true }`. The default, `public, max-age=3600`, lets a CDN or proxy store the response and give it to someone else.
- Set `baseUrl` if your server accepts any `Host` header. Without it, relative URLs and the feed's own URL are built from the request, so a made-up host could end up in a cached feed.

To report a vulnerability, see [SECURITY.md](./SECURITY.md).

## Options

All options for `serveFeed(c, input, options?)`:

| Option | Type | Default | What it does |
| --- | --- | --- | --- |
| `format` | `FeedFormat` | – | Pin the format and skip negotiation |
| `defaultFormat` | `FeedFormat` | `'rss'` | Used when negotiation finds no match |
| `detectFromExtension` | `boolean` | `true` | Read the format from `.rss` / `.atom` / `.json` / `.xml` |
| `detectFromQuery` | `boolean` | `false` | Turn on both `detectFormatFromQuery` and `detectVersionFromQuery` |
| `detectFormatFromQuery` | `boolean` | `detectFromQuery` | Read the format from `?format=` |
| `detectVersionFromQuery` | `boolean` | `detectFromQuery` | Read the version from `?version=` |
| `formatQueryParam` | `string` | `'format'` | Query param name used to detect the format |
| `versionQueryParam` | `string` | `'version'` | Query param name used to detect the version |
| `strictAccept` | `boolean` | `false` | Answer `406 Not Acceptable` when the Accept header explicitly rejects every format (`q=0`), instead of falling back to `defaultFormat` |
| `cacheControl` | `string \| CacheControlDirectives \| false` | `'public, max-age=3600'` | `Cache-Control` header (see [Cache-Control](#cache-control); `false` to omit) |
| `etag` | `boolean \| ((body: string) => string)` | `true` | Send an `ETag` and answer `304` on a match: `true` for the built-in weak FNV-1a-64 hash, a function for your own tag (e.g. from a revision you already track), or `false` to omit |
| `etagFrom` | `() => string \| Promise<string>` | – | Answer `If-None-Match` from a value that is cheap to get, without resolving `input` or serializing (see [Skipping work on a 304](#skipping-work-on-a-304)) |
| `lastModified` | `boolean` | `true` | Send `Last-Modified` from `feed.updated`, or from the latest item date when it is unset |
| `baseUrl` | `string` | request origin | Base for turning relative URLs into absolute ones |
| `contentLanguage` | `string \| false` | `feed.language` | `Content-Language` header, e.g. `'en-US'`, or `false` to omit (see [Extra response headers](#extra-response-headers)) |
| `robots` | `string` | – | `X-Robots-Tag` header, e.g. `'noindex'` (see [Extra response headers](#extra-response-headers)) |
| `contentDisposition` | `string \| ContentDispositionOptions` | – | `Content-Disposition` header, e.g. `{ filename: 'feed.xml' }` (see [Extra response headers](#extra-response-headers)) |
| `pretty` | `boolean` | `false` | Indent the output for readability |
| `rssVersion` | `RssVersion` | `'2.0'` | Which RSS version / structure to emit |
| `atomVersion` | `AtomVersion` | `'1.0'` | Which Atom version to emit |
| `jsonFeedVersion` | `JsonFeedVersion` | `'1.1'` | Which JSON Feed version to emit |
| `xmlVersion` | `XmlVersion` | `'1.0'` | XML declaration version. `'1.1'` is rejected for Atom and RSS 0.90 (their specs require XML 1.0) |
| `stylesheet` | `string` | – | URL of a CSS file for people who open the feed in a browser (see [Styling a feed in the browser](#styling-a-feed-in-the-browser)) |
| `suppressDeprecationWarnings` | `boolean` | `false` | Mute warnings for deprecated versions |
:::
:::kiritan{locale=ja}
## 本文中の相対 URL を絶対化する

`baseUrl` で絶対 URL になるのは、URL を持つ*項目* (`link`、`enclosure.url` など)だけです。`content` や `description` に入れた HTML の中身は変わりません。フィードリーダーには `<img src="/a.png">` や `<a href="/post">` の基準になるページがないので、CMS から取った HTML の画像やリンクが表示できなくなります。フィードのオプションで `absolutizeContent: true` を指定すると、これらを書き換えます。

```ts
new Feed({ title: 'Blog', link: 'https://example.com/', absolutizeContent: true })
// <img src="/a.png"> -> <img src="https://example.com/a.png">
```

開始タグの中にある相対的な `src`、`href`、`poster`、`srcset` の値を、`baseUrl` を基準に書き換えます。`serveFeed` では、`baseUrl` の既定値はリクエストの origin です。基準になる URL がない場合は何も書き換えません。本文のテキスト、コメント、CDATA、`<script>` と `<style>` の中身はそのままです。すでに絶対 URL の値、フラグメント、`mailto:` や `data:` のようなほかのスキームの値も、そのまま残します。RSS、Atom、JSON Feed のすべてに適用され、既定では無効です。

## セキュリティの注意点

hono-feed は、どの値も出力先のフォーマットに合わせてエスケープします。次の 3 つはアプリ側で対応してください。

- 自分で書いたもの以外の HTML は、`content` や `description` に入れる前にサニタイズしてください。hono-feed は HTML をそのまま出力します。スクリプトを取り除かないフィードリーダーもあります。
- ログインが必要なフィードやユーザーごとに内容が変わるフィードでは、`cacheControl` を `{ private: true, maxAge: 600 }` や `{ noStore: true }` のように設定してください。既定の `public, max-age=3600` では、CDN やプロキシがレスポンスを保存し、別の人に返すことがあります。
- サーバーがどんな `Host` ヘッダーでも受け付けるなら、`baseUrl` を設定してください。設定しないと相対 URL とフィード自身の URL をリクエストから組み立てるので、偽のホスト名がキャッシュされたフィードに残るおそれがあります。

脆弱性の報告方法は [SECURITY.ja.md](./SECURITY.ja.md) を参照してください。

## オプション

`serveFeed(c, input, options?)` のオプションの一覧です。

| オプション | 型 | 既定値 | 内容 |
| --- | --- | --- | --- |
| `format` | `FeedFormat` | – | フォーマットを固定し、ネゴシエーションを行わない |
| `defaultFormat` | `FeedFormat` | `'rss'` | ネゴシエーションで一致するものがないときに使う |
| `detectFromExtension` | `boolean` | `true` | `.rss` / `.atom` / `.json` / `.xml` からフォーマットを読み取る |
| `detectFromQuery` | `boolean` | `false` | `detectFormatFromQuery` と `detectVersionFromQuery` の両方を有効にする |
| `detectFormatFromQuery` | `boolean` | `detectFromQuery` | `?format=` からフォーマットを読み取る |
| `detectVersionFromQuery` | `boolean` | `detectFromQuery` | `?version=` からバージョンを読み取る |
| `formatQueryParam` | `string` | `'format'` | フォーマットの検出に使うクエリパラメーター名 |
| `versionQueryParam` | `string` | `'version'` | バージョンの検出に使うクエリパラメーター名 |
| `strictAccept` | `boolean` | `false` | Accept ヘッダーがすべてのフォーマットを明示的に拒否している (`q=0`)とき、`defaultFormat` に戻さず `406 Not Acceptable` を返す |
| `cacheControl` | `string \| CacheControlDirectives \| false` | `'public, max-age=3600'` | `Cache-Control` ヘッダー ([Cache-Control](#cache-control) を参照。`false` で省略) |
| `etag` | `boolean \| ((body: string) => string)` | `true` | `ETag` を送り、一致したら `304` を返す。`true` は組み込みの弱い FNV-1a-64 ハッシュ、関数は独自のタグ (すでに管理しているリビジョンなど)、`false` は送らない |
| `etagFrom` | `() => string \| Promise<string>` | – | `input` の解決やシリアライズをせずに、低コストで取れる値で `If-None-Match` に答える ([304 で処理を省く](#304-で処理を省く)を参照) |
| `lastModified` | `boolean` | `true` | `feed.updated` から `Last-Modified` を送る。未設定なら記事の最も新しい日付を使う |
| `baseUrl` | `string` | リクエストの origin | 相対 URL を絶対 URL に変換するときの基準 |
| `contentLanguage` | `string \| false` | `feed.language` | `Content-Language` ヘッダー。`'en-US'` など。`false` で省略 ([追加のレスポンスヘッダー](#追加のレスポンスヘッダー) を参照) |
| `robots` | `string` | – | `X-Robots-Tag` ヘッダー。`'noindex'` など ([追加のレスポンスヘッダー](#追加のレスポンスヘッダー) を参照) |
| `contentDisposition` | `string \| ContentDispositionOptions` | – | `Content-Disposition` ヘッダー。`{ filename: 'feed.xml' }` など ([追加のレスポンスヘッダー](#追加のレスポンスヘッダー) を参照) |
| `pretty` | `boolean` | `false` | 出力をインデントして読みやすくする |
| `rssVersion` | `RssVersion` | `'2.0'` | 出力する RSS のバージョンと構造 |
| `atomVersion` | `AtomVersion` | `'1.0'` | 出力する Atom のバージョン |
| `jsonFeedVersion` | `JsonFeedVersion` | `'1.1'` | 出力する JSON Feed のバージョン |
| `xmlVersion` | `XmlVersion` | `'1.0'` | XML 宣言のバージョン。Atom と RSS 0.90 では `'1.1'` を拒否する (仕様が XML 1.0 を要求するため) |
| `stylesheet` | `string` | – | フィードをブラウザで開いた人向けの CSS ファイルの URL ([ブラウザでの表示を整える](#ブラウザでの表示を整える)を参照) |
| `suppressDeprecationWarnings` | `boolean` | `false` | 非推奨バージョンの警告を出さない |
:::

:::kiritan{locale=en}
## Feed versions

The defaults, **RSS 2.0**, **Atom 1.0** and **JSON Feed 1.1**, are the current recommended versions, so most projects never change them. The options are typed unions, so your editor offers only valid values:
:::
:::kiritan{locale=ja}
## フィードのバージョン

既定の **RSS 2.0**、**Atom 1.0**、**JSON Feed 1.1** は現在推奨されているバージョンなので、ほとんどのプロジェクトでは変更する必要がありません。各オプションはユニオン型なので、エディターは有効な値だけを候補に出します。
:::

| Option | Accepted values | Default |
| --- | --- | --- |
| `rssVersion` | `'2.0'`, `'1.1'`, `'1.0'`, `'0.94'`, `'0.93'`, `'0.92'`, `'0.91'`, `'0.90'` | `'2.0'` |
| `atomVersion` | `'1.0'`, `'0.3'` | `'1.0'` |
| `jsonFeedVersion` | `'1.1'`, `'1'` | `'1.1'` |
| `xmlVersion` | `'1.0'`, `'1.1'` | `'1.0'` |

:::kiritan{locale=en}
If you need an older version, note that **RSS comes in two families.** `0.91` through `0.94` and `2.0` share the familiar `<rss version="…">` shape. The RDF family is a different document: `0.90` is Netscape's original "RDF Site Summary", `1.0` adds the Dublin Core and content modules, and `1.1` uses a `<Channel>` root. RSS 1.0 and 1.1 are **supported, not deprecated**; use them when a consumer specifically wants RDF.

The supported format and version lists are also exported as readonly runtime constants (`FEED_FORMATS`, `RSS_VERSIONS`, `ATOM_VERSIONS` and `JSON_FEED_VERSIONS` from `hono-feed`, plus each version list from `hono-feed/rss`, `hono-feed/atom` and `hono-feed/json`) for building format pickers, validating query parameters or generating discovery links.

> [!WARNING]
> **RSS 0.9x, Atom 0.3 and JSON Feed 1.0 are deprecated.** They still produce valid output, but each logs a coded `DeprecationWarning` once (`HONOFEED_DEP000N`; see [HONOFEED_DEP.md](HONOFEED_DEP.md) for the list), through `process.emitWarning` on Node.js or `console.warn` on edge runtimes. To silence it, set `suppressDeprecationWarnings: true` or the `HONO_FEED_NO_DEPRECATION` environment variable, or run Node.js with `--no-deprecation`.

## Podcasts

In RSS 2.0, the `podcast` field on `FeedOptions` (feed level) and `FeedItem` (episode level) adds typed podcast metadata from the iTunes namespace, which Apple Podcasts, Spotify and most directories require, and the Podcasting 2.0 namespace. `xmlns:itunes` and `xmlns:podcast` are declared automatically, and only when the feed uses a field from that namespace:
:::
:::kiritan{locale=ja}
古いバージョンを使う場合は、**RSS に 2 つの系統がある**ことに注意してください。`0.91` から `0.94` と `2.0` は、おなじみの `<rss version="…">` という形です。RDF 系統はまったく別の形のドキュメントです。`0.90` は Netscape による最初の "RDF Site Summary"、`1.0` は Dublin Core とコンテンツのモジュールを加えたもの、`1.1` は `<Channel>` をルートにしたものです。RSS 1.0 と 1.1 は**サポート対象で、非推奨ではありません**。RDF 形式を求める利用者がいる場合に使ってください。

サポートされているフォーマットとバージョンの一覧は、読み取り専用の定数としてもエクスポートされています (`hono-feed` から `FEED_FORMATS`、`RSS_VERSIONS`、`ATOM_VERSIONS`、`JSON_FEED_VERSIONS`、さらに `hono-feed/rss`・`hono-feed/atom`・`hono-feed/json` から各バージョン一覧)。フォーマット選択 UI の構築、クエリパラメーターの検証、ディスカバリーリンクの生成などに使えます。

> [!WARNING]
> **RSS 0.9x、Atom 0.3、JSON Feed 1.0 は非推奨です。** 有効な出力は引き続き生成しますが、それぞれコード付きの `DeprecationWarning` (`HONOFEED_DEP000N`。一覧は [HONOFEED_DEP.ja.md](HONOFEED_DEP.ja.md) を参照)を一度だけ出力します。出力には、Node.js では `process.emitWarning`、エッジランタイムでは `console.warn` を使います。警告を止めるには、`suppressDeprecationWarnings: true` を指定するか、環境変数 `HONO_FEED_NO_DEPRECATION` を設定するか、Node.js を `--no-deprecation` で起動します。

## ポッドキャスト

RSS 2.0 では、`FeedOptions` (フィード単位)と `FeedItem` (エピソード単位)の `podcast` フィールドで、型付きのポッドキャストのメタデータを指定できます。対象は、Apple Podcasts、Spotify、ほとんどのディレクトリが求める iTunes 名前空間と、Podcasting 2.0 名前空間です。`xmlns:itunes` と `xmlns:podcast` は、フィードがその名前空間の項目を使っているときだけ自動で宣言されます。
:::

```ts
const feed = new Feed({
  title: 'My Show',
  link: 'https://example.com/',
  podcast: {
    author: 'Ada',
    category: ['Technology'],
    explicit: false,
    image: 'https://example.com/cover.jpg',
    owner: { name: 'Ada', email: 'ada@example.com' },
    type: 'episodic',
    subtitle: 'A show about things',
    summary: 'A longer description of the show, shown in place of <description> by some apps.',
    // block/complete emit an element only when true (Apple documents the value "Yes"); false or unset emits nothing.
    block: false,
    complete: false,
    // newFeedUrl: 'https://example.com/new-feed.xml', // set only once the feed has moved
    // Podcasting 2.0:
    guid: '917393e3-1b1e-5cef-ace4-edaa54e1f810',
    locked: true,
    lockedOwner: 'ada@example.com',
    funding: [{ url: 'https://example.com/support', text: 'Support the show' }],
  },
})

feed.addItem({
  title: 'Episode 1',
  link: 'https://example.com/1',
  enclosure: { url: 'https://example.com/1.mp3', type: 'audio/mpeg' },
  podcast: {
    duration: 1800, // itunes:duration, in seconds
    episode: 1,
    season: 1,
    episodeType: 'full',
    title: 'Pilot', // itunes:title: the episode title without numbering
    block: false,
    // Podcasting 2.0:
    transcript: [{ url: 'https://example.com/1.vtt', type: 'text/vtt' }],
    chapters: { url: 'https://example.com/1-chapters.json' },
  },
})
```

:::kiritan{locale=en}
`item.podcast.duration` is optional. When it's unset, `itunes:duration` falls back to the item's `enclosure.duration` ([above](#what-goes-in-a-feed)), so you don't have to repeat the duration under `podcast`.

`lockedOwner` is optional too. It adds an `owner` email address to `podcast:locked`, which hosting platforms can use to verify ownership when the feed is moved. The address is visible to anyone who reads the feed, and nothing is emitted for it unless `locked` is set.

`podcast` is ignored outside RSS 2.0, since the other RSS versions, Atom and JSON Feed have nothing to map it to. A `customNamespaces` entry for `xmlns:itunes` or `xmlns:podcast` always takes precedence over the automatic declaration.

### More Podcasting 2.0 tags

Beyond `guid` / `locked` / `funding` / `transcript` / `chapters`, these [Podcasting 2.0](https://github.com/Podcastindex-org/podcast-namespace) elements are modeled:

| Element | Feed (`options.podcast`) | Episode (`item.podcast`) |
| --- | --- | --- |
| `podcast:person` | `person: [{ name, role?, group?, img?, href? }]` | same |
| `podcast:license` | `license: { identifier, url? }` | same |
| `podcast:location` | `location: { name, rel?, geo?, osm?, country? }` | same |
| `podcast:image` | `podcastImage: { href, alt?, aspectRatio?, width?, height?, type?, purpose? }` | same |
| `podcast:images` (deprecated) | `images: { srcset }` | same |
| `podcast:socialInteract` | `socialInteract: [{ protocol, uri?, accountId?, accountUrl?, priority? }]` | same |
| `podcast:chat` | `chat: { server, protocol, accountId?, space? }` | same |
| `podcast:value` | `value: { type, method, suggested?, valueRecipient: [{ name?, type, address, split, fee?, customKey?, customValue? }], valueTimeSplit? }` | same |
| `podcast:txt` | `txt: [{ value, purpose? }]` | same |
| `podcast:medium` | `medium: 'podcast' \| 'music' \| 'video' \| …` | — |
| `podcast:podping` | `usesPodping: boolean` | — |
| `podcast:updateFrequency` | `updateFrequency: { text, rrule?, dtstart?, complete? }` | — |
| `podcast:block` | `podcastBlock: [{ blocked, id? }]` | — |
| `podcast:trailer` | `trailer: [{ title, url, pubDate, length?, type?, season? }]` | — |
| `podcast:remoteItem` | `remoteItem: [{ feedGuid, feedUrl?, itemGuid?, medium?, title? }]` | — |
| `podcast:podroll` | `podroll: [{ feedGuid, feedUrl?, … }]` | — |
| `podcast:liveItem` | `liveItem: [{ status, start, end?, …item fields }]` | — |
| `podcast:publisher` | `publisher: { feedGuid, feedUrl?, title? }` | — |
| `podcast:season` | — | `podcastSeason: { number, name? }` |
| `podcast:episode` | — | `podcastEpisode: { number, display? }` |
| `podcast:soundbite` | — | `soundbite: [{ startTime, duration, title? }]` |
| `podcast:contentLink` | — | `contentLink: [{ href, text }]` |
| `podcast:alternateEnclosure` | — | `alternateEnclosure: [{ type, source: [{ uri, contentType? }], length?, bitrate?, height?, lang?, title?, rel?, codecs?, default?, integrity? }]` |

```ts
feed.addItem({
  title: 'Episode 12.5',
  link: 'https://example.com/12-5',
  podcast: {
    person: [{ name: 'Ann Host', role: 'host', img: '/ann.jpg' }],
    license: { identifier: 'CC-BY-4.0' },
    podcastSeason: { number: 2, name: 'Race to Mars' },
    podcastEpisode: { number: 12.5, display: 'Ch.12.5' },
    soundbite: [
      { startTime: 73.5, duration: 42.25, title: 'Why this matters' },
      { startTime: 180, duration: 30 },
    ],
  },
})
```

URLs (`img`, `href`, the license `url`, `uri`, `accountUrl`, the trailer `url`, `feedUrl`) are resolved against `baseUrl`. `location` and `podcastImage` take one entry or an array. A `location` with `rel: 'subject'` is what the content is about, and one with `rel: 'creator'` is where it was made. `podcastImage` is separate from `image`, which is `itunes:image`. `podcastBlock` is likewise separate from `block`, which is `itunes:block`. It can name one platform per entry with an `id` from the [service slug list](https://github.com/Podcastindex-org/podcast-namespace/blob/main/serviceslugs.txt): `[{ blocked: true }, { blocked: false, id: 'google' }]` blocks every platform except Google. The namespace deprecated `podcast:images` in favor of `podcast:image`, so setting `images` still emits the element but logs a [`HONOFEED_DEP0004`](HONOFEED_DEP.md) warning. `podcastSeason` and `podcastEpisode` are separate from the iTunes `season` and `episode` because the Podcasting 2.0 versions can carry a name or display label and a fractional number. RSS emits one `enclosure` per item; use `alternateEnclosure` to offer other versions of it, such as a video or a lower bitrate. Each version lists one or more `source` entries for the same file, and a scheme such as `ipfs:` in `uri` is kept. `integrity` is `{ type: 'sri' | 'pgp-signature', value }`. `podroll` recommends other podcasts, `publisher` points to the publisher's feed, and `remoteItem` holds the entries of a list feed, whose `medium` ends in `L` (such as `musicL`) or is `mixed`.

#### Payments (Value4Value)

`podcast:value` tells apps where listeners can send payments. A `value` on an episode replaces the one of the feed, and both take one entry or an array:

```ts
feed.addItem({
  title: 'Songs of the week',
  link: 'https://example.com/songs',
  podcast: {
    value: {
      type: 'lightning',
      method: 'lnaddress',
      suggested: '0.00000005000', // BTC per payment, as a string
      valueRecipient: [
        { name: 'Alice', type: 'lnaddress', address: 'alice@example.com', split: 95 },
        { name: 'Hosting', type: 'lnaddress', address: 'host@example.com', split: 5, fee: true },
      ],
      // From 1:00 to 4:57, 90% goes to the musician whose song is playing.
      valueTimeSplit: [
        {
          startTime: 60,
          duration: 237,
          remotePercentage: 90,
          remoteItem: { feedGuid: 'a94f5cc9-8c58-55fc-91fe-a324087a655b', itemGuid: 'song-1', medium: 'music' },
        },
      ],
    },
  },
})
```

`split` is a number of shares, not a percentage, and must be an integer. `suggested` is a string because JavaScript writes a number this small as `5e-8`. An entry of `valueTimeSplit` has either a `remoteItem` or its own `valueRecipient` list. hono-feed checks the shape of these fields, but not whether an address exists.

#### Live streams

`liveItem` announces a live stream. It takes every field of a normal item, plus `status`, `start` and `end`:

```ts
const feed = new Feed({
  title: 'My Podcast',
  link: 'https://example.com/',
  podcast: {
    liveItem: [
      {
        status: 'live', // 'pending', 'live' or 'ended'
        start: new Date('2026-09-26T07:30:00Z'),
        end: new Date('2026-09-26T09:30:00Z'),
        updated: new Date('2026-09-26T07:31:00Z'), // when you last changed this entry
        title: 'Live show',
        id: 'live-2026-09-26',
        enclosure: { url: 'https://example.com/live.mp3', type: 'audio/mpeg' },
        podcast: {
          contentLink: [{ href: 'https://example.com/live', text: 'Listen live' }], // required
        },
      },
    ],
  },
})
```

Apps go by `status`, so update it when the stream starts and ends, and set `updated` at the same time. `Last-Modified` comes from the latest date in the feed unless the feed has its own `updated`, in which case change that one. At least one `contentLink` is required, for apps that can't play the stream. Use `alternateEnclosure` next to `enclosure` to offer other formats. A live item doesn't count as an episode: `paginate()` and the `item-count` lint rule leave it out. Normal episodes can have a `contentLink` too.

## Feed discovery

Browsers and feed readers also need to *find* the feed. `hono-feed/discovery` generates the `<link rel="alternate">` tags they look for, and the equivalent HTTP `Link` header, from the same MIME type table `serveFeed` uses, so the two always agree.

For an HTML `<head>`:
:::
:::kiritan{locale=ja}
`item.podcast.duration` は省略可能です。未設定の場合、`itunes:duration` には記事の `enclosure.duration` ([前述](#フィードに含める内容))を使います。そのため、`podcast` に同じ長さを書き直す必要はありません。

`lockedOwner` も省略できます。`podcast:locked` に `owner` としてメールアドレスを付けるフィールドで、フィードの移管時に、ホスティングサービスが所有者の確認に使えます。アドレスはフィードを読む人全員に公開されます。`locked` を指定していないときは何も出力しません。

`podcast` は、RSS 2.0 以外の RSS バージョン、Atom、JSON Feed では無視されます。対応する項目がないためです。`customNamespaces` に `xmlns:itunes` や `xmlns:podcast` を指定した場合は、自動の宣言より常にそちらが優先されます。

### Podcasting 2.0 のその他のタグ

`guid` / `locked` / `funding` / `transcript` / `chapters` のほかに、次の [Podcasting 2.0](https://github.com/Podcastindex-org/podcast-namespace) の要素を扱えます。

| 要素 | フィード (`options.podcast`) | エピソード (`item.podcast`) |
| --- | --- | --- |
| `podcast:person` | `person: [{ name, role?, group?, img?, href? }]` | 同じ |
| `podcast:license` | `license: { identifier, url? }` | 同じ |
| `podcast:location` | `location: { name, rel?, geo?, osm?, country? }` | 同じ |
| `podcast:image` | `podcastImage: { href, alt?, aspectRatio?, width?, height?, type?, purpose? }` | 同じ |
| `podcast:images` (非推奨) | `images: { srcset }` | 同じ |
| `podcast:socialInteract` | `socialInteract: [{ protocol, uri?, accountId?, accountUrl?, priority? }]` | 同じ |
| `podcast:chat` | `chat: { server, protocol, accountId?, space? }` | 同じ |
| `podcast:value` | `value: { type, method, suggested?, valueRecipient: [{ name?, type, address, split, fee?, customKey?, customValue? }], valueTimeSplit? }` | 同じ |
| `podcast:txt` | `txt: [{ value, purpose? }]` | 同じ |
| `podcast:medium` | `medium: 'podcast' \| 'music' \| 'video' \| …` | なし |
| `podcast:podping` | `usesPodping: boolean` | なし |
| `podcast:updateFrequency` | `updateFrequency: { text, rrule?, dtstart?, complete? }` | なし |
| `podcast:block` | `podcastBlock: [{ blocked, id? }]` | なし |
| `podcast:trailer` | `trailer: [{ title, url, pubDate, length?, type?, season? }]` | なし |
| `podcast:remoteItem` | `remoteItem: [{ feedGuid, feedUrl?, itemGuid?, medium?, title? }]` | なし |
| `podcast:podroll` | `podroll: [{ feedGuid, feedUrl?, … }]` | なし |
| `podcast:liveItem` | `liveItem: [{ status, start, end?, …記事のフィールド }]` | なし |
| `podcast:publisher` | `publisher: { feedGuid, feedUrl?, title? }` | なし |
| `podcast:season` | なし | `podcastSeason: { number, name? }` |
| `podcast:episode` | なし | `podcastEpisode: { number, display? }` |
| `podcast:soundbite` | なし | `soundbite: [{ startTime, duration, title? }]` |
| `podcast:contentLink` | なし | `contentLink: [{ href, text }]` |
| `podcast:alternateEnclosure` | なし | `alternateEnclosure: [{ type, source: [{ uri, contentType? }], length?, bitrate?, height?, lang?, title?, rel?, codecs?, default?, integrity? }]` |

```ts
feed.addItem({
  title: 'Episode 12.5',
  link: 'https://example.com/12-5',
  podcast: {
    person: [{ name: 'Ann Host', role: 'host', img: '/ann.jpg' }],
    license: { identifier: 'CC-BY-4.0' },
    podcastSeason: { number: 2, name: 'Race to Mars' },
    podcastEpisode: { number: 12.5, display: 'Ch.12.5' },
    soundbite: [
      { startTime: 73.5, duration: 42.25, title: 'Why this matters' },
      { startTime: 180, duration: 30 },
    ],
  },
})
```

URL (`img`、`href`、ライセンスの `url`、`uri`、`accountUrl`、トレーラーの `url`、`feedUrl`)は `baseUrl` を基準に絶対 URL になります。`location` と `podcastImage` には、1 つだけ、または配列で渡します。`location` の `rel` は、内容が扱っている場所なら `'subject'`、制作した場所なら `'creator'` です。`podcastImage` は、`itunes:image` を表す `image` とは別のフィールドです。`podcastBlock` も、`itunes:block` を表す `block` とは別のフィールドです。`id` に[サービスの一覧](https://github.com/Podcastindex-org/podcast-namespace/blob/main/serviceslugs.txt)の値を指定すると、サービスごとに設定できます。たとえば `[{ blocked: true }, { blocked: false, id: 'google' }]` は、Google 以外のすべてのサービスでの公開を拒否します。`podcast:images` は Podcasting 2.0 の仕様で非推奨になり、`podcast:image` に置き換えられました。`images` を指定しても要素は引き続き出力しますが、[`HONOFEED_DEP0004`](HONOFEED_DEP.ja.md) の警告を出します。`podcastSeason` と `podcastEpisode` を iTunes の `season` と `episode` から分けているのは、Podcasting 2.0 の要素には名前や表示用のラベルと、小数の番号を指定できるためです。RSS が出力する `enclosure` は記事ごとに 1 つなので、動画や低ビットレート版などの別バージョンは `alternateEnclosure` に指定してください。バージョンごとに、同じファイルの入手先を `source` に 1 つ以上並べます。`uri` では `ipfs:` などのスキームもそのまま使えます。`integrity` は `{ type: 'sri' | 'pgp-signature', value }` です。`podroll` にはおすすめのポッドキャスト、`publisher` には配信元のフィードを指定します。`remoteItem` には、ほかのフィードや記事を集めたリスト用フィードの項目を並べます。リスト用フィードの `medium` は、`musicL` のように `L` で終わる値か `mixed` です。

#### 支払い (Value4Value)

`podcast:value` は、リスナーからの支払いの送り先をアプリに伝えます。エピソードの `value` は、フィードの `value` の代わりに使われます。どちらにも、1 つだけ、または配列で渡します。

```ts
feed.addItem({
  title: 'Songs of the week',
  link: 'https://example.com/songs',
  podcast: {
    value: {
      type: 'lightning',
      method: 'lnaddress',
      suggested: '0.00000005000', // 1 回の支払い額 (BTC)。文字列で書く
      valueRecipient: [
        { name: 'Alice', type: 'lnaddress', address: 'alice@example.com', split: 95 },
        { name: 'Hosting', type: 'lnaddress', address: 'host@example.com', split: 5, fee: true },
      ],
      // 1:00 から 4:57 までは、流れている曲の作者に 90% を送る
      valueTimeSplit: [
        {
          startTime: 60,
          duration: 237,
          remotePercentage: 90,
          remoteItem: { feedGuid: 'a94f5cc9-8c58-55fc-91fe-a324087a655b', itemGuid: 'song-1', medium: 'music' },
        },
      ],
    },
  },
})
```

`split` は割合 (%) ではなく持ち分の数で、整数で指定します。`suggested` を文字列にしているのは、これほど小さい数値を JavaScript が `5e-8` と書き出すためです。`valueTimeSplit` の各項目には、`remoteItem` か専用の `valueRecipient` のどちらか一方を指定します。hono-feed はこれらのフィールドの形式を検査しますが、送り先が実在するかは確かめません。

#### ライブ配信

`liveItem` でライブ配信を知らせます。通常の記事のすべてのフィールドに加えて、`status`、`start`、`end` を指定できます。

```ts
const feed = new Feed({
  title: 'My Podcast',
  link: 'https://example.com/',
  podcast: {
    liveItem: [
      {
        status: 'live', // 'pending', 'live' or 'ended'
        start: new Date('2026-09-26T07:30:00Z'),
        end: new Date('2026-09-26T09:30:00Z'),
        updated: new Date('2026-09-26T07:31:00Z'), // この項目を最後に変えた日時
        title: 'Live show',
        id: 'live-2026-09-26',
        enclosure: { url: 'https://example.com/live.mp3', type: 'audio/mpeg' },
        podcast: {
          contentLink: [{ href: 'https://example.com/live', text: 'Listen live' }], // 必須
        },
      },
    ],
  },
})
```

アプリは `status` を見て配信の状態を判断します。配信の開始時と終了時に `status` を更新し、`updated` も一緒に変えてください。`Last-Modified` には、フィードに含まれる最も新しい日時を使います。フィード自体に `updated` を指定している場合はその値を使うので、そちらを変えてください。配信を再生できないアプリのために、`contentLink` が 1 つ以上必要です。別の形式も提供するときは、`enclosure` と一緒に `alternateEnclosure` を指定します。ライブ配信はエピソードの数に含めないので、`paginate()` とリントの `item-count` ルールの対象になりません。`contentLink` は通常のエピソードにも指定できます。

## フィードの発見

フィードは、配信するだけでなく、ブラウザーやフィードリーダーに*見つけてもらう*必要があります。`hono-feed/discovery` は、それらが探す `<link rel="alternate">` タグと、同じ内容の HTTP の `Link` ヘッダーを生成します。`serveFeed` と同じ MIME タイプの表から作るので、両者の内容は常に一致します。

HTML の `<head>` に入れる場合は次のようにします。
:::

```ts
import { feedLinksHtml } from 'hono-feed/discovery'

app.get('/', (c) =>
  c.html(`
    <head>
      ${feedLinksHtml({ title: 'My Blog', rss: '/feed.rss', atom: '/feed.atom' })}
    </head>
  `),
)
// <link rel="alternate" type="application/rss+xml" title="My Blog" href="/feed.rss">
// <link rel="alternate" type="application/atom+xml" title="My Blog" href="/feed.atom">
```

:::kiritan{locale=en}
With `hono/jsx`, map `feedLinks()` to `<link>` elements instead of using `raw()`:
:::
:::kiritan{locale=ja}
`hono/jsx` では、`raw()` を使わずに、`feedLinks()` の結果を `<link>` 要素に変換します。
:::

```tsx
import { feedLinks } from 'hono-feed/discovery'

const FeedLinks = () => (
  <>
    {feedLinks({ title: 'My Blog', rss: '/feed.rss', atom: '/feed.atom' }).map((l) => (
      <link rel={l.rel} type={l.type} href={l.href} title={l.title} hreflang={l.hreflang} />
    ))}
  </>
)
```

:::kiritan{locale=en}
`feedLinks(options)` returns the same data as an array (`{ rel, type, href, title?, hreflang? }[]`) instead of a string, for JSX or any other template engine. Both functions accept `baseUrl` to make relative feed URLs absolute. Without it, each `href` stays as given, and the browser resolves a relative one against the current page, which is usually what you want.

For the HTTP header form ([RFC 8288](https://www.rfc-editor.org/rfc/rfc8288)), the `feedLinkHeader` middleware appends one `Link` header per configured feed, only to responses whose `Content-Type` is HTML, since a feed response doesn't need links to its other formats. A link that the response already has is not added again:
:::
:::kiritan{locale=ja}
`feedLinks(options)` は、同じデータを文字列ではなく配列 (`{ rel, type, href, title?, hreflang? }[]`)で返します。JSX など、使っているテンプレートの仕組みに合わせて使えます。どちらの関数も `baseUrl` を受け取り、相対のフィード URL を絶対 URL にできます。指定しない場合、`href` は渡した値のままです。相対 URL はブラウザーが現在のページを基準に解決するので、多くの場合はそれで問題ありません。

HTTP ヘッダーで同じことをするには ([RFC 8288](https://www.rfc-editor.org/rfc/rfc8288))、ミドルウェアの `feedLinkHeader` を使います。設定したフィードごとに `Link` ヘッダーを 1 つ追加しますが、対象は `Content-Type` が HTML のレスポンスだけです。フィードのレスポンスには、別のフォーマットへのリンクを付ける必要がないためです。レスポンスに同じリンクがすでにあれば追加しません。
:::

```ts
import { feedLinkHeader } from 'hono-feed/discovery'

app.use('*', feedLinkHeader({ rss: '/feed.rss' }))
// Link: </feed.rss>; rel="alternate"; type="application/rss+xml"
```

:::kiritan{locale=en}
To advertise several feeds in one format, or feeds with their own title or language, list them in `links`. All three functions accept it, alone or together with `rss`, `atom` and `json`:
:::
:::kiritan{locale=ja}
同じフォーマットのフィードが複数ある場合や、フィードごとにタイトルや言語が違う場合は、`links` に並べます。3 つの関数のどれでも使え、`rss` / `atom` / `json` と一緒に指定することもできます。
:::

```ts
feedLinksHtml({
  links: [
    { format: 'rss', href: '/en/feed.rss', title: 'My Blog', hreflang: 'en' },
    { format: 'rss', href: '/ja/feed.rss', title: '私のブログ', hreflang: 'ja' },
  ],
})
```

:::kiritan{locale=en}
An entry without a `title` uses the shared one, and an `hreflang` that is not a language tag throws. OPML subscription lists are not covered, because no link relation is [registered](https://www.iana.org/assignments/link-relations/) for them.
:::
:::kiritan{locale=ja}
`title` のない項目には共通の `title` を使います。`hreflang` が言語タグでない場合は例外を投げます。OPML の購読リストは、対応するリンク関係が[登録](https://www.iana.org/assignments/link-relations/)されていないため、対象外です。
:::

:::kiritan{locale=en}
## OPML

A site that publishes several feeds, or collects other people's, can offer an [OPML](http://opml.org/spec2.opml) subscription list, a file that feed readers import to subscribe to every feed at once. `serveOpml` serves it with the same caching as `serveFeed` (`Cache-Control`, a weak `ETag`, `Last-Modified` from `dateModified`, `304` and `HEAD`), and `toOPML` returns only the string:
:::
:::kiritan{locale=ja}
## OPML

複数のフィードを公開しているサイトや、ほかの人のフィードをまとめているサイトは、[OPML](http://opml.org/spec2.opml) の購読リストを提供できます。フィードリーダーがこのファイルを取り込むと、含まれるフィードをまとめて購読できます。`serveOpml` は `serveFeed` と同じキャッシュの挙動 (`Cache-Control`、弱い `ETag`、`dateModified` からの `Last-Modified`、`304`、`HEAD`)で配信し、`toOPML` は文字列だけを返します。
:::

```ts
import { serveOpml } from 'hono-feed'

app.get('/subscriptions.opml', (c) =>
  serveOpml(c, {
    title: 'My subscriptions',
    ownerName: 'Ada',
    dateModified: new Date('2026-06-29'),
    outlines: [
      { text: 'Example Blog', xmlUrl: '/feed.xml', htmlUrl: '/' }, // type defaults to "rss"
      {
        text: 'Tech', // an outline with children is a folder
        children: [{ text: 'Another', type: 'atom', xmlUrl: 'https://a.example/atom' }],
      },
    ],
  }),
)
```

:::kiritan{locale=en}
Relative `xmlUrl`, `htmlUrl`, `url` and `ownerId` values are resolved against `baseUrl` (by default the request origin), and every outline needs `text`. `feedExtensionMap` maps `text/x-opml` to `.opml`, so the route also works with [static site generation](#static-site-generation).

`serveOpml` also accepts `robots` and `contentDisposition` (see [Extra response headers](#extra-response-headers)). For example, `contentDisposition: { filename: 'subscriptions.opml', type: 'attachment' }` makes browsers download the list under that name.

The rest of OPML 2.0 is covered as well: `docs`, `expansionState`, `vertScrollState` and `windowTop` / `windowLeft` / `windowBottom` / `windowRight` for the head, and `version`, `created`, `isComment` and `isBreakpoint` for an outline. For data of your own application, use `customAttributes`:

```ts
serveOpml(c, {
  title: 'My subscriptions',
  customNamespaces: { 'xmlns:my': 'https://example.com/ns' },
  outlines: [
    { text: 'Example Blog', xmlUrl: '/feed.xml', customAttributes: { 'my:folderColor': 'blue' } },
  ],
})
```

The spec wants such names to be in a namespace, so a prefix has to be declared in `customNamespaces`. An invalid name, an undeclared prefix or a name that has its own field throws. The spec also expects at least one outline, but an empty `outlines` list is accepted, so that a user without subscriptions still gets a file.

## WebSub

[WebSub](https://www.w3.org/TR/websub/) (formerly PubSubHubbub) support has two independent parts: readers can discover your hub, and you can tell the hub about new content.

For discovery, `hub` on `FeedOptions` emits `rel="hub"` links that tell readers where to subscribe (`<atom:link rel="hub">` in RSS and Atom, `hubs` in JSON Feed):
:::
:::kiritan{locale=ja}
相対の `xmlUrl` / `htmlUrl` / `url` / `ownerId` は `baseUrl` (既定はリクエストの origin)を基準に絶対 URL になります。すべてのアウトラインに `text` が必要です。`feedExtensionMap` は `text/x-opml` を `.opml` に対応づけるので、このルートは[静的サイト生成](#静的サイト生成)でも使えます。

`serveOpml` でも `robots` と `contentDisposition` を指定できます ([追加のレスポンスヘッダー](#追加のレスポンスヘッダー) を参照)。たとえば `contentDisposition: { filename: 'subscriptions.opml', type: 'attachment' }` を指定すると、ブラウザーはその名前でリストをダウンロードします。

OPML 2.0 のほかの項目も指定できます。ヘッダー部分には `docs`、`expansionState`、`vertScrollState`、`windowTop` / `windowLeft` / `windowBottom` / `windowRight`、アウトラインには `version`、`created`、`isComment`、`isBreakpoint` があります。アプリ独自のデータには `customAttributes` を使います。

```ts
serveOpml(c, {
  title: 'My subscriptions',
  customNamespaces: { 'xmlns:my': 'https://example.com/ns' },
  outlines: [
    { text: 'Example Blog', xmlUrl: '/feed.xml', customAttributes: { 'my:folderColor': 'blue' } },
  ],
})
```

仕様では独自の属性名を名前空間に入れるよう求めているので、接頭辞は `customNamespaces` で宣言してください。不正な名前、宣言していない接頭辞、専用のフィールドがある名前を指定すると、例外を投げます。また、仕様はアウトラインが 1 つ以上あることを前提にしていますが、`outlines` には空の配列も渡せます。購読がまだないユーザーにもファイルを返せるようにするためです。

## WebSub

[WebSub](https://www.w3.org/TR/websub/) (旧 PubSubHubbub)への対応は、独立した 2 つの機能に分かれています。リーダーがハブを見つけられるようにする機能と、新しいコンテンツをハブに知らせる機能です。

ハブを見つけてもらうには、`FeedOptions` の `hub` を指定します。`rel="hub"` のリンクが出力され、リーダーは購読先が分かります (RSS と Atom では `<atom:link rel="hub">`、JSON Feed では `hubs`)。
:::

```ts
const feed = new Feed({
  title: 'My Blog',
  link: 'https://example.com/',
  hub: 'https://pubsubhubbub.appspot.com/', // or string[] for more than one hub
})
```

:::kiritan{locale=en}
`serveFeed` also sends the hub and the feed's own URL in an HTTP `Link` header (`<…>; rel="hub", <…>; rel="self"`), the header form of WebSub discovery, so hubs and subscribers can find them without parsing the document.
:::
:::kiritan{locale=ja}
`serveFeed` は、ハブとフィード自身の URL を HTTP の `Link` ヘッダー (`<…>; rel="hub", <…>; rel="self"`)でも送ります。WebSub でハブを見つけるためのヘッダー形式で、ハブや購読者はドキュメントを解析しなくても URL が分かります。
:::

:::kiritan{locale=en}
For notification, `notifyHub()` tells the hub that a feed changed, so subscribers get the update right away instead of at their next poll. WebSub §6 (Publishing) requires the publisher to do this but leaves the method open, so `notifyHub` sends the PubSubHubbub 0.4 "publish" ping that hubs in practice accept:
:::
:::kiritan{locale=ja}
ハブに知らせるには `notifyHub()` を使います。フィードが更新されたことがハブに伝わるので、購読者は次のポーリングを待たずに更新を受け取れます。WebSub §6 (Publishing) は、公開者にこの通知を求めていますが、方法は定めていません。そのため `notifyHub` は、実際のハブが受け付けている PubSubHubbub 0.4 の "publish" ping を送ります。
:::

```ts
import { notifyHub } from 'hono-feed'

const results = await notifyHub(
  'https://pubsubhubbub.appspot.com/', // hub(s) — string or string[]
  'https://example.com/feed.rss', // feed URL(s) that changed — string or string[]
)
// [{ hub: 'https://pubsubhubbub.appspot.com/', ok: true, status: 204 }]
```

:::kiritan{locale=en}
On Cloudflare Workers and other runtimes that stop work once the response is sent, pass the promise to `waitUntil`. Without it, the request to the hub can be cancelled before it completes:
:::
:::kiritan{locale=ja}
Cloudflare Workers など、レスポンスを返すと処理が打ち切られるランタイムでは、Promise を `waitUntil` に渡してください。渡さないと、ハブに届く前にリクエストが中断されることがあります。
:::

```ts
app.post('/publish', async (c) => {
  await savePost(c)
  c.executionCtx.waitUntil(notifyHub('https://pubsubhubbub.appspot.com/', 'https://example.com/feed.rss'))
  return c.text('ok')
})
```

:::kiritan{locale=en}
`notifyHub` never rejects. A non-2xx response, a network error and an aborted request (pass `{ signal }` to set a timeout) are all reported in the results, so one unreachable hub can't fail your publishing code. When the request itself fails, `status` is `0` and `error` holds what `fetch` threw. Subscribers still get the update at their next poll.

## Pagination

`paging` on `FeedOptions` implements [RFC 5005](https://www.rfc-editor.org/rfc/rfc5005) (Feed Paging and Archiving), for a feed too large to send as one document:
:::
:::kiritan{locale=ja}
`notifyHub` が返す Promise は reject されません。2xx 以外のレスポンス、ネットワークエラー、中断されたリクエスト (タイムアウトさせたいときは `{ signal }` を渡します)は、すべて戻り値の結果で知らせます。そのため、届かないハブが 1 つあっても、公開の処理全体が失敗することはありません。リクエスト自体が失敗したときは `status` が `0` になり、`fetch` が投げたエラーが `error` に入ります。どの場合も、購読者は次のポーリングで更新を受け取れます。

## ページネーション

`FeedOptions` の `paging` で、[RFC 5005](https://www.rfc-editor.org/rfc/rfc5005) (Feed Paging and Archiving)のページングとアーカイブを扱えます。1 つのドキュメントで送るには大きすぎるフィード向けです。
:::

```ts
const feed = new Feed({
  title: 'My Blog',
  link: 'https://example.com/',
  paging: {
    next: '/feed?page=3', // rel="next"
    prev: '/feed?page=1', // rel="previous" (RFC 5005's term, not "prev")
    first: '/feed?page=1', // rel="first"
    last: '/feed?page=10', // rel="last"
  },
})
```

:::kiritan{locale=en}
RSS 2.0 and Atom 1.0 emit one `atom:link` or `link` per field you set. JSON Feed maps only `next`, to `next_url`, since the spec has nothing for the others.

`paginate()` builds those links for you: it slices the items for the current page and returns `paging` to match. Pass the 1-based `page`, `perPage` and a `url(page)` function. `page` can be the raw query string value; anything unparsable means page 1, and a page past the end becomes the last page:
:::
:::kiritan{locale=ja}
RSS 2.0 と Atom 1.0 は、設定した項目ごとに `atom:link` か `link` を 1 つ出力します。JSON Feed が対応するのは `next` だけで、`next_url` になります。仕様にほかの項目に相当するものがないためです。

`paginate()` を使えば、これらのリンクを自分で組み立てずに済みます。現在のページの記事を切り出し、それに合う `paging` を返します。1 から始まる `page`、`perPage`、`url(page)` 関数を渡してください。`page` にはクエリ文字列の値をそのまま渡せます。解釈できない値はページ 1 とみなし、最後を超えたページは最後のページとして扱います。
:::

```ts
import { paginate, serveFeed } from 'hono-feed'

app.get('/feed', (c) => {
  const { items, paging } = paginate(posts, {
    page: c.req.query('page'),
    perPage: 20,
    url: (page) => `/feed?page=${page}`,
  })
  return serveFeed(c, { options: { title: 'My Blog', link: 'https://example.com/', paging }, items })
})
```

:::kiritan{locale=en}
`paginate()` needs the whole list. When a database fetches one page at a time, pass the total number of items to `paginateTotal()` instead. It takes the same options and returns the same `paging`, with an `offset` for the query in place of `items`:
:::
:::kiritan{locale=ja}
`paginate()` には記事の全件が必要です。データベースから 1 ページ分ずつ取得する場合は、代わりに記事の総数を `paginateTotal()` に渡してください。オプションと返される `paging` は `paginate()` と同じで、`items` の代わりにクエリで使う `offset` を返します。
:::

```ts
import { paginateTotal, serveFeed } from 'hono-feed'

app.get('/feed', async (c) => {
  const perPage = 20
  const { offset, paging } = paginateTotal(await db.posts.count(), {
    page: c.req.query('page'),
    perPage,
    url: (page) => `/feed?page=${page}`,
  })
  const items = await db.posts.findMany({ skip: offset, take: perPage })
  return serveFeed(c, { options: { title: 'My Blog', link: 'https://example.com/', paging }, items })
})
```

:::kiritan{locale=en}
`next` and `prev` are set only when that page exists, and `first` and `last` whenever there is more than one page. Both functions also return `page` and `totalPages`, in case you'd rather answer an out-of-range page with a 404.

Two more fields cover RFC 5005 §2 and §4. `complete` (§2) marks a document that contains the *entire* feed, and `archive` (§4) marks an archive page whose content never changes, which suits `cacheControl: { immutable: true }`. They emit `<fh:complete/>` and `<fh:archive/>`, with `xmlns:fh` declared automatically when one is set. They are mutually exclusive, and setting both throws:
:::
:::kiritan{locale=ja}
`next` と `prev` は、そのページがあるときだけ設定されます。`first` と `last` は、ページが複数あるときに設定されます。範囲外のページに 404 を返したい場合のために、どちらの関数も `page` と `totalPages` を返します。

RFC 5005 の §2 と §4 に対応する項目が、ほかに 2 つあります。`complete` (§2)は、このドキュメントが*フィード全体*を含むことを示します。`archive` (§4)は、内容が変わらないアーカイブページであることを示します。`cacheControl: { immutable: true }` と組み合わせるのに向いています。それぞれ `<fh:complete/>` と `<fh:archive/>` を出力し、どちらかを設定したときだけ `xmlns:fh` を自動で宣言します。両方を同時に設定すると例外を投げます。
:::

```ts
paging: {
  archive: true, // this page never changes; safe to cache forever
  current: '/feed', // rel="current": the document that always has the latest entries
  prevArchive: '/archive/2', // rel="prev-archive": the preceding archive page
  nextArchive: '/archive/4', // rel="next-archive": the following archive page
}
```

:::kiritan{locale=en}
`prevArchive` and `nextArchive` let a reader walk an archived feed's history page by page, which is what archive pages are for.

Like the rest of `paging`, `complete`, `archive`, `current`, `prevArchive` and `nextArchive` apply to RSS 2.0 and Atom 1.0 only; JSON Feed has nothing to map them to.

## RSS channel extras

A few `<channel>` elements have no equivalent in Atom or JSON Feed, so they are plain `FeedOptions` fields outside the shared model. Like `language` and `copyright`, they work in every `<rss version="…">` structure (0.91 through 2.0):
:::
:::kiritan{locale=ja}
`prevArchive` と `nextArchive` を使うと、リーダーはアーカイブされたフィードの履歴を 1 ページずつたどれます。アーカイブページは、もともとそのためのものです。

`paging` のほかの項目と同じく、`complete`、`archive`、`current`、`prevArchive`、`nextArchive` は RSS 2.0 と Atom 1.0 だけが対象です。JSON Feed にはこれらに対応するものがありません。

## RSS チャンネルの追加要素

`<channel>` の要素のうち、いくつかは Atom にも JSON Feed にも相当するものがありません。そのため共通モデルには含めず、`FeedOptions` の通常のフィールドとして用意しています。`language` や `copyright` と同じく、すべての `<rss version="…">` 構造 (0.91 から 2.0)で使えます。
:::

```ts
const feed = new Feed({
  title: 'My Blog',
  link: 'https://example.com/',
  webmaster: { name: 'Ada', email: 'webmaster@example.com' }, // <webMaster>: email required, like author
  docs: true, // <docs>: true emits the RSS 2.0 spec URL; a string is emitted as-is
  skipHours: [0, 1, 2], // <skipHours><hour>…</hour></skipHours>: GMT hours (0–23) readers can skip
  skipDays: ['Saturday', 'Sunday'], // <skipDays><day>…</day></skipDays>
})
```

:::kiritan{locale=en}
On an item, `source` records the feed the entry was republished from: `<source url="…">Title</source>` in RSS 2.0 (uses `title` and `url` only), and `<source>` with a title and a `rel="self"` link (RFC 4287 §4.2.11) in Atom 1.0. Both `title` and `url`, the URL of the original *feed*, are required. Atom 1.0 also emits optional `id` (an absolute IRI) and `updated` (a `Date`) inside `<source>`; other formats ignore them. JSON Feed has no equivalent:
:::
:::kiritan{locale=ja}
記事単位では、`source` に転載元のフィードを記録できます。RSS 2.0 では `<source url="…">Title</source>` (`title` と `url` のみ使用)、Atom 1.0 では `<source>` (タイトルと `rel="self"` のリンク。RFC 4287 §4.2.11)になります。`title` と `url` (元の*フィード*の URL)はどちらも必須です。Atom 1.0 ではさらに任意の `id` (絶対 IRI) と `updated` (`Date`) を `<source>` 内に出力します。他の形式では無視されます。JSON Feed には対応するものがありません。
:::

```ts
feed.addItem({
  title: 'A post worth sharing',
  link: 'https://example.com/shared',
  source: { title: 'Original Blog', url: 'https://original.example/feed.xml' },
})
```

:::kiritan{locale=en}
`skipHours` values outside 0–23 throw. `textInput` and `cloud` (rssCloud) are not modeled on purpose: `textInput` is hardly used, and WebSub ([above](#websub)) has replaced `cloud` in practice. Use `customXml` if you need either.

## Media RSS

`media` on a `FeedItem` adds [Media RSS](https://www.rssboard.org/media-rss) thumbnails and media objects, the de facto standard for attaching a preview image or a video to an RSS or Atom entry. `xmlns:media` is declared automatically, and only when an item sets `media`; a `customNamespaces` entry takes precedence.
:::
:::kiritan{locale=ja}
`skipHours` に 0 から 23 の範囲外の値を指定すると、例外を投げます。`textInput` と `cloud` (rssCloud)は、意図的に扱っていません。`textInput` はほとんど使われておらず、`cloud` は現在では[前述](#websub)の WebSub に置き換わっています。どちらかが必要なら `customXml` を使ってください。

## Media RSS

`FeedItem` の `media` に指定すると、[Media RSS](https://www.rssboard.org/media-rss) のサムネイルとメディアオブジェクトを追加できます。RSS や Atom の記事にプレビュー画像や動画を付ける、事実上の標準の方法です。`xmlns:media` は、記事のどれかが `media` を設定したときだけ自動で宣言されます (`customNamespaces` に明示した場合は、そちらが優先されます)。
:::

```ts
feed.addItem({
  title: 'New video',
  link: 'https://example.com/video',
  media: {
    thumbnails: [{ url: '/video-thumb.jpg', width: 320, height: 180 }], // <media:thumbnail>
    contents: [{ url: '/video.mp4', type: 'video/mp4', medium: 'video', duration: 42 }], // <media:content>
  },
})
```

:::kiritan{locale=en}
URLs are resolved against `baseUrl` like every other URL field, and every entry needs a `url`. Only RSS 2.0 and Atom 1.0 emit it; JSON Feed has no equivalent, so use the item's `image` there.

Set `itemImageAsThumbnail: true` in the feed options to also emit each item's `image` as a `<media:thumbnail>` in RSS 2.0 and Atom 1.0, so readers that only look at Media RSS still show a preview. An item that sets `media.thumbnails` keeps its own and gets no extra one. Without the option, `image` stays JSON Feed-only.

To offer several versions of the same media object, put them in a group. `media` also takes metadata:

```ts
feed.addItem({
  title: 'Trailer',
  link: 'https://example.com/trailer',
  media: {
    groups: [
      {
        contents: [ // the same video in two resolutions
          { url: '/trailer-1080.mp4', type: 'video/mp4', height: 1080, isDefault: true },
          { url: '/trailer-480.mp4', type: 'video/mp4', height: 480 },
        ],
        thumbnails: [{ url: '/trailer.jpg' }],
      },
    ],
    // applies to all media of the item
    title: 'Official trailer',
    keywords: ['space', 'documentary'],
    credits: [{ name: 'Ann Lee', role: 'director' }],
    ratings: [{ value: 'nonadult' }],
    restrictions: [{ relationship: 'allow', type: 'country', value: 'au us' }],
    player: { url: '/trailer', width: 1280, height: 720 },
  },
})
```

The metadata fields are `title`, `description`, `keywords`, `thumbnails`, `categories`, `credits`, `ratings`, `restrictions`, `player` and `hashes`. They work on `media`, on a group and on a single entry of `contents`, and readers prefer the innermost value. `title` and `description` are plain text; for HTML, pass `{ value, type: 'html' }`. `restrictions` only tells readers what you intend, and doesn't block access to a file. For other Media RSS elements, such as `media:community`, use `customXml`.

## Extra links

`links` on `FeedOptions` and `FeedItem` adds links that no dedicated field covers: a related page, the original source (`via`), a license ([RFC 4946](https://www.rfc-editor.org/rfc/rfc4946)) or a version in another language. Each entry becomes a `<link>` in Atom 1.0 or an `<atom:link>` in RSS 2.0. JSON Feed has no equivalent, and the other versions ignore them.

```ts
feed.addItem({
  title: 'Bonjour',
  link: 'https://example.com/fr/bonjour',
  links: [
    { rel: 'alternate', href: '/en/hello', hreflang: 'en', type: 'text/html' },
    { rel: 'via', href: 'https://origin.example/post' },
  ],
})
```

Entries are `{ rel, href, type?, hreflang?, title?, length? }`, and `href` is resolved against `baseUrl`. Both `rel` and `href` are required. Relations that already have a field (`self`, `hub`, `enclosure`, `replies`, and the paging ones) throw, so a link is never emitted twice. In Atom, a `rel: 'alternate'` link must also differ in `type` or `hreflang` from every other alternate link, including the one built from `link` (which has neither) ([RFC 4287 §4.1.1](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.1)).

## Styling a feed in the browser

Someone who opens a feed link in a browser gets raw XML or a download. With `stylesheet`, RSS and Atom documents start with an `<?xml-stylesheet?>` instruction that points to a CSS file, so the browser can show a readable page instead:
:::
:::kiritan{locale=ja}
URL は、ほかの URL フィールドと同様に `baseUrl` を基準に絶対 URL になります。どのエントリにも `url` が必要です。出力されるのは RSS 2.0 と Atom 1.0 だけで、JSON Feed には対応するものがありません (JSON Feed では記事の `image` を使ってください)。

フィードのオプションで `itemImageAsThumbnail: true` を指定すると、各記事の `image` が RSS 2.0 と Atom 1.0 でも `<media:thumbnail>` として出力されます。Media RSS だけを見るリーダーでもプレビューが表示されます。`media.thumbnails` を設定した記事は、その指定を優先し、サムネイルを追加しません。指定しない場合、`image` は JSON Feed だけに出力されます。

同じメディアの別バージョンを複数提供するときは、グループにまとめます。`media` にはメタデータも指定できます。

```ts
feed.addItem({
  title: 'Trailer',
  link: 'https://example.com/trailer',
  media: {
    groups: [
      {
        contents: [ // 同じ動画の解像度違い
          { url: '/trailer-1080.mp4', type: 'video/mp4', height: 1080, isDefault: true },
          { url: '/trailer-480.mp4', type: 'video/mp4', height: 480 },
        ],
        thumbnails: [{ url: '/trailer.jpg' }],
      },
    ],
    // 記事のすべてのメディアに適用される
    title: 'Official trailer',
    keywords: ['space', 'documentary'],
    credits: [{ name: 'Ann Lee', role: 'director' }],
    ratings: [{ value: 'nonadult' }],
    restrictions: [{ relationship: 'allow', type: 'country', value: 'au us' }],
    player: { url: '/trailer', width: 1280, height: 720 },
  },
})
```

指定できるメタデータは `title`、`description`、`keywords`、`thumbnails`、`categories`、`credits`、`ratings`、`restrictions`、`player`、`hashes` です。`media` 全体、グループ、`contents` の各項目のどこにでも指定でき、リーダーは最も内側の値を優先します。`title` と `description` はプレーンテキストとして扱います。HTML を渡すときは `{ value, type: 'html' }` と書きます。`restrictions` は意図をリーダーに伝えるだけで、ファイルへのアクセスは制限しません。`media:community` など、ほかの Media RSS の要素には `customXml` を使ってください。

## 追加のリンク

`FeedOptions` と `FeedItem` の `links` で、専用のフィールドから出力するもの以外のリンクを追加できます。たとえば関連ページ、元の情報源 (`via`)、ライセンス ([RFC 4946](https://www.rfc-editor.org/rfc/rfc4946))、別言語版です。各エントリーは、Atom 1.0 では `<link>`、RSS 2.0 では `<atom:link>` として出力されます。JSON Feed には対応するものがなく、ほかのバージョンでは無視されます。

```ts
feed.addItem({
  title: 'Bonjour',
  link: 'https://example.com/fr/bonjour',
  links: [
    { rel: 'alternate', href: '/en/hello', hreflang: 'en', type: 'text/html' },
    { rel: 'via', href: 'https://origin.example/post' },
  ],
})
```

エントリーは `{ rel, href, type?, hreflang?, title?, length? }` の形で、`href` は `baseUrl` を基準に絶対 URL になります。`rel` と `href` は必須です。すでに専用のフィールドがある関係 (`self`、`hub`、`enclosure`、`replies`、ページングのもの)を指定すると例外を投げるので、同じリンクが二重に出力されることはありません。Atom では、`rel: 'alternate'` のリンクは、ほかの alternate リンクと `type` か `hreflang` が異なっている必要があります。`link` から作る alternate リンク (どちらも持たない)も比較の対象です ([RFC 4287 §4.1.1](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.1))。

## ブラウザでの表示を整える

フィードのリンクをブラウザで開くと、XML がそのまま表示されるか、ファイルとしてダウンロードされます。`stylesheet` を指定すると、RSS と Atom のドキュメントの先頭に CSS ファイルを示す `<?xml-stylesheet?>` が入り、ブラウザで読みやすく表示できます。
:::

```ts
app.get('/feed.xml', (c) => {
  const res = serveFeed(c, feed, { format: 'rss', stylesheet: '/feed.css' })
  res.headers.set('Content-Type', 'application/xml; charset=utf-8')
  return res
})
```

```css
channel { display: block; max-width: 40rem; margin: 2rem auto; font-family: sans-serif; }
channel::before { content: 'This is a feed. Copy its address into your feed reader to subscribe.'; }
item { display: block; margin-top: 1.5rem; }
title, description { display: block; }
title { font-weight: bold; }
channel > :not(title, description, item), item > :not(title, description) { display: none; }
```

:::kiritan{locale=en}
The `Content-Type` line is needed. In Chrome 159, Edge 159 and Firefox 162 on Windows, the CSS applied only to feeds served as `application/xml`. Chrome and Edge show `application/rss+xml` and `application/atom+xml` as plain text, and Firefox downloads them.

The URL is resolved against `baseUrl`. HTML in a `description` shows up as source text, because CSS can't turn it into elements. The instruction is always `text/css`: [Chrome is removing XSLT](https://developer.chrome.com/docs/web-platform/deprecating-xslt). JSON Feed ignores the option, and so does RSS 0.90, whose spec fixes how the document starts.

`toOPML` and `serveOpml` accept `stylesheet` too. An outline keeps its text in an attribute, so show it with `outline::before { content: attr(text); }`.

## Extending with custom fields

The shared model is deliberately small. For anything outside it, such as extra Dublin Core elements, a namespaced module hono-feed doesn't model, or custom JSON Feed keys, use `customXml` and `customNamespaces` (XML formats) or `customJson` (JSON Feed). They are available on both `FeedOptions` (feed level) and `FeedItem` (item level):
:::
:::kiritan{locale=ja}
`Content-Type` の行は必要です。Windows の Chrome 159、Edge 159、Firefox 162 で試したところ、CSS が適用されたのは `application/xml` で配信したフィードだけでした。`application/rss+xml` や `application/atom+xml` の場合、Chrome と Edge ではプレーンテキストとして表示され、Firefox ではダウンロードになります。

URL は `baseUrl` を基準に絶対 URL になります。`description` に HTML を入れている場合は、タグもそのまま文字として表示されます。CSS では HTML の要素に変換できないためです。出力する形式は常に `text/css` です。XSLT には、[Chrome が廃止を進めている](https://developer.chrome.com/docs/web-platform/deprecating-xslt)ため対応していません。JSON Feed と RSS 0.90 では、このオプションは無視されます。RSS 0.90 は、ドキュメントの先頭の書き方が仕様で決まっているためです。

`toOPML` と `serveOpml` でも `stylesheet` を指定できます。OPML の項目のテキストは属性に入っているので、`outline::before { content: attr(text); }` のように書くと表示できます。

## カスタムフィールドで拡張する

共通モデルは意図的に小さくしてあります。Dublin Core の追加要素、hono-feed が扱っていない名前空間付きのモジュール、JSON Feed の独自のキーなど、その範囲外のものには、`customXml` と `customNamespaces` (XML 形式向け)、`customJson` (JSON Feed 向け)を使います。どれも `FeedOptions` (フィード単位)と `FeedItem` (記事単位)の両方に指定できます。
:::

```ts
const feed = new Feed({
  title: 'My Show',
  link: 'https://example.com/',
  customNamespaces: { 'xmlns:dcterms': 'http://purl.org/dc/terms/' },
  customXml: [{ name: 'dcterms:license', text: 'https://creativecommons.org/licenses/by/4.0/' }],
})
```

:::kiritan{locale=en}
`customXml` is an element tree (`{ name, attrs?, children?, text? }`), not a raw string, and `text` and `attrs` are escaped like every built-in element, so the output stays well-formed. The elements are appended after the built-in children of `<channel>`/`<feed>` or `<item>`/`<entry>`. RSS 0.91 through 2.0, RSS 1.0/1.1 and Atom 1.0 emit them whatever the version, because adding them is an explicit choice; RSS 0.90 and Atom 0.3 ignore them. `customNamespaces` adds `xmlns` or `xmlns:*` declarations to the root element: keys are validated as `xmlns` or `xmlns:<NCName>` (respecting the reserved `xml` and `xmlns` prefix rules), values must be non-empty, and explicit entries override built-in or automatic declarations.

`customJson` merges extra keys into the JSON Feed object, at the feed level, per item, or both. The [JSON Feed spec](https://www.jsonfeed.org/version/1.1/#extensions) says custom keys should start with `_`. A built-in key always wins on a collision, so this can add fields but never override one hono-feed sets.

## Low-level serializers

For a snapshot test, a queue, or a transport other than Hono, you may want only the string. `toRSS`, `toAtom` and `toJSONFeed` return it without any HTTP handling. Like `serveFeed`, they take a `Feed` or plain `{ options, items }`, and so do `validateInput` and `lintInput`:
:::
:::kiritan{locale=ja}
`customXml` は生の文字列ではなく、要素のツリー (`{ name, attrs?, children?, text? }`)です。`text` と `attrs` は組み込みの要素と同じようにエスケープされるので、出力は整形式の XML のままです。要素は、`<channel>` / `<feed>` または `<item>` / `<entry>` の組み込みの子要素の後ろに追加されます。RSS 0.91 から 2.0、RSS 1.0 / 1.1、Atom 1.0 では、バージョンにかかわらず出力します。使うかどうかを呼び出し側が明示的に選ぶ機能だからです。RSS 0.90 と Atom 0.3 では無視します。`customNamespaces` はルート要素に `xmlns` または `xmlns:*` の宣言を追加します。キーは `xmlns` または `xmlns:<NCName>` として検証され (予約済みの `xml` / `xmlns` 接頭辞の規則を含む)、値は空でない文字列である必要があります。明示した宣言は、組み込みまたは自動の宣言より優先されます。

`customJson` は、追加のキーを JSON Feed のオブジェクトにマージします。フィード単位、記事単位、またはその両方に指定できます。[JSON Feed の仕様](https://www.jsonfeed.org/version/1.1/#extensions)に従い、独自のキーは `_` で始めてください。組み込みのキーと重なった場合は常に組み込みが優先されるので、フィールドを追加することはできても、hono-feed が設定したものを上書きすることはできません。

## 低レベルのシリアライザー

スナップショットテスト、キュー、Hono 以外の送信手段などでは、文字列だけが欲しい場合があります。`toRSS`、`toAtom`、`toJSONFeed` は、HTTP の処理なしで文字列を返します。`serveFeed` と同じく、`Feed` でも `{ options, items }` でも渡せます。`validateInput` と `lintInput` も同じです。
:::

```ts
import { toRSS, toAtom, toJSONFeed } from 'hono-feed'

// For a smaller bundle, import one from 'hono-feed/rss', 'hono-feed/atom' or 'hono-feed/json' instead.

const xml = toRSS({ options, items }, { baseUrl: 'https://example.com' })
```

:::kiritan{locale=en}
`serveFeed` checks each format's spec requirements (an Atom author, absolute IRI ids, required dates, …) before serializing. The serializers don't, so call `validateInput` first if you want the same checks:
:::
:::kiritan{locale=ja}
`serveFeed` はシリアライズの前に、フォーマットごとの仕様の要件 (Atom の author、絶対 IRI の id、必須の日付など)を確認します。シリアライザーは確認しないので、同じ確認が必要なら先に `validateInput` を呼んでください。
:::

```ts
import { toAtom, validateInput } from 'hono-feed'

validateInput({ options, items }, 'atom') // throws TypeError with the same messages serveFeed gives
const xml = toAtom({ options, items }, { baseUrl: 'https://example.com' })
```

:::kiritan{locale=en}
## Linting

`validateInput` rejects only what would break the document, such as a missing feed title or a missing Atom author. `lintInput` also flags fields that the spec makes optional but readers and directories expect: a missing feed `description`, `language` or `image`, an item without an `id`, `author` or date, incomplete podcast metadata when `podcast` is set, and so on. It catches common mistakes too: duplicate item ids, a `language` that isn't a language tag, such as `en_US` instead of `en-US`, a date in the future (usually a time zone mix-up), relative URLs left in `content` or `description`, an enclosure without `type` (or, in RSS, without `length`), an RSS item whose only body is `contentText` (which RSS leaves out), an overlong title or one containing HTML, a `customXml` prefix that nothing declares (XML parsers reject the whole feed), and more than 100 items without `paging`.

The 20 rule IDs and the formats they inspect are:

| Rule ID | Trigger | Formats |
| --- | --- | --- |
| `feed-description` | Feed has no `description` | RSS, Atom, JSON |
| `feed-language` | Feed has no `language` | RSS, Atom, JSON |
| `language-tag` | Feed or item language is not a valid language tag | RSS feed, Atom, JSON |
| `feed-image` | Feed has neither `image` nor `favicon` | RSS, Atom, JSON |
| `atom-feed-id` | Atom feed has no `id`, `link` or `feedUrl` | Atom |
| `atom-feed-link` | Atom feed has no human-readable `link` | Atom |
| `paging-archive-current` | Archive paging has no `current` link | RSS, Atom |
| `podcast-incomplete` | RSS podcast lacks `image`, `category` or `explicit` | RSS |
| `podcast-text-length` | Podcast text exceeds its documented character limit | RSS |
| `item-id` | Item has no `id` | RSS, Atom, JSON |
| `item-date` | Item has no date, or RSS item has no `published` date | RSS, Atom, JSON |
| `item-author` | Item has no author and no inherited feed author | RSS, Atom, JSON |
| `duplicate-id` | Items reuse an `id` or `link` | RSS, Atom, JSON |
| `future-date` | `published` or `updated` is more than one day in the future | RSS, Atom, JSON |
| `relative-url` | Item `content` or `description` contains a relative URL | RSS, Atom, JSON |
| `enclosure` | Enclosure has no MIME `type`; RSS also checks `length` and extra enclosures | RSS, Atom, JSON |
| `item-body` | RSS item has only `contentText`, which RSS does not emit | RSS |
| `title` | Item title is over 150 characters or contains HTML | RSS, Atom, JSON |
| `item-count` | Feed has more than 100 items without `paging` | RSS, Atom, JSON |
| `undeclared-prefix` | `customXml` uses a namespace prefix that is not declared | RSS, Atom |

`lintInput` never throws. It returns the warnings as a `string[]`, empty when there are none. `serveFeed` doesn't call it; it's meant for tests and CI:
:::
:::kiritan{locale=ja}
## リント

`validateInput` がエラーにするのは、不正なドキュメントになる入力だけです。たとえばフィードのタイトルや Atom の author がない場合です。`lintInput` は、仕様上は省略可能でも、リーダーやディレクトリが期待している項目がないことも指摘します。フィードの `description`、`language`、`image` がない、記事に `id`、`author`、日付がない、`podcast` を設定したのにポッドキャストのメタデータが足りない、などです。よくある間違いも見つけます。記事の `id` の重複、`en-US` を `en_US` と書いた場合のような言語タグではない `language`、未来の日付 (多くはタイムゾーンの取り違え)、`content` や `description` に残った相対 URL、`type` がない enclosure (RSS では `length` がない場合も)、本文が `contentText` だけの RSS の記事 (RSS には `contentText` が出力されません)、長すぎるタイトルや HTML を含むタイトル、`customXml` で使った未宣言の接頭辞 (XML パーサーがフィード全体を受け付けません)、`paging` なしで 100 件を超える記事などです。

20 個のルール ID と検査対象のフォーマットは次のとおりです。

| ルール ID | 警告する条件 | フォーマット |
| --- | --- | --- |
| `feed-description` | フィードに `description` がない | RSS、Atom、JSON |
| `feed-language` | フィードに `language` がない | RSS、Atom、JSON |
| `language-tag` | フィードまたは記事の言語が有効な言語タグではない | RSS のフィード、Atom、JSON |
| `feed-image` | フィードに `image` も `favicon` もない | RSS、Atom、JSON |
| `atom-feed-id` | Atom フィードに `id`、`link`、`feedUrl` がない | Atom |
| `atom-feed-link` | Atom フィードに人間向けの `link` がない | Atom |
| `paging-archive-current` | アーカイブページングに `current` リンクがない | RSS、Atom |
| `podcast-incomplete` | RSS ポッドキャストに `image`、`category`、`explicit` のいずれかがない | RSS |
| `podcast-text-length` | ポッドキャストのテキストが推奨文字数を超える | RSS |
| `item-id` | 記事に `id` がない | RSS、Atom、JSON |
| `item-date` | 記事に日付がない、または RSS 記事に `published` がない | RSS、Atom、JSON |
| `item-author` | 記事に著者がなく、フィードの著者も継承できない | RSS、Atom、JSON |
| `duplicate-id` | 複数の記事が同じ `id` または `link` を使う | RSS、Atom、JSON |
| `future-date` | `published` または `updated` が 1 日を超えて未来 | RSS、Atom、JSON |
| `relative-url` | 記事の `content` または `description` に相対 URL がある | RSS、Atom、JSON |
| `enclosure` | enclosure に MIME `type` がない。RSS では `length` と複数指定も検査 | RSS、Atom、JSON |
| `item-body` | RSS 記事が `contentText` だけで、RSS には出力されない | RSS |
| `title` | 記事のタイトルが 150 文字を超える、または HTML を含む | RSS、Atom、JSON |
| `item-count` | `paging` なしで記事が 100 件を超える | RSS、Atom、JSON |
| `undeclared-prefix` | `customXml` が未宣言の名前空間接頭辞を使う | RSS、Atom |

`lintInput` は例外を投げず、警告を `string[]` で返します。問題がなければ空の配列です。`serveFeed` はこれを呼ばないので、テストや CI で使ってください。
:::

```ts
import { lintInput } from 'hono-feed'

const warnings = lintInput({ options, items }, 'rss')
// e.g. expect(lintInput({ options, items }, 'rss')).toEqual([]) in a CI check
```

:::kiritan{locale=en}
Every rule has an id (`LintRuleId`), so you can turn off the ones you accept: `lintInput(input, 'rss', { ignore: ['feed-language', 'item-count'] })`. The `future-date` rule compares against the current time; pass `now` to make a test deterministic. With `absolutizeContent` set, `relative-url` reports only the URLs that option leaves relative; this assumes a base URL, which `serveFeed` always has and the serializers need as `baseUrl`. `item-author` accepts a feed-level `author` for Atom and JSON Feed, where items inherit it, but not for RSS. For RSS, `podcast-text-length` reports podcast text that is longer than the Podcasting 2.0 docs recommend, such as a `person` name over 128 characters, because apps may truncate it. `undeclared-prefix` checks an RSS feed as RSS 2.0; if you serve another version, pass it as `rssVersion`, because each version declares its own namespaces.
:::
:::kiritan{locale=ja}
すべてのルールに ID (`LintRuleId`) があり、許容するルールを無効にできます。たとえば `lintInput(input, 'rss', { ignore: ['feed-language', 'item-count'] })` のように指定します。`future-date` ルールは現在時刻と比べるので、テストで結果を固定したい場合は `now` を渡してください。`absolutizeContent` を設定していると、`relative-url` はこのオプションで書き換えられずに残る相対 URL だけを報告します。これはベース URL がある前提の動作です。`serveFeed` では常にありますが、シリアライザーを直接呼ぶ場合は `baseUrl` を渡してください。`item-author` は、記事がフィードの著者を引き継ぐ Atom と JSON Feed ではフィードの `author` があれば警告しません。RSS では警告します。`podcast-text-length` は RSS だけのルールで、128 文字を超える `person` の `name` のように、Podcasting 2.0 のドキュメントが推奨する長さを超えたポッドキャストのテキストを報告します。アプリで途中までしか表示されないことがあるためです。`undeclared-prefix` は、RSS を 2.0 として確認します。宣言される名前空間はバージョンごとに違うので、ほかのバージョンで配信する場合は `rssVersion` で指定してください。
:::

:::kiritan{locale=en}
## Contributing

Contributions are welcome. You can help in these ways:

- Open an issue to propose a feature or report a bug.
- Send a pull request to fix a bug or a typo, or to refactor code.
- Share your thoughts on a blog, Twitter or elsewhere.
- Build something with hono-feed.

For more details, see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Contributors

Thanks to [all contributors](https://github.com/betterlib/hono-feed/graphs/contributors)!
:::
:::kiritan{locale=ja}
## コントリビュート

コントリビュートを歓迎します。次のような形で参加できます。

- Issue を作成して、新機能を提案したりバグを報告したりする。
- Pull Request を送って、バグや誤字を直したり、コードをリファクタリングしたりする。
- ブログや Twitter などで感想を共有する。
- hono-feed を使ってアプリケーションを作る。

詳しくは [CONTRIBUTING.ja.md](./CONTRIBUTING.ja.md) を参照してください。

## コントリビューター

[すべてのコントリビューター](https://github.com/betterlib/hono-feed/graphs/contributors)に感謝します！
:::

<a href="https://github.com/betterlib/hono-feed/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=betterlib/hono-feed" />
</a>

:::kiritan{locale=en}
## Authors
:::
:::kiritan{locale=ja}
## 作者
:::

otoneko. https://github.com/otnc

:::kiritan{locale=en}
## License

Distributed under the MIT License. See [LICENSE](./LICENSE) for more information.
:::
:::kiritan{locale=ja}
## ライセンス

MIT License のもとで配布しています。詳細は [LICENSE](./LICENSE) を参照してください。
:::
