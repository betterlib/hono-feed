**English** | [日本語](README.ja.md)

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

```sh
pnpm install
pnpm example basic # http://localhost:3000
```

Set `PORT` to use another port. In your own project, install `hono` and `hono-feed` and start the app the way your runtime does, for example with `wrangler dev` or `bun run`.

`websub.ts` points to a hub that doesn't exist, so `POST /posts` answers `{"hubAccepted":false}` until you set your own `HUB` and `SITE`.
