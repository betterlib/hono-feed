import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lintInput } from '../../lint'
import { serveFeed } from '../../serve'
import type { FeedInput, FeedOptions, PodcastLiveItem } from '../../types'
import { validateInput } from '../../validate'
import { toAtom } from '../atom'
import { toJSONFeed } from '../json'
import { toRSS } from './index'

const live: PodcastLiveItem = {
  status: 'live',
  start: new Date('2026-09-26T07:30:00Z'),
  title: 'Live & direct',
  id: 'live-1',
  podcast: { contentLink: [{ href: '/live', text: 'Listen <live>' }] },
}
const withLive = (
  liveItem: PodcastLiveItem[],
  options: Partial<FeedOptions> = {},
  podcast: FeedOptions['podcast'] = {},
): FeedInput => ({
  options: {
    title: 't',
    link: 'https://example.com/',
    author: { name: 'Ann' },
    ...options,
    podcast: { ...podcast, liveItem },
  },
  items: [
    {
      title: 'a',
      link: 'https://example.com/1',
      content: 'x',
      published: new Date('2026-01-01T00:00:00Z'),
    },
  ],
})
const opts = { baseUrl: 'https://example.com' }
const liveXml = (xml: string) => xml.match(/<podcast:liveItem.*<\/podcast:liveItem>/)?.[0]

describe('podcast:liveItem', () => {
  it('emits status and ISO 8601 times, with the item elements inside, before the episodes', () => {
    const out = toRSS(withLive([live]), opts)
    expect(out).toContain('xmlns:podcast="https://podcastindex.org/namespace/1.0"')
    expect(out).toContain(
      '<podcast:liveItem status="live" start="2026-09-26T07:30:00.000Z"><title>Live &amp; direct</title><guid isPermaLink="false">live-1</guid><podcast:contentLink href="https://example.com/live">Listen &lt;live&gt;</podcast:contentLink></podcast:liveItem><item>',
    )
  })

  it.each(['pending', 'live', 'ended'] as const)('emits a %s stream with its end', (status) => {
    const input = withLive([{ ...live, status, end: new Date('2026-09-26T09:30:00Z') }])
    expect(() => validateInput(input, 'rss')).not.toThrow()
    expect(toRSS(input)).toContain(
      `<podcast:liveItem status="${status}" start="2026-09-26T07:30:00.000Z" end="2026-09-26T09:30:00.000Z">`,
    )
  })

  it('emits the enclosures and podcast fields of a normal item', () => {
    const out = liveXml(
      toRSS(
        withLive([
          {
            ...live,
            enclosure: { url: '/live.mp3', type: 'audio/mpeg', length: 312 },
            podcast: {
              ...live.podcast,
              person: [{ name: 'Ann' }],
              alternateEnclosure: [{ type: 'audio/mpeg', source: [{ uri: '/live' }] }],
            },
          },
        ]),
        opts,
      ),
    )
    expect(out).toContain(
      '<enclosure url="https://example.com/live.mp3" type="audio/mpeg" length="312"/>',
    )
    expect(out).toContain('<podcast:person>Ann</podcast:person>')
    expect(out).toContain('<podcast:source uri="https://example.com/live"/>')
  })

  it('declares the namespaces that only a live item needs', () => {
    const out = toRSS(
      withLive([
        {
          ...live,
          content: '<p>x</p>',
          author: { name: 'Ann' },
          commentCount: 0,
          media: { thumbnails: [{ url: '/t.jpg' }] },
          podcast: { ...live.podcast, duration: 60 },
        },
      ]),
      opts,
    )
    for (const prefix of ['content', 'dc', 'slash', 'media', 'itunes', 'podcast']) {
      expect(out).toContain(`xmlns:${prefix}=`)
    }
  })

  it('makes the HTML of live items absolute with absolutizeContent, leaving the input alone', () => {
    const input = withLive([{ ...live, content: '<img src="/a.png">' }], {
      absolutizeContent: true,
    })
    expect(liveXml(toRSS(input, opts))).toContain('<img src="https://example.com/a.png">')
    expect(input.options.podcast?.liveItem?.[0].content).toBe('<img src="/a.png">')
  })

  it('is left out of other RSS versions, Atom and JSON Feed', () => {
    const input = withLive([live])
    const quiet = { ...opts, suppressDeprecationWarnings: true }
    for (const out of [
      toRSS(input, { ...quiet, rssVersion: '0.94' }),
      toRSS(input, { ...quiet, rssVersion: '1.0' }),
      toAtom(input, opts),
      toJSONFeed(input, opts),
    ]) {
      expect(out).not.toContain('live')
    }
  })

  it('emits podcast:contentLink on a normal item too', () => {
    const input = withLive([])
    input.items[0].podcast = { contentLink: [{ href: '/watch', text: 'Watch' }] }
    const out = toRSS(input, opts)
    expect(out).toContain('xmlns:podcast=')
    expect(out).toContain(
      '<podcast:contentLink href="https://example.com/watch">Watch</podcast:contentLink>',
    )
  })
})

