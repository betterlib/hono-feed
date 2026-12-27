// One route that answers in RSS, Atom or JSON Feed, depending on what the reader asks for.
import { Hono } from 'hono'
import { Feed, serveFeed } from 'hono-feed'

const posts = [
  {
    slug: 'hello',
    title: 'Hello, world',
    html: '<p>My first post.</p>',
    date: new Date('2026-06-29T09:00:00Z'),
  },
  {
    slug: 'second',
    title: 'Second post',
    html: '<p>Still here.</p>',
    date: new Date('2026-07-06T09:00:00Z'),
  },
]

const app = new Hono()

app.get('/feed', (c) => {
  const feed = new Feed({
    title: 'Example Blog',
    link: '/',
    description: 'Notes and writing',
    language: 'en',
    author: { name: 'Ada' },
  })
  for (const post of posts) {
    feed.addItem({
      title: post.title,
      link: `/posts/${post.slug}`,
      content: post.html,
      published: post.date,
    })
  }
  return serveFeed(c, feed, { detectFromQuery: true })
})

export default app
