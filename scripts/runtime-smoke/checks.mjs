// The checks for runtimes other than Node.js. CI copies this folder into a scratch project that has the packed tarball installed, and runs it with Bun, Deno and workerd.
import { Hono } from 'hono'
import { Feed, notifyHub, serveFeed, serveOpml } from 'hono-feed'
import { toAtom } from 'hono-feed/atom'
import { feedLinkHeader } from 'hono-feed/discovery'
import { toJSONFeed } from 'hono-feed/json'
import { feed as feedMiddleware } from 'hono-feed/middleware'
import { feedRenderer } from 'hono-feed/renderer'
import { toRSS } from 'hono-feed/rss'

const SITE = 'https://example.com'

function buildFeed() {
  return new Feed({
    title: 'Example & Blog 日本語',
    link: '/',
    description: 'Notes',
    author: { name: 'Ada' },
  }).addItem({
    title: 'Hello',
    link: '/hello',
    content: '<p>Hi.</p>',
    published: new Date('2026-06-29T00:00:00Z'),
  })
}

const app = new Hono()
app.get('/feed', (c) => serveFeed(c, buildFeed()))
// RSS 0.91 also takes the deprecation warning path, which looks for `process`.
app.get('/old', (c) =>
  serveFeed(
    c,
    { options: { title: 'Old', link: '/', language: 'en' }, items: [{ title: 'a', link: '/a' }] },
    { format: 'rss', rssVersion: '0.91' },
  ),
)
app.get('/render', feedRenderer(), (c) => c.render(buildFeed()))
app.get('/middleware', feedMiddleware(), (c) => c.var.serveFeed(buildFeed()))
app.get('/opml', (c) => serveOpml(c, { outlines: [{ text: 'Blog', xmlUrl: '/feed' }] }))
app.get('/', feedLinkHeader({ rss: '/feed', title: '日本語' }), (c) => c.html('<p>Hi.</p>'))

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

async function get(path, headers = {}) {
  const res = await app.request(SITE + path, { headers })
  return { status: res.status, headers: res.headers, body: await res.text() }
}

export async function runChecks() {
  for (const path of ['/feed', '/render', '/middleware']) {
    for (const [type, start] of [
      ['application/rss+xml', '<?xml'],
      ['application/atom+xml', '<?xml'],
      ['application/feed+json', '{'],
    ]) {
      const { status, headers, body } = await get(path, { Accept: type })
      const label = `${path} as ${type}`
      assert(status === 200, `${label}: status ${status}`)
      assert(headers.get('Content-Type')?.startsWith(type), `${label}: wrong Content-Type`)
      assert(body.startsWith(start), `${label}: unexpected body`)
      assert(body.includes('日本語') && body.includes(`${SITE}/hello`), `${label}: missing content`)

      const etag = headers.get('ETag')
      const cached = await get(path, { Accept: type, 'If-None-Match': etag })
      assert(etag && cached.status === 304 && cached.body === '', `${label}: no 304 for its ETag`)
    }
  }

  const old = await get('/old')
  assert(old.body.includes('<rss version="0.91">'), 'RSS 0.91: unexpected body')
  const opml = await get('/opml')
  assert(opml.body.includes(`xmlUrl="${SITE}/feed"`), 'OPML: unexpected body')
  const page = await get('/')
  assert(page.headers.get('Link')?.includes('rel="alternate"'), 'Link header is missing')

  const options = { baseUrl: SITE, feedUrl: `${SITE}/feed` }
  assert(toRSS(buildFeed(), options).includes('<rss'), 'hono-feed/rss: unexpected output')
  assert(toAtom(buildFeed(), options).includes('<feed'), 'hono-feed/atom: unexpected output')
  assert(JSON.parse(toJSONFeed(buildFeed(), options)).items.length === 1, 'hono-feed/json: no item')

  // An unsupported URL scheme fails without touching the network.
  const [ping] = await notifyHub('invalid:hub', `${SITE}/feed`)
  assert(ping.ok === false && ping.status === 0, 'notifyHub: a failed ping must not throw')
}