describe('serving live items', () => {
  it('derives Last-Modified from a live item that changed after the episodes', async () => {
    const updated = new Date('2026-09-26T07:31:00Z')
    const app = new Hono().get('/feed', (c) =>
      serveFeed(c, withLive([{ ...live, updated }]), { format: 'rss' }),
    )
    const res = await app.request('/feed')
    expect(res.headers.get('Last-Modified')).toBe(updated.toUTCString())
  })
})

describe('deprecation warnings for live items', () => {
  const { process } = globalThis as unknown as { process: { emitWarning: () => void } }
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('covers podcast.images', async () => {
    vi.resetModules()
    const { toRSS: freshToRSS } = await import('./index')
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => {})
    freshToRSS(withLive([{ ...live, podcast: { ...live.podcast, images: { srcset: 'a 1w' } } }]))
    expect(emit).toHaveBeenCalledTimes(1)
  })
})

describe('validateInput: live items', () => {
  it.each([
    [{ status: 'paused' }, 'liveItem[1].status must be "pending", "live" or "ended"'],
    [{ status: undefined }, 'liveItem[1].status must be "pending", "live" or "ended"'],
    [{ start: undefined }, 'liveItem[1].start is required'],
    [{ start: new Date('nope') }, 'liveItem[1].start must be a valid Date'],
    [{ end: new Date('nope') }, 'liveItem[1].end must be a valid Date'],
    [{ podcast: undefined }, 'liveItem[1].podcast.contentLink requires at least one entry'],
    [{ podcast: { contentLink: [] } }, 'podcast.contentLink requires at least one entry'],
    [{ podcast: { contentLink: [{ href: '/x' }] } }, 'contentLink[0].text is required'],
    [{ podcast: { contentLink: [{ text: 'x' }] } }, 'contentLink[0].href is required'],
    [{ enclosure: { url: '' } }, 'liveItem[1] "enclosure" requires a "url"'],
    [{ title: undefined }, 'RSS feed.podcast.liveItem[1] requires "title" or "description"'],
  ])('rejects %j', (change, message) => {
    const input = withLive([live, { ...live, ...change } as PodcastLiveItem])
    expect(() => validateInput(input, 'rss')).toThrow(message)
  })

  it('needs a title or description only in RSS, the one format that emits live items', () => {
    const input = withLive([{ ...live, title: undefined }])
    expect(() => validateInput(input, 'json')).not.toThrow()
  })
})

describe('lintInput: live items', () => {
  const lint = (item: PodcastLiveItem, format: 'rss' | 'atom' = 'rss') =>
    lintInput(withLive([item]), format).filter((warning) => warning.includes('liveItem'))

  it('is quiet about a complete live item', () => {
    expect(lint(live)).toEqual([])
  })

  it('reports an undeclared customXml prefix', () => {
    const item = { ...live, customXml: [{ name: 'foo:bar' }] }
    expect(lint(item)).toEqual([
      expect.stringContaining('feed.podcast.liveItem[0].customXml: the prefix "foo"'),
    ])
    expect(lint(item, 'atom')).toEqual([])
  })

  it('reports podcast text that is too long', () => {
    const person = [{ name: 'x'.repeat(129) }]
    expect(lint({ ...live, podcast: { ...live.podcast, person } })).toEqual([
      expect.stringContaining('feed.podcast.liveItem[0].podcast.person[0].name is 129 characters'),
    ])
  })
})
