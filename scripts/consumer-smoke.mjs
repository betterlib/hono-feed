// Serves a feed through Hono from an installed hono-feed tarball, once via `import` and once via `require()`. CI copies this file into a scratch project that has the tarball and a `hono` version installed, so it checks a Node.js/Hono pair the dev toolchain cannot run on (Node.js 20 with Hono v4).
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const loaders = {
  import: async () => ({
    ...(await import('hono')),
    ...(await import('hono-feed')),
    ...(await import('hono-feed/renderer')),
  }),
  require: async () => ({
    ...require('hono'),
    ...require('hono-feed'),
    ...require('hono-feed/renderer'),
  }),
}

const expectations = [
  { accept: 'application/rss+xml', contentType: 'application/rss+xml', body: '<rss' },
  { accept: 'application/feed+json', contentType: 'application/feed+json', body: '"version"' },
]

let failed = false

for (const [loaderName, load] of Object.entries(loaders)) {
  const { Hono, Feed, serveFeed, feedRenderer } = await load()
  const buildFeed = () => {
    const feed = new Feed({
      title: 'Example Blog',
      link: 'https://example.com/',
      description: 'Notes and writing',
      author: { name: 'You' },
      updated: new Date('2026-06-29'),
    })
    feed.addItem({
      title: 'Hello, world',
      link: 'https://example.com/hello',
      published: new Date('2026-06-29'),
      content: '<p>My first post.</p>',
    })
    return feed
  }

  const app = new Hono()
  app.get('/feed', (c) => serveFeed(c, buildFeed()))
  // The renderer has its own entry point, so this passes a `Feed` from one bundle to another.
  app.get('/render', feedRenderer(), (c) => c.render(buildFeed()))

  for (const path of ['/feed', '/render']) {
    for (const { accept, contentType, body } of expectations) {
      const res = await app.request(path, { headers: { Accept: accept } })
      const text = await res.text()
      const actualType = res.headers.get('Content-Type') ?? ''
      if (res.status !== 200 || !actualType.startsWith(contentType) || !text.includes(body)) {
        failed = true
        console.error(`✗ ${loaderName} ${path} Accept: ${accept} → ${res.status} ${actualType}`)
      }
    }
  }
}

if (failed) {
  console.error('\nconsumer smoke test failed')
  process.exit(1)
}
console.log(`consumer smoke test passed (Node.js ${process.version}, import + require)`)
