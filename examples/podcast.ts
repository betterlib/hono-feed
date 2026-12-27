// A podcast feed for Apple Podcasts and Podcasting 2.0 apps. Podcast apps only read RSS, so the format is fixed.
import { Hono } from 'hono'
import { type FeedItem, serveFeed } from 'hono-feed'

const episodes: FeedItem[] = [
  {
    title: 'Pilot',
    id: 'episode-1',
    link: '/episodes/1',
    description: 'Why we started this show.',
    published: new Date('2026-06-29T09:00:00Z'),
    enclosure: { url: '/audio/1.mp3', type: 'audio/mpeg', length: 24_000_000, duration: 1800 },
    podcast: {
      season: 1,
      episode: 1,
      episodeType: 'full',
      transcript: [{ url: '/transcripts/1.vtt', type: 'text/vtt' }],
      chapters: { url: '/chapters/1.json' },
      person: [{ name: 'Ada', role: 'host' }],
      soundbite: [{ startTime: 73.5, duration: 30, title: 'The idea' }],
    },
  },
]

const app = new Hono()

app.get('/podcast.xml', (c) =>
  serveFeed(
    c,
    {
      options: {
        title: 'Example Podcast',
        link: '/',
        description: 'A show about examples',
        language: 'en',
        image: '/cover.jpg',
        podcast: {
          author: 'Ada',
          category: [{ text: 'Technology' }],
          explicit: false,
          image: '/cover.jpg',
          owner: { name: 'Ada', email: 'ada@example.com' },
          type: 'episodic',
          guid: '917393e3-1b1e-5cef-ace4-edaa54e1f810',
          locked: true,
          funding: [{ url: '/support', text: 'Support the show' }],
        },
      },
      items: episodes,
    },
    { format: 'rss' },
  ),
)

export default app
