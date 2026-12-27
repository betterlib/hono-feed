// Tells a WebSub hub about new posts, so that readers get them at once instead of polling.
import { Hono } from 'hono'
import { type FeedItem, notifyHub, serveFeed } from 'hono-feed'

const HUB = 'https://hub.example.com/'
const SITE = 'https://example.com'

const items: FeedItem[] = [
  {
    title: 'Hello, world',
    link: '/posts/1',
    content: '<p>Hi.</p>',
    published: new Date('2026-06-29'),
  },
]

const app = new Hono()

// `hub` adds the hub to the document and to the Link header.
app.get('/feed.xml', (c) =>
  serveFeed(
    c,
    { options: { title: 'Example Blog', link: '/', description: 'Notes', hub: HUB }, items },
    { format: 'rss', baseUrl: SITE },
  ),
)

// Protect a route like this in a real app, e.g. with `hono/bearer-auth`.
app.post('/posts', async (c) => {
  const { title } = await c.req.json<{ title: string }>()
  items.unshift({ title, link: `/posts/${items.length + 1}`, published: new Date() })
  const [result] = await notifyHub(HUB, `${SITE}/feed.xml`)
  return c.json({ hubAccepted: result.ok }, 201)
})

export default app
