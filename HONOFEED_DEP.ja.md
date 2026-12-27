[English](HONOFEED_DEP.md) | **日本語**

# 非推奨コード

`hono-feed` は、まだサポートしているものの推奨はしなくなったバージョンやオプションを使うと、コード付きの `DeprecationWarning` を一度だけ出力します。各コードはリリースをまたいで変わらず、プロセス内でコードごとに最大 1 回だけ出力されます。出力には、Node では `process.emitWarning`、エッジランタイムでは `console.warn` を使います (`src/utils/deprecation.ts` を参照)。

警告を止めるには、`suppressDeprecationWarnings: true` を指定するか、環境変数 `HONO_FEED_NO_DEPRECATION` を設定するか、Node を `--no-deprecation` で起動します。Deno で環境変数を使うには `--allow-env` が必要です。

| コード | 発生条件 | メッセージ | 代わりに使うもの |
| --- | --- | --- | --- |
| `HONOFEED_DEP0001` | `rssVersion` に `'0.90'`、`'0.91'`、`'0.92'`、`'0.93'`、`'0.94'` のいずれかを指定した | `RSS {version} is an obsolete format; prefer RSS 2.0 (rssVersion: '2.0').` | `rssVersion: '2.0'` |
| `HONOFEED_DEP0002` | `atomVersion` に `'0.3'` を指定した | `Atom 0.3 is deprecated (superseded by Atom 1.0, RFC 4287); prefer atomVersion: '1.0'.` | `atomVersion: '1.0'` |
| `HONOFEED_DEP0003` | `jsonFeedVersion` に `'1'` を指定した | `JSON Feed 1.0 is superseded by 1.1; prefer jsonFeedVersion: '1.1'.` | `jsonFeedVersion: '1.1'` |
| `HONOFEED_DEP0004` | RSS 2.0 で、フィードか記事に `podcast.images` を指定した | `podcast.images (<podcast:images>) is deprecated by the Podcasting 2.0 namespace; prefer podcast.podcastImage (<podcast:image>).` | `podcast.podcastImage` |

補足: RSS `1.0` と `1.1` (RDF 系統)は非推奨では**ありません**。RDF を求める相手のための代替として完全にサポートしているので、選んでも警告は出ません。

## 新しいコードを追加する

[CONTRIBUTING.ja.md](CONTRIBUTING.ja.md) の"フィードのバージョンを追加する"を参照してください。次の `HONOFEED_DEP00NN` コードを割り当て、上の表に行を追加します。
