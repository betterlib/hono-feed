// A paged feed with RFC 5005 next, previous, first and last links.
import { Hono } from 'hono'
import { Feed, paginate, serveFeed } from 'hono-feed'

const posts = [
  { slug: 'five', title: 'The fifth post', date: new Date('2026-06-05T09:00:00Z') },
  { slug: 'four', title: 'The fourth post', date: new Date('2026-06-04T09:00:00Z') },
  { slug: 'three', title: 'The third post', date: new Date('2026-06-03T09:00:00Z') },
  { slug: 'two', title: 'The second post', date: new Date('2026-06-02T09:00:00Z') },
  { slug: 'one', title: 'The first post', date: new Date('2026-06-01T09:00:00Z') },
]

const app = new Hono()

app.get('/feed', (c) => {
  const { items, paging } = paginate(posts, {
    page: c.req.query('page'),
    perPage: 2,
    url: (page) => `/feed?page=${page}`,
  })
  const feed = new Feed({
    title: 'Paginated Example',
    link: '/',
    description: 'A small feed showing RFC 5005 pagination',
    language: 'en',
    author: { name: 'Ada' },
    paging,
  })
  for (const post of items) {
    feed.addItem({
      title: post.title,
      link: `/posts/${post.slug}`,
      content: `<p>${post.title}</p>`,
      published: post.date,
    })
  }
  return serveFeed(c, feed)
})

export default app
