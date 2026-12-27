// Lets browsers and readers find the feeds: <link> tags, the Link header, and an OPML list of every feed.
import { Hono } from 'hono'
import { serveFeed, serveOpml } from 'hono-feed'
import { type FeedLinksOptions, feedLinkHeader, feedLinksHtml } from 'hono-feed/discovery'

const topics = ['news', 'releases']
const feedPath = (topic: string) => `/${topic}/feed.xml`

const links: FeedLinksOptions = {
  links: topics.map((topic) => ({ format: 'rss', href: feedPath(topic), title: topic })),
}

const app = new Hono()

app.use(feedLinkHeader(links))

app.get('/', (c) =>
  c.html(`<!doctype html>
<html lang="en">
  <head><title>Example</title>${feedLinksHtml(links)}</head>
  <body><a href="/subscriptions.opml">Subscribe to everything</a></body>
</html>`),
)

app.get('/subscriptions.opml', (c) =>
  serveOpml(c, {
    title: 'Example feeds',
    outlines: topics.map((topic) => ({ text: topic, xmlUrl: feedPath(topic), htmlUrl: '/' })),
  }),
)

for (const topic of topics) {
  app.get(feedPath(topic), (c) =>
    serveFeed(
      c,
      {
        options: { title: topic, link: '/', description: `Everything about ${topic}` },
        items: [
          { title: `First ${topic} item`, link: `/${topic}/1`, published: new Date('2026-06-29') },
        ],
      },
      { format: 'rss' },
    ),
  )
}

export default app
