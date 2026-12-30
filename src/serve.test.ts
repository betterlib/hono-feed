import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { describe, expect, it, vi } from 'vitest'
import { Feed } from './feed'
import { serveFeed } from './serve'
import type { FeedFormat, FeedInput, ServeFeedOptions } from './types'
import { extraHeaders } from './utils/respond'

const buildFeed = () =>
  new Feed({
    title: 'example blog',
    link: 'https://example.com/',
    author: { name: 'otnc' },
    updated: new Date('2026-06-29T00:00:00Z'),
  }).addItem({
    title: 'post 1',
    link: 'https://example.com/1',
    description: 'summary',
    published: new Date('2026-06-29T00:00:00Z'),
  })

function app() {
  const a = new Hono()
  a.get('/feed', (c) => serveFeed(c, buildFeed()))
  a.get('/atom.xml', (c) => serveFeed(c, buildFeed(), { format: 'atom' }))
  return a
}

describe('serveFeed', () => {
  it('defaults to rss with a charset content-type', async () => {
    const res = await app().request('/feed')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
  })

  it('accepts a Feed from another copy of the class, as each CommonJS entry point has its own', async () => {
    vi.resetModules()
    const { Feed: OtherFeed } = await import('./feed')
    const feed = new OtherFeed({ title: 't', link: 'https://example.com/' }).addItem({ title: 'a' })
    expect(feed).not.toBeInstanceOf(Feed)

    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, feed))
    const res = await a.request('/feed')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<item><title>a</title>')
  })

  it('negotiates from Accept and sets Vary, but not for a fixed format', async () => {
    const negotiated = await app().request('/feed', { headers: { accept: 'application/atom+xml' } })
    expect(negotiated.headers.get('content-type')).toBe('application/atom+xml; charset=utf-8')
    expect(negotiated.headers.get('vary')).toBe('Accept')

    const fixed = await app().request('/atom.xml')
    expect(fixed.headers.get('vary')).toBeNull()
  })

  it('serves Atom for generic XML when it is the default, but RSS at a .xml URL', async () => {
    const a = new Hono()
    a.get('*', (c) => serveFeed(c, buildFeed(), { defaultFormat: 'atom' }))
    const headers = { accept: 'application/xml' }
    const negotiated = await a.request('/feed', { headers })
    expect(negotiated.headers.get('content-type')).toBe('application/atom+xml; charset=utf-8')
    const byExtension = await a.request('/feed.xml', { headers })
    expect(byExtension.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
  })

  describe('headers already on the context', () => {
    const hubFeed = () => {
      const { options, items } = buildFeed().toInput()
      return { options: { ...options, hub: 'https://hub.example/' }, items }
    }
    const LINKS =
      '</style.css>; rel="preload", <https://hub.example/>; rel="hub", <http://localhost/feed>; rel="self"'

    it('keeps the Vary that cors() sets for a specific origin', async () => {
      const a = new Hono()
      a.use('*', cors({ origin: 'https://reader.example' }))
      a.get('/feed', (c) => serveFeed(c, buildFeed()))
      const res = await a.request('/feed', { headers: { origin: 'https://reader.example' } })
      const vary = res.headers.get('vary')?.split(', ').sort()
      expect(vary).toEqual(['Accept', 'Origin'])
      expect(res.headers.get('access-control-allow-origin')).toBe('https://reader.example')
    })

    it('adds to a Vary and a Link set with c.header()', async () => {
      const a = new Hono()
      a.get('/feed', (c) => {
        c.header('Vary', 'Cookie')
        c.header('Link', '</style.css>; rel="preload"')
        return serveFeed(c, hubFeed())
      })
      const res = await a.request('/feed')
      expect(res.headers.get('vary')).toBe('Cookie, Accept')
      expect(res.headers.get('link')).toBe(LINKS)
    })

    it('adds to a Vary and a Link set on c.res by a middleware', async () => {
      const a = new Hono()
      a.use('*', async (c, next) => {
        c.res.headers.set('Vary', 'Cookie')
        c.res.headers.set('Link', '</style.css>; rel="preload"')
        await next()
      })
      a.get('/feed', (c) => serveFeed(c, hubFeed()))
      const res = await a.request('/feed')
      expect(res.headers.get('vary')).toBe('Cookie, Accept')
      expect(res.headers.get('link')).toBe(LINKS)
    })

    it('adds Accept next to a value that only starts with it', async () => {
      const a = new Hono()
      a.use('*', async (c, next) => {
        c.res.headers.set('Vary', 'Accept-Encoding')
        await next()
      })
      a.get('/feed', (c) => serveFeed(c, buildFeed()))
      const res = await a.request('/feed')
      expect(res.headers.get('vary')).toBe('Accept-Encoding, Accept')
    })

    it('does not repeat a Vary or a Link that is already there', async () => {
      const a = new Hono()
      a.get('/feed', (c) => {
        c.header('Vary', 'accept')
        c.header('Link', '<https://hub.example/>; rel="hub"')
        return serveFeed(c, hubFeed())
      })
      const res = await a.request('/feed')
      expect(res.headers.get('vary')).toBe('accept')
      expect(res.headers.get('link')).toBe(
        '<https://hub.example/>; rel="hub", <http://localhost/feed>; rel="self"',
      )
    })

    it('adds nothing to a Vary of *', async () => {
      const a = new Hono()
      a.get('/feed', (c) => {
        c.header('Vary', '*')
        return serveFeed(c, buildFeed())
      })
      const res = await a.request('/feed')
      expect(res.headers.get('vary')).toBe('*')
    })

    it('does the same on a 304 answered by etagFrom', async () => {
      const a = new Hono()
      a.get('/feed', (c) => {
        c.header('Vary', 'Cookie')
        return serveFeed(c, buildFeed(), { etagFrom: () => 'v1' })
      })
      const res = await a.request('/feed', { headers: { 'if-none-match': '"v1"' } })
      expect(res.status).toBe(304)
      expect(res.headers.get('vary')).toBe('Cookie, Accept')
    })
  })

  describe('strictAccept', () => {
    it('answers 406, marked no-store, when Accept rejects every format', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { strictAccept: true }))
      const res = await a.request('/feed', { headers: { accept: '*/*;q=0' } })
      expect(res.status).toBe(406)
      expect(res.headers.get('cache-control')).toBe('no-store')
    })

    it('406 also when each format is individually rejected at q=0', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { strictAccept: true }))
      const res = await a.request('/feed', {
        headers: {
          accept:
            'application/rss+xml;q=0, application/atom+xml;q=0, application/feed+json;q=0, application/json;q=0',
        },
      })
      expect(res.status).toBe(406)
    })

    it('406 with an Atom default when generic XML at q=0 is what rejects Atom', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, buildFeed(), { defaultFormat: 'atom', strictAccept: true }),
      )
      const res = await a.request('/feed', {
        headers: { accept: 'application/xml;q=0, application/rss+xml;q=0, application/json;q=0' },
      })
      expect(res.status).toBe(406)
    })

    it('falls through to defaultFormat when Accept merely fails to match (not a rejection)', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { strictAccept: true }))
      const res = await a.request('/feed', { headers: { accept: 'text/html' } })
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
    })

    it('keeps the default (non-strict) 200 behaviour when strictAccept is unset', async () => {
      const res = await app().request('/feed', { headers: { accept: '*/*;q=0' } })
      expect(res.status).toBe(200)
    })

    it('is not consulted when the format is explicit or query/extension-detected', async () => {
      const a = new Hono()
      a.get('/rss.xml', (c) => serveFeed(c, buildFeed(), { format: 'rss', strictAccept: true }))
      const res = await a.request('/rss.xml', { headers: { accept: '*/*;q=0' } })
      expect(res.status).toBe(200)
    })

    it('answers 200 with rss when Accept asks for rss only (specific type outranks a q=0 wildcard)', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { strictAccept: true }))
      const res = await a.request('/feed', { headers: { accept: 'application/rss+xml, */*;q=0' } })
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
    })
  })

  describe('q=0 rejection', () => {
    it('does not fall back to a format the Accept header explicitly rejected via a wildcard', async () => {
      const res = await app().request('/feed', {
        headers: { accept: 'application/rss+xml;q=0, */*' },
      })
      expect(res.headers.get('content-type')).not.toBe('application/rss+xml; charset=utf-8')
    })

    it('does not fall back to defaultFormat when it alone was explicitly rejected', async () => {
      const res = await app().request('/feed', {
        headers: { accept: 'application/rss+xml;q=0' },
      })
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).not.toBe('application/rss+xml; charset=utf-8')
    })
  })

  it('answers If-None-Match with an empty 304', async () => {
    const first = await app().request('/feed')
    const etag = first.headers.get('etag') as string
    expect(etag).toMatch(/^W\//)
    const res = await app().request('/feed', { headers: { 'if-none-match': etag } })
    expect(res.status).toBe(304)
    expect(await res.text()).toBe('')
  })

  it('ignores If-None-Match on a POST request, per RFC 9110 §13.1.2/§13.1.3 (GET/HEAD only)', async () => {
    const a = new Hono()
    a.post('/feed', (c) => serveFeed(c, buildFeed()))
    const first = await a.request('/feed', { method: 'POST' })
    const etag = first.headers.get('etag') as string
    expect(etag).toMatch(/^W\//)
    const res = await a.request('/feed', {
      method: 'POST',
      headers: { 'if-none-match': etag },
    })
    expect(res.status).toBe(200)
  })

  it('returns an empty body with Content-Length for HEAD', async () => {
    const res = await app().request('/feed', { method: 'HEAD' })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('')
    expect(Number(res.headers.get('content-length'))).toBeGreaterThan(0)
  })

  it('detects the format from the query when enabled', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true }))
    const res = await a.request('/feed?format=json')
    expect(res.headers.get('content-type')).toBe('application/feed+json; charset=utf-8')
  })

  it('includes the selected format but excludes unrelated query parameters in the feedUrl', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true }))
    const res = await a.request('https://example.com/feed?format=atom&tracking=extra')
    const text = await res.text()
    expect(text).toContain('href="https://example.com/feed?format=atom"')
    expect(text).not.toContain('tracking=extra')
  })

  it('detects the format from the URL extension', async () => {
    const a = new Hono()
    a.get('/feed.json', (c) => serveFeed(c, buildFeed()))
    const res = await a.request('/feed.json')
    expect(res.headers.get('content-type')).toBe('application/feed+json; charset=utf-8')
  })

  it('answers a satisfied If-Modified-Since with 304', async () => {
    const res = await app().request('/feed', {
      headers: { 'if-modified-since': 'Wed, 01 Jul 2026 00:00:00 GMT' },
    })
    expect(res.status).toBe(304)
  })

  it('omits Cache-Control when cacheControl is false and still sets Last-Modified', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { cacheControl: false }))
    const res = await a.request('/feed')
    expect(res.headers.get('cache-control')).toBeNull()
    expect(res.headers.get('last-modified')).toBe('Mon, 29 Jun 2026 00:00:00 GMT')
  })

  it('accepts a CacheControlDirectives object as well as a raw string', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, buildFeed(), {
        cacheControl: { public: true, maxAge: 600, staleWhileRevalidate: 60 },
      }),
    )
    const res = await a.request('/feed')
    expect(res.headers.get('cache-control')).toBe('public, max-age=600, stale-while-revalidate=60')
  })

  it('serves a title-only feed: the request URL satisfies the channel <link> fallback', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, { options: { title: 'Example Blog' }, items: [] }))
    const res = await a.request('https://example.com/feed')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<link>https://example.com/feed</link>')
  })

  it('uses the request URL as the Atom feed id when the input has none', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(
        c,
        { options: { title: 't', updated: new Date('2026-06-29T00:00:00Z') }, items: [] },
        { format: 'atom' },
      ),
    )
    const res = await a.request('https://example.com/feed')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<id>https://example.com/feed</id>')
  })

  it('absolutizes a relative options.feedUrl against baseUrl instead of emitting it as-is', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, {
        options: { title: 't', link: 'https://example.com/', feedUrl: '/feed.xml' },
        items: [],
      }),
    )
    const res = await a.request('http://localhost/feed')
    const text = await res.text()
    expect(text).toContain('href="http://localhost/feed.xml"')
  })

  it('resolves a relative options.feedUrl into an absolute Atom feed id', async () => {
    const a = new Hono()
    a.get('/atom', (c) =>
      serveFeed(
        c,
        {
          options: {
            title: 't',
            feedUrl: '/feed.atom',
            updated: new Date('2026-01-01'),
            author: { name: 'A' },
          },
          items: [],
        },
        { format: 'atom' },
      ),
    )
    const res = await a.request('http://localhost/atom')
    const text = await res.text()
    expect(text).toContain('<id>http://localhost/feed.atom</id>')
  })

  it.each([
    ['the request origin', undefined, 'https://example.com'],
    ['baseUrl', 'https://public.example.com', 'https://public.example.com'],
  ])('keeps a path starting with "//" on %s in the self URL', async (_case, baseUrl, origin) => {
    const feed = new Feed({ title: 't', link: 'https://example.com/' }).addItem({ title: 'a' })
    const a = new Hono()
    a.get('*', (c) => serveFeed(c, feed, { baseUrl }))
    const body = await (await a.request('https://example.com//other.example/feed')).text()
    expect(body).toContain(`<atom:link href="${origin}//other.example/feed" rel="self"`)
  })

  it('derives the self URL from baseUrl rather than the request origin', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(
        c,
        { options: { title: 't', link: 'https://example.com/' }, items: [] },
        {
          baseUrl: 'https://public.example.com',
        },
      ),
    )
    const res = await a.request('http://internal-host/feed')
    const text = await res.text()
    expect(text).toContain('href="https://public.example.com/feed"')
    expect(text).not.toContain('internal-host')
  })

  it('keeps only selected query parameters in XML and WebSub self links', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(
        c,
        new Feed({
          title: 't',
          link: 'https://example.com/',
          author: { name: 'a' },
          updated: new Date('2026-06-29T00:00:00Z'),
          hub: '/hub',
        }),
        {
          detectFromQuery: true,
          baseUrl: 'https://public.example.com',
        },
      ),
    )
    for (const query of ['format=rss&version=2.0', 'format=atom&version=1.0']) {
      const res = await a.request(`/feed?${query}&tracking=extra`)
      const self = `https://public.example.com/feed?${query}`
      expect(res.headers.get('link')).toContain(`<${self}>; rel="self"`)
      expect(await res.text()).toContain(`href="${self.replace('&', '&amp;')}"`)
    }
  })

  it('keeps the fallback Atom id stable across query-selected self links', async () => {
    const a = new Hono()
    const feed = new Feed({
      title: 't',
      author: { name: 'a' },
      updated: new Date('2026-06-29T00:00:00Z'),
    })
    a.get('/feed', (c) =>
      serveFeed(c, feed, { detectFromQuery: true, baseUrl: 'https://example.com' }),
    )
    for (const query of ['format=atom', 'format=atom&version=1.0']) {
      const res = await a.request(`/feed?${query}`)
      const xml = await res.text()
      expect(xml).toContain('<id>https://example.com/feed</id>')
      expect(xml).toContain(`href="https://example.com/feed?${query.replace('&', '&amp;')}"`)
    }
  })

  it('derives JSON feed_url with custom keys and skips pinned or ignored selectors', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, buildFeed(), {
        detectFromQuery: true,
        formatQueryParam: 'f',
        versionQueryParam: 'v',
      }),
    )
    a.get('/pinned', (c) =>
      serveFeed(c, buildFeed(), {
        detectFromQuery: true,
        format: 'json',
        jsonFeedVersion: '1.1',
      }),
    )
    const res = await a.request('/feed?f=json&v=1&source=test')
    expect(await res.json()).toMatchObject({ feed_url: 'http://localhost/feed?f=json&v=1' })
    const pinned = await a.request('/pinned?format=rss&version=1')
    expect(await pinned.json()).toMatchObject({ feed_url: 'http://localhost/pinned' })
  })

  it('leaves an explicit feedUrl unchanged when the query selects JSON', async () => {
    const a = new Hono()
    const feedUrl = 'https://example.com/canonical?id=1'
    a.get('/feed', (c) =>
      serveFeed(c, new Feed({ title: 't', link: 'https://example.com/', feedUrl }), {
        detectFromQuery: true,
      }),
    )
    const res = await a.request('/feed?format=json')
    expect(await res.json()).toMatchObject({ feed_url: feedUrl })
  })

  it('throws TypeError on a missing title', () => {
    const c = {
      req: { url: 'https://example.com/feed', method: 'GET', header: () => undefined },
    } as unknown as Parameters<typeof serveFeed>[0]
    expect(() => serveFeed(c, { options: { title: '' }, items: [] })).toThrow(TypeError)
  })

  describe('version from the query', () => {
    const buildFeedWithLanguage = () =>
      new Feed({
        title: 'example blog',
        link: 'https://example.com/',
        language: 'en',
        author: { name: 'otnc' },
        updated: new Date('2026-06-29T00:00:00Z'),
      }).addItem({
        title: 'post 1',
        link: 'https://example.com/1',
        description: 'summary',
        published: new Date('2026-06-29T00:00:00Z'),
      })

    it('honours ?version= when detectFromQuery is enabled', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeedWithLanguage(), { detectFromQuery: true }))
      const res = await a.request('/feed?version=0.91')
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('<language>en</language>')
    })

    it('ignores the query when rssVersion is pinned in code', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, buildFeedWithLanguage(), { detectFromQuery: true, rssVersion: '2.0' }),
      )
      const res = await a.request('/feed?version=0.91')
      expect(await res.text()).not.toContain('rdf')
    })

    it('answers 400 for an unknown version value, marked no-store', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeedWithLanguage(), { detectFromQuery: true }))
      const res = await a.request('/feed?version=9.9')
      expect(res.status).toBe(400)
      expect(res.headers.get('cache-control')).toBe('no-store')
    })

    it('answers 422 when the query-selected version cannot be generated from the data, marked no-store', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true }))
      const res = await a.request('/feed?version=0.91')
      expect(res.status).toBe(422)
      expect(res.headers.get('cache-control')).toBe('no-store')
      expect(await res.text()).toContain('RSS 0.91 requires "language"')
    })

    it('still throws when the same failure comes from a version pinned in code', () => {
      const c = {
        req: { url: 'https://example.com/feed', method: 'GET', header: () => undefined },
      } as unknown as Parameters<typeof serveFeed>[0]
      expect(() => serveFeed(c, buildFeed(), { rssVersion: '0.91' })).toThrow(TypeError)
    })

    it('answers 422 when query-selected Atom fails validation (missing author or item link/content), marked no-store', async () => {
      const rssOnly = new Feed({
        title: 'example blog',
        link: 'https://example.com/',
        updated: new Date('2026-06-29T00:00:00Z'),
      }).addItem({
        title: 'post 1',
        description: 'summary',
        published: new Date('2026-06-29T00:00:00Z'),
      })

      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, rssOnly, { detectFromQuery: true }))

      const atomDefault = await a.request('/feed?format=atom')
      expect(atomDefault.status).toBe(422)
      expect(atomDefault.headers.get('cache-control')).toBe('no-store')
      expect(await atomDefault.text()).toContain('author')

      const atom03 = await a.request('/feed?format=atom&version=0.3')
      expect(atom03.status).toBe(422)
      expect(atom03.headers.get('cache-control')).toBe('no-store')

      const noItemLink = new Feed({
        title: 'example blog',
        link: 'https://example.com/',
        author: { name: 'otnc' },
      }).addItem({
        title: 'post 1',
        id: 'https://example.com/1',
        published: new Date('2026-06-29T00:00:00Z'),
      })
      const a2 = new Hono()
      a2.get('/feed', (c) => serveFeed(c, noItemLink, { detectFromQuery: true }))
      const missingLinkRes = await a2.request('/feed?format=atom')
      expect(missingLinkRes.status).toBe(422)
      expect(missingLinkRes.headers.get('cache-control')).toBe('no-store')
      expect(await missingLinkRes.text()).toContain('link')
    })

    it('answers 422 when query-selected old RSS versions fail item/data requirements, marked no-store', async () => {
      const noItemLink = new Feed({
        title: 'example blog',
        link: 'https://example.com/',
        language: 'en',
      }).addItem({
        title: 'post 1',
        description: 'summary',
      })
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, noItemLink, { detectFromQuery: true }))

      const rss091 = await a.request('/feed?version=0.91')
      expect(rss091.status).toBe(422)
      expect(rss091.headers.get('cache-control')).toBe('no-store')
      expect(await rss091.text()).toContain('RSS 0.91 item requires "link"')

      const rss090 = await a.request('/feed?version=0.90')
      expect(rss090.status).toBe(422)
      expect(rss090.headers.get('cache-control')).toBe('no-store')
      expect(await rss090.text()).toContain('RSS 0.90 item requires "link"')
    })

    it('answers 422 for query-selected incompatible XML version combinations, and throws when pinned in code', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, buildFeedWithLanguage(), { detectFromQuery: true, xmlVersion: '1.1' }),
      )

      // RSS 2.0 + XML 1.1 succeeds by default.
      const ok = await a.request('/feed')
      expect(ok.status).toBe(200)

      const atomQuery = await a.request('/feed?format=atom')
      expect(atomQuery.status).toBe(422)
      expect(atomQuery.headers.get('cache-control')).toBe('no-store')
      expect(await atomQuery.text()).toContain('XML 1.0')

      const atomVersionQuery = await a.request('/feed?format=atom&version=1.0')
      expect(atomVersionQuery.status).toBe(422)
      expect(atomVersionQuery.headers.get('cache-control')).toBe('no-store')

      const rss090Query = await a.request('/feed?version=0.90')
      expect(rss090Query.status).toBe(422)
      expect(rss090Query.headers.get('cache-control')).toBe('no-store')
      expect(await rss090Query.text()).toContain('XML 1.0')

      const c = {
        req: { url: 'https://example.com/feed', method: 'GET', header: () => undefined },
      } as unknown as Parameters<typeof serveFeed>[0]
      expect(() => serveFeed(c, buildFeed(), { format: 'atom', xmlVersion: '1.1' })).toThrow(
        TypeError,
      )
      expect(() => serveFeed(c, buildFeed(), { rssVersion: '0.90', xmlVersion: '1.1' })).toThrow(
        TypeError,
      )
      expect(() =>
        serveFeed(
          c,
          { options: { title: 't', link: 'https://example.com/' }, items: [] },
          { format: 'atom' },
        ),
      ).toThrow(TypeError)
    })

    it('still throws for a query-selected format when its version is pinned in code', () => {
      const request = (query: string) =>
        ({
          req: {
            url: `https://example.com/feed?${query}`,
            method: 'GET',
            header: () => undefined,
          },
        }) as unknown as Parameters<typeof serveFeed>[0]

      expect(() =>
        serveFeed(request('format=rss'), buildFeed(), {
          detectFromQuery: true,
          rssVersion: '0.91',
        }),
      ).toThrow(/RSS 0\.91 requires "language"/)

      const noLink = {
        options: { title: 't', id: 'urn:example:feed', author: { name: 'otnc' } },
        items: [
          {
            title: 'post 1',
            id: 'urn:example:1',
            content: 'body',
            published: new Date('2026-06-29T00:00:00Z'),
          },
        ],
      }
      expect(() =>
        serveFeed(request('format=atom'), noLink, { detectFromQuery: true, atomVersion: '0.3' }),
      ).toThrow(/Atom 0\.3 requires "link"/)
    })

    it('answers 422 for a query-selected format when only another format has a pinned version', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(
          c,
          {
            options: { title: 't', link: 'https://example.com/' },
            items: [{ title: 'post 1', link: 'https://example.com/1' }],
          },
          { detectFromQuery: true, rssVersion: '2.0' },
        ),
      )
      expect((await a.request('/feed?format=rss')).status).toBe(200)
      expect((await a.request('/feed?format=atom')).status).toBe(422)
    })

    it.each(['format=rss', 'format=atom', 'format=json', 'version=2.0'])(
      'still throws for data that is invalid in every format with ?%s',
      (query) => {
        const c = {
          req: {
            url: `https://example.com/feed?${query}`,
            method: 'GET',
            header: () => undefined,
          },
        } as unknown as Parameters<typeof serveFeed>[0]
        const options = { title: 't', link: 'https://example.com/' }
        const serve = (input: Parameters<typeof serveFeed>[1]) => () =>
          serveFeed(c, input, { detectFromQuery: true })

        expect(serve({ options: { ...options, title: '' }, items: [] })).toThrow(
          /feed "title" is required/,
        )
        expect(serve({ options, items: [{ title: 5 as never }] })).toThrow(
          /item\[0\] "title" must be a string/,
        )
        expect(serve({ options, items: [{ title: 'p', published: new Date('nope') }] })).toThrow(
          /valid Date/,
        )
      },
    )

    it('lets formatQueryParam and versionQueryParam be renamed', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, buildFeedWithLanguage(), {
          detectFromQuery: true,
          formatQueryParam: 'f',
          versionQueryParam: 'v',
        }),
      )
      const res = await a.request('/feed?f=rss&v=0.91')
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('<language>en</language>')

      // The default names no longer apply once renamed.
      const ignored = await a.request('/feed?format=json&version=0.91')
      expect(ignored.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
    })

    it('detects the format from the query while ignoring the version query when disabled', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, buildFeed(), { detectFormatFromQuery: true, detectVersionFromQuery: false }),
      )
      const res = await a.request('/feed?format=atom&version=0.91')
      expect(res.headers.get('content-type')).toBe('application/atom+xml; charset=utf-8')
    })

    it('detects the version from the query while ignoring the format query when disabled', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, buildFeedWithLanguage(), {
          detectFormatFromQuery: false,
          detectVersionFromQuery: true,
        }),
      )
      const res = await a.request('/feed?format=atom&version=0.91')
      expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
      expect(await res.text()).toContain('<language>en</language>')
    })

    it('detectFromQuery still enables both when the granular options are unset', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeedWithLanguage(), { detectFromQuery: true }))
      const res = await a.request('/feed?format=atom&version=0.3')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('application/atom+xml; charset=utf-8')
    })

    it('honours ?version= for atom, and answers 400 for an unknown atom version', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true, format: 'atom' }))
      const ok = await a.request('/feed?version=0.3')
      expect(ok.status).toBe(200)
      expect(ok.headers.get('content-type')).toBe('application/atom+xml; charset=utf-8')

      const bad = await a.request('/feed?version=9.9')
      expect(bad.status).toBe(400)
      expect(bad.headers.get('cache-control')).toBe('no-store')
    })

    it('honours ?version= for json, and answers 400 for an unknown json version', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true, format: 'json' }))
      const ok = await a.request('/feed?version=1')
      expect(ok.status).toBe(200)
      const json = await ok.json()
      expect(json.version).toBe('https://jsonfeed.org/version/1')

      const bad = await a.request('/feed?version=9.9')
      expect(bad.status).toBe(400)
      expect(bad.headers.get('cache-control')).toBe('no-store')
    })
  })

  describe('WebSub Link headers (W3C WebSub §4)', () => {
    const hubApp = (hub?: string | string[]) => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(
          c,
          new Feed({ title: 't', link: 'https://example.com/', hub }).addItem({ title: 'a' }),
        ),
      )
      return a
    }

    it('advertises the hub and the self URL in a Link header when a hub is set', async () => {
      const res = await hubApp('/hub').request('https://example.com/feed')
      expect(res.headers.get('link')).toBe(
        '<https://example.com/hub>; rel="hub", <https://example.com/feed>; rel="self"',
      )
    })

    it('lists every hub, absolutized, before the self URL', async () => {
      const res = await hubApp(['https://a.example/hub', '/b']).request('https://example.com/feed')
      expect(res.headers.get('link')).toBe(
        '<https://a.example/hub>; rel="hub", <https://example.com/b>; rel="hub", <https://example.com/feed>; rel="self"',
      )
    })

    it('sends no Link header without a hub', async () => {
      const res = await hubApp().request('https://example.com/feed')
      expect(res.headers.get('link')).toBeNull()
    })

    it('keeps the Link header on a 304', async () => {
      const a = hubApp('/hub')
      const first = await a.request('https://example.com/feed')
      const res = await a.request('https://example.com/feed', {
        headers: { 'if-none-match': first.headers.get('etag') as string },
      })
      expect(res.status).toBe(304)
      expect(res.headers.get('link')).toContain('rel="hub"')
    })
  })

  describe('conditional requests', () => {
    it('answers a non-matching If-None-Match with a full 200 response', async () => {
      const res = await app().request('/feed', {
        headers: { 'if-none-match': '"not-the-etag"' },
      })
      expect(res.status).toBe(200)
      expect((await res.text()).length).toBeGreaterThan(0)
    })

    it('matches a weak etag among several comma-separated If-None-Match candidates', async () => {
      const first = await app().request('/feed')
      const etag = first.headers.get('etag') as string
      const res = await app().request('/feed', {
        headers: { 'if-none-match': `"something-else", ${etag}` },
      })
      expect(res.status).toBe(304)
    })

    it('treats If-None-Match: * as always matching', async () => {
      const res = await app().request('/feed', { headers: { 'if-none-match': '*' } })
      expect(res.status).toBe(304)
    })

    it('ignores an unparsable If-Modified-Since and returns 200', async () => {
      const res = await app().request('/feed', {
        headers: { 'if-modified-since': 'not-a-date' },
      })
      expect(res.status).toBe(200)
    })

    it('ignores an If-Modified-Since that is a date but not an HTTP-date (RFC 9110 §13.1.3)', async () => {
      const res = await app().request('/feed', {
        headers: { 'if-modified-since': '2026-07-01' },
      })
      expect(res.status).toBe(200)
    })

    it('leaves representation metadata off a 304, keeping Last-Modified only without an ETag (RFC 9110 §15.4.5)', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { contentDisposition: 'inline' }))
      a.get('/no-etag', (c) => serveFeed(c, buildFeed(), { etag: false }))
      const first = await a.request('/feed')
      const byEtag = await a.request('/feed', {
        headers: { 'if-none-match': first.headers.get('etag') ?? '' },
      })
      expect(byEtag.status).toBe(304)
      expect(byEtag.headers.get('content-type')).toBeNull()
      expect(byEtag.headers.get('content-disposition')).toBeNull()
      expect(byEtag.headers.get('last-modified')).toBeNull()
      expect(byEtag.headers.get('etag')).toBe(first.headers.get('etag'))
      expect(byEtag.headers.get('cache-control')).toBe('public, max-age=3600')

      const byDate = await a.request('/no-etag', {
        headers: { 'if-modified-since': 'Wed, 01 Jul 2026 00:00:00 GMT' },
      })
      expect(byDate.status).toBe(304)
      expect(byDate.headers.get('content-type')).toBeNull()
      expect(byDate.headers.get('last-modified')).toBe('Mon, 29 Jun 2026 00:00:00 GMT')
    })

    it('sends the current time as Last-Modified when the latest date is in the future (RFC 9110 §8.8.2.1)', async () => {
      vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z'), toFake: ['Date'] })
      try {
        const scheduled = new Feed({ title: 't', link: 'https://example.com/' }).addItem({
          title: 'a',
          published: new Date('2026-02-01T00:00:00Z'),
        })
        const a = new Hono()
        a.get('/feed', (c) => serveFeed(c, scheduled, { etag: false }))
        const first = await a.request('/feed')
        const lastModified = first.headers.get('last-modified') ?? ''
        expect(lastModified).toBe('Thu, 01 Jan 2026 00:00:00 GMT')

        // The feed may still change before that date, so the time it was fetched is not enough for a 304.
        vi.setSystemTime(new Date('2026-01-02T00:00:00Z'))
        const later = await a.request('/feed', { headers: { 'if-modified-since': lastModified } })
        expect(later.status).toBe(200)
      } finally {
        vi.useRealTimers()
      }
    })

    it('ignores If-Modified-Since when If-None-Match is present, even with no ETag to compare (RFC 9110 §13.1.3)', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { etag: false }))
      const res = await a.request('/feed', {
        headers: {
          'if-none-match': '"stale-etag"',
          'if-modified-since': 'Wed, 01 Jul 2026 00:00:00 GMT', // would satisfy IMS alone
        },
      })
      expect(res.status).toBe(200)
    })
  })

  describe('etag / lastModified toggles', () => {
    it('omits ETag when etag is false', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { etag: false }))
      const res = await a.request('/feed')
      expect(res.headers.get('etag')).toBeNull()
    })

    it('omits Last-Modified when lastModified is false', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { lastModified: false }))
      const res = await a.request('/feed')
      expect(res.headers.get('last-modified')).toBeNull()
    })

    it('omits Last-Modified when there is no date anywhere in the feed', async () => {
      const a = new Hono()
      a.get('/feed', (c) =>
        serveFeed(c, {
          options: { title: 't', link: 'https://example.com/' },
          items: [{ title: 'a', link: 'https://example.com/1', description: 'd' }],
        }),
      )
      const res = await a.request('/feed')
      expect(res.headers.get('last-modified')).toBeNull()
    })

    it('matches If-None-Match against a custom etag function for 304', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { etag: () => 'rev-42' }))
      const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-42"' } })
      expect(res.status).toBe(304)
    })

    it('matches an If-None-Match tag containing a comma (a legal etagc character)', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { etag: () => '"rev-1,2"' }))
      const res = await a.request('/feed', { headers: { 'if-none-match': '"rev-1,2"' } })
      expect(res.status).toBe(304)
    })

    it('matches a comma-containing tag among a comma-separated list of candidates', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { etag: () => '"rev-1,2"' }))
      const res = await a.request('/feed', {
        headers: { 'if-none-match': '"something-else", "rev-1,2"' },
      })
      expect(res.status).toBe(304)
    })

    it('does not match when no candidate equals a comma-containing tag', async () => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, buildFeed(), { etag: () => '"rev-1,2"' }))
      const res = await a.request('/feed', { headers: { 'if-none-match': '"rev-1", "2"' } })
      expect(res.status).toBe(200)
    })

    it('treats an If-None-Match value with no quoted entity-tags as a non-match', async () => {
      const res = await app().request('/feed', {
        headers: { 'if-none-match': 'garbage-no-quotes' },
      })
      expect(res.status).toBe(200)
    })
  })
})

describe('serveFeed: an empty id or link, as a CMS sends for an unset field', () => {
  const FORMATS = ['rss', 'atom', 'json'] as const
  const serve = async (input: FeedInput, format: FeedFormat, options: ServeFeedOptions = {}) => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, input, { format, ...options }))
    const res = await a.request('https://example.com/feed')
    return { status: res.status, body: await res.text() }
  }
  const author = { name: 'Ada' }
  const updated = new Date(0)
  const item = { title: 'Post', link: '/post', content: 'x', published: updated }

  it.each(FORMATS)('counts as unset in %s', async (format) => {
    const empty = {
      options: { title: 'Blog', author, updated, id: '', link: '', feedUrl: '' },
      items: [{ ...item, id: '' }],
    }
    const unset = { options: { title: 'Blog', author, updated }, items: [item] }
    const res = await serve(empty, format)
    expect(res.status).toBe(200)
    expect(res).toEqual(await serve(unset, format))
  })

  it.each(['0.90', '1.0', '1.1'] as const)('counts as unset in RSS %s', async (rssVersion) => {
    const options = { title: 'Blog', id: '', link: '' }
    const res = await serve({ options, items: [{ ...item, id: '' }] }, 'rss', { rssVersion })
    expect(res.status).toBe(200)
    expect(res.body).toContain('<link>https://example.com/feed</link>')
    expect(res.body).toContain('<link>https://example.com/post</link>')
  })
})

describe('serveFeed: lazy input', () => {
  it('stays synchronous when input is a plain object and etagFrom is unset (regression)', async () => {
    let wasPromise: boolean | undefined
    const a = new Hono()
    a.get('/feed', (c) => {
      const res = serveFeed(c, buildFeed())
      wasPromise = res instanceof Promise
      return res
    })
    const res = await a.request('/feed')
    expect(wasPromise).toBe(false)
    expect(res.status).toBe(200)
  })

  it('stays synchronous when a lazy input function itself resolves synchronously', async () => {
    let wasPromise: boolean | undefined
    const a = new Hono()
    a.get('/feed', (c) => {
      const res = serveFeed(c, () => buildFeed())
      wasPromise = res instanceof Promise
      return res
    })
    const res = await a.request('/feed')
    expect(wasPromise).toBe(false)
    expect(res.status).toBe(200)
  })

  it('returns a Promise when the lazy input function is itself async', async () => {
    let wasPromise: boolean | undefined
    const a = new Hono()
    a.get('/feed', (c) => {
      const res = serveFeed(c, async () => buildFeed())
      wasPromise = res instanceof Promise
      return res
    })
    const res = await a.request('/feed')
    expect(wasPromise).toBe(true)
    expect(res.status).toBe(200)
  })

  it('works with the default body-hash ETag: resolves once, 304s on a matching If-None-Match', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn))
    const first = await a.request('/feed')
    expect(first.status).toBe(200)
    const etag = first.headers.get('etag') as string
    const second = await a.request('/feed', { headers: { 'if-none-match': etag } })
    expect(second.status).toBe(304)
    expect(inputFn).toHaveBeenCalledTimes(2) // once per request — no etagFrom short-circuit here
  })
})

// Promise-like, but not an instance of the global Promise, as query builders and other realms return.
function thenable<T>(value: T | Promise<T>): PromiseLike<T> {
  const promise = Promise.resolve(value)
  // biome-ignore lint/suspicious/noThenProperty: a thenable is what these tests are about
  return { then: (onFulfilled, onRejected) => promise.then(onFulfilled, onRejected) }
}

describe('serveFeed: items without a title', () => {
  const app = (item: FeedInput['items'][number]) => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(
        c,
        {
          options: { title: 't', link: 'https://example.com/', author: { name: 'Ann' } },
          items: [{ link: 'https://example.com/1', published: new Date(0), ...item }],
        },
        { detectFromQuery: true },
      ),
    )
    return a
  }

  it('serves them as RSS 2.0, Atom 1.0 and JSON Feed', async () => {
    const a = app({ description: 'Just a note' })
    const rss = await (await a.request('/feed?format=rss')).text()
    expect(rss).toContain('<item><link>https://example.com/1</link>')
    const atom = await (await a.request('/feed?format=atom')).text()
    expect(atom).toContain('<entry><id>https://example.com/1</id><title/>')
    const json = (await (await a.request('/feed?format=json')).json()) as { items: object[] }
    expect(json.items[0]).not.toHaveProperty('title')
  })

  it('answers 422 for a queried version that requires a title', async () => {
    const res = await app({ description: 'Just a note' }).request('/feed?format=rss&version=1.0')
    expect(res.status).toBe(422)
    expect(await res.text()).toBe('hono-feed: RSS 1.0 item[0] requires "title"')
  })
})

describe('serveFeed: thenables', () => {
  it('awaits a thenable from a lazy input', async () => {
    let wasPromise: boolean | undefined
    const a = new Hono()
    a.get('/feed', (c) => {
      const res = serveFeed(c, () => thenable(buildFeed()))
      wasPromise = res instanceof Promise
      return res
    })
    const res = await a.request('/feed')
    expect(wasPromise).toBe(true)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<rss')
  })

  it('awaits a thenable from etagFrom, on a match and on a miss', async () => {
    const inputFn = vi.fn(() => thenable(buildFeed()))
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => thenable('rev-1') }))
    const match = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-1"' } })
    expect(match.status).toBe(304)
    expect(inputFn).not.toHaveBeenCalled()
    const miss = await a.request('/feed', { headers: { 'if-none-match': 'W/"stale"' } })
    expect(miss.status).toBe(200)
    expect(miss.headers.get('etag')).toBe('W/"rev-1"')
  })

  it('passes on the error of a thenable that rejects', async () => {
    const a = new Hono()
    a.onError((err, c) => c.text(err.message, 500))
    a.get('/feed', (c) =>
      serveFeed(c, () => thenable<FeedInput>(Promise.reject(new Error('db down')))),
    )
    const res = await a.request('/feed')
    expect(res.status).toBe(500)
    expect(await res.text()).toBe('db down')
  })
})

describe('serveFeed: stylesheet', () => {
  const serve = async (options: ServeFeedOptions) => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), options))
    return (await a.request('https://example.com/feed')).text()
  }
  const instruction = '<?xml-stylesheet type="text/css" href="https://example.com/feed.css"?>'

  it.each<ServeFeedOptions>([
    { format: 'rss' },
    { format: 'rss', rssVersion: '0.92' },
    { format: 'rss', rssVersion: '1.0' },
    { format: 'rss', rssVersion: '1.1' },
    { format: 'atom' },
    { format: 'atom', atomVersion: '0.3' },
  ])('adds only the instruction, with an absolute URL, for %o', async (version) => {
    const options = { ...version, suppressDeprecationWarnings: true }
    const plain = await serve(options)
    const styled = await serve({ ...options, stylesheet: '/feed.css' })
    expect(plain).not.toContain('xml-stylesheet')
    expect(styled).toMatch(/^<\?xml version="1\.0" encoding="utf-8"\?><\?xml-stylesheet /)
    expect(styled.replace(instruction, '')).toBe(plain)
  })

  it.each<ServeFeedOptions>([{ format: 'json' }, { format: 'rss', rssVersion: '0.90' }])(
    'is ignored for %o',
    async (version) => {
      const options = { ...version, suppressDeprecationWarnings: true }
      expect(await serve({ ...options, stylesheet: '/feed.css' })).toBe(await serve(options))
    },
  )
})

describe('serveFeed: etagFrom', () => {
  it('answers 304 from a matching If-None-Match without ever resolving input', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => 'rev-1' }))
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-1"' } })
    expect(res.status).toBe(304)
    expect(inputFn).not.toHaveBeenCalled()
  })

  it('answers 304 for HEAD too, without resolving input', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => 'rev-1' }))
    const res = await a.request('/feed', {
      method: 'HEAD',
      headers: { 'if-none-match': 'W/"rev-1"' },
    })
    expect(res.status).toBe(304)
    expect(await res.text()).toBe('')
    expect(inputFn).not.toHaveBeenCalled()
  })

  it('ignores If-None-Match on a POST request and resolves input normally (etagFrom path)', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.post('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => 'rev-post' }))
    const res = await a.request('/feed', {
      method: 'POST',
      headers: { 'if-none-match': 'W/"rev-post"' },
    })
    expect(res.status).toBe(200)
    expect(inputFn).toHaveBeenCalled()
  })

  it('carries Vary: Accept on the 304 short-circuit when the format was negotiated', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { etagFrom: () => 'rev-vary' }))
    const res = await a.request('/feed', {
      headers: { accept: 'application/atom+xml', 'if-none-match': 'W/"rev-vary"' },
    })
    expect(res.status).toBe(304)
    expect(res.headers.get('vary')).toBe('Accept')
  })

  it('omits Vary on the 304 short-circuit when the format was not negotiated (explicit format)', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, buildFeed(), { format: 'rss', etagFrom: () => 'rev-novary' }),
    )
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-novary"' } })
    expect(res.status).toBe(304)
    expect(res.headers.get('vary')).toBeNull()
  })

  it('a weak-compared match (bare quoted tag) still short-circuits', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => 'rev-1' }))
    const res = await a.request('/feed', { headers: { 'if-none-match': '"rev-1"' } })
    expect(res.status).toBe(304)
    expect(inputFn).not.toHaveBeenCalled()
  })

  it('resolves input and uses the etagFrom tag as the ETag when If-None-Match does not match', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => 'rev-2' }))
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"stale"' } })
    expect(res.status).toBe(200)
    expect(res.headers.get('etag')).toBe('W/"rev-2"')
    expect(inputFn).toHaveBeenCalledTimes(1)
  })

  it('resolves input normally when there is no If-None-Match at all', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: () => 'rev-3' }))
    const res = await a.request('/feed')
    expect(res.status).toBe(200)
    expect(res.headers.get('etag')).toBe('W/"rev-3"')
    expect(inputFn).toHaveBeenCalledTimes(1)
  })

  it('ignores If-Modified-Since when If-None-Match is present but does not match the etagFrom tag', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { etagFrom: () => 'rev-4' }))
    const res = await a.request('/feed', {
      headers: {
        'if-none-match': 'W/"stale"',
        'if-modified-since': 'Wed, 01 Jul 2026 00:00:00 GMT', // would satisfy IMS alone
      },
    })
    expect(res.status).toBe(200)
  })

  it('leaves Content-Disposition off the etagFrom 304 short-circuit', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, buildFeed(), { etagFrom: () => 'rev-7', contentDisposition: 'inline' }),
    )
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-7"' } })
    expect(res.status).toBe(304)
    expect(res.headers.get('content-disposition')).toBeNull()
  })

  it('still answers a satisfied If-Modified-Since with 304 when there is no If-None-Match', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { etagFrom: () => 'rev-5' }))
    const res = await a.request('/feed', {
      headers: { 'if-modified-since': 'Wed, 01 Jul 2026 00:00:00 GMT' },
    })
    expect(res.status).toBe(304)
  })

  it('accepts an async etagFrom and stays correct end-to-end', async () => {
    const inputFn = vi.fn(() => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: async () => 'rev-6' }))
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-6"' } })
    expect(res.status).toBe(304)
    expect(inputFn).not.toHaveBeenCalled()
  })

  it('serializes a CacheControlDirectives object on the etagFrom 304 short-circuit', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, buildFeed(), {
        etagFrom: () => 'rev-cc',
        cacheControl: { public: true, maxAge: 600 },
      }),
    )
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-cc"' } })
    expect(res.status).toBe(304)
    expect(res.headers.get('cache-control')).toBe('public, max-age=600')
  })

  it('omits Cache-Control on the etagFrom 304 short-circuit when cacheControl is false', async () => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(c, buildFeed(), { etagFrom: () => 'rev-cc2', cacheControl: false }),
    )
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-cc2"' } })
    expect(res.status).toBe(304)
    expect(res.headers.get('cache-control')).toBeNull()
  })

  it('returns a Promise when etagFrom is itself async, even if it matches', async () => {
    let wasPromise: boolean | undefined
    const a = new Hono()
    a.get('/feed', (c) => {
      const res = serveFeed(c, buildFeed(), { etagFrom: async () => 'rev-7' })
      wasPromise = res instanceof Promise
      return res
    })
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-7"' } })
    expect(wasPromise).toBe(true)
    expect(res.status).toBe(304)
  })

  it('stays synchronous at runtime when etagFrom resolves synchronously and input is a plain object', async () => {
    let wasPromise: boolean | undefined
    const a = new Hono()
    a.get('/feed', (c) => {
      const res = serveFeed(c, buildFeed(), { etagFrom: () => 'rev-8' })
      wasPromise = res instanceof Promise
      return res
    })
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"rev-8"' } })
    expect(wasPromise).toBe(false)
    expect(res.status).toBe(304)
  })

  it('resolves both an async etagFrom and a lazy async input when neither short-circuits', async () => {
    const inputFn = vi.fn(async () => buildFeed())
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, inputFn, { etagFrom: async () => 'rev-9' }))
    const res = await a.request('/feed', { headers: { 'if-none-match': 'W/"stale"' } })
    expect(res.status).toBe(200)
    expect(res.headers.get('etag')).toBe('W/"rev-9"')
    expect(inputFn).toHaveBeenCalledTimes(1)
  })

  it('a strictAccept 406 short-circuits before etagFrom is ever called', async () => {
    const etagFromFn = vi.fn(() => 'rev-10')
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { strictAccept: true, etagFrom: etagFromFn }))
    const res = await a.request('/feed', { headers: { accept: '*/*;q=0' } })
    expect(res.status).toBe(406)
    expect(etagFromFn).not.toHaveBeenCalled()
  })

  it('Last-Modified is still derived from the resolved feed on the non-304 path', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, buildFeed(), { etagFrom: () => 'rev-11' }))
    const res = await a.request('/feed')
    expect(res.headers.get('last-modified')).toBe('Mon, 29 Jun 2026 00:00:00 GMT')
  })
})

describe('robots and contentDisposition options', () => {
  const appWith = (options: Parameters<typeof serveFeed>[2]) => {
    const a = new Hono()
    a.get('/feed', (c) =>
      serveFeed(
        c,
        new Feed({ title: 't', link: 'https://example.com/' }).addItem({ title: 'a' }),
        options,
      ),
    )
    return a
  }

  it('sends neither header by default', async () => {
    const res = await appWith({}).request('https://example.com/feed')
    expect(res.headers.get('x-robots-tag')).toBeNull()
    expect(res.headers.get('content-disposition')).toBeNull()
  })

  it('sends X-Robots-Tag from robots', async () => {
    const res = await appWith({ robots: 'noindex' }).request('https://example.com/feed')
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('builds inline and attachment Content-Disposition from a filename', async () => {
    const inline = await appWith({ contentDisposition: { filename: 'feed.xml' } }).request(
      'https://example.com/feed',
    )
    expect(inline.headers.get('content-disposition')).toBe('inline; filename="feed.xml"')
    const attachment = await appWith({
      contentDisposition: { filename: 'feed.xml', type: 'attachment' },
    }).request('https://example.com/feed')
    expect(attachment.headers.get('content-disposition')).toBe('attachment; filename="feed.xml"')
  })

  it('sends a raw Content-Disposition string as-is', async () => {
    const res = await appWith({ contentDisposition: 'attachment' }).request(
      'https://example.com/feed',
    )
    expect(res.headers.get('content-disposition')).toBe('attachment')
  })

  it('gives a non-ASCII filename an ASCII fallback plus an RFC 8187 filename*', async () => {
    const res = await appWith({ contentDisposition: { filename: 'ブログ "x".xml' } }).request(
      'https://example.com/feed',
    )
    expect(res.headers.get('content-disposition')).toBe(
      `inline; filename="___ \\"x\\".xml"; filename*=UTF-8''%E3%83%96%E3%83%AD%E3%82%B0%20%22x%22.xml`,
    )
  })

  it('rejects control characters instead of splitting the header', () => {
    expect(() => extraHeaders({ robots: 'noindex\r\nSet-Cookie: a=b' })).toThrow(TypeError)
    expect(() => extraHeaders({ contentDisposition: { filename: 'a\nb' } })).toThrow(TypeError)
    expect(() => extraHeaders({ contentDisposition: 'inline\r\nX: y' })).toThrow(TypeError)
  })

  it('also sends them on a 304', async () => {
    const app = appWith({ robots: 'noindex' })
    const first = await app.request('https://example.com/feed')
    const res = await app.request('https://example.com/feed', {
      headers: { 'If-None-Match': first.headers.get('etag') ?? '' },
    })
    expect(res.status).toBe(304)
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
  })
})

describe('Content-Language header', () => {
  const feedWithLang = (language?: string) =>
    new Feed({
      title: 't',
      link: 'https://example.com/',
      language,
      author: { name: 'a' },
      updated: new Date('2026-06-29T00:00:00Z'),
    }).addItem({
      title: 'a',
      link: 'https://example.com/1',
      description: 'd',
      published: new Date('2026-06-29T00:00:00Z'),
    })

  it('sends Content-Language from feed language across RSS, Atom, and JSON Feed', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, feedWithLang('en-US'), { detectFromQuery: true }))

    for (const format of ['rss', 'atom', 'json'] as const) {
      const res = await a.request(`https://example.com/feed?format=${format}`)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-language')).toBe('en-US')
    }
  })

  it('omits Content-Language when language is absent or empty', async () => {
    const a = new Hono()
    a.get('/unset', (c) => serveFeed(c, feedWithLang(undefined)))
    a.get('/empty', (c) => serveFeed(c, feedWithLang('')))

    expect(
      (await a.request('https://example.com/unset')).headers.get('content-language'),
    ).toBeNull()
    expect(
      (await a.request('https://example.com/empty')).headers.get('content-language'),
    ).toBeNull()
  })

  it('keeps Content-Language on HEAD and conditional 304 responses', async () => {
    const a = new Hono()
    a.get('/feed', (c) => serveFeed(c, feedWithLang('ja')))
    a.get('/no-etag', (c) => serveFeed(c, feedWithLang('ja'), { etag: false }))

    const head = await a.request('https://example.com/feed', { method: 'HEAD' })
    expect(head.status).toBe(200)
    expect(head.headers.get('content-language')).toBe('ja')

    const first = await a.request('https://example.com/feed')
    const byEtag = await a.request('https://example.com/feed', {
      headers: { 'if-none-match': first.headers.get('etag') ?? '' },
    })
    expect(byEtag.status).toBe(304)
    expect(byEtag.headers.get('content-language')).toBe('ja')

    const byDate = await a.request('https://example.com/no-etag', {
      headers: { 'if-modified-since': 'Wed, 01 Jul 2026 00:00:00 GMT' },
    })
    expect(byDate.status).toBe(304)
    expect(byDate.headers.get('content-language')).toBe('ja')
  })

  it('supports contentLanguage override and false opt-out, including on etagFrom 304', async () => {
    const a = new Hono()
    a.get('/override', (c) =>
      serveFeed(c, feedWithLang('en'), { contentLanguage: 'en-US, ja', etagFrom: () => 'rev-1' }),
    )
    a.get('/optout', (c) => serveFeed(c, feedWithLang('en'), { contentLanguage: false }))
    a.get('/etag-only', (c) => serveFeed(c, () => feedWithLang('en'), { etagFrom: () => 'rev-2' }))

    const override200 = await a.request('https://example.com/override')
    expect(override200.headers.get('content-language')).toBe('en-US, ja')

    const override304 = await a.request('https://example.com/override', {
      headers: { 'if-none-match': 'W/"rev-1"' },
    })
    expect(override304.status).toBe(304)
    expect(override304.headers.get('content-language')).toBe('en-US, ja')

    const optout = await a.request('https://example.com/optout')
    expect(optout.headers.get('content-language')).toBeNull()

    // On etagFrom 304 without an explicit contentLanguage, input isn't resolved so language isn't known.
    const etag304 = await a.request('https://example.com/etag-only', {
      headers: { 'if-none-match': 'W/"rev-2"' },
    })
    expect(etag304.status).toBe(304)
    expect(etag304.headers.get('content-language')).toBeNull()

    const etag200 = await a.request('https://example.com/etag-only')
    expect(etag200.status).toBe(200)
    expect(etag200.headers.get('content-language')).toBe('en')
  })

  it.each(['en_US', 'en\r\nSet-Cookie: a=b', 'en\n', 'en; q=0.5', 'en, ja', '日本語', '   '])(
    'serves a feed whose language is the invalid tag %j without the header',
    async (language) => {
      const a = new Hono()
      a.get('/feed', (c) => serveFeed(c, feedWithLang(language)))

      const res = await a.request('https://example.com/feed')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-language')).toBeNull()
      expect(res.headers.get('set-cookie')).toBeNull()
    },
  )

  it('throws for an invalid contentLanguage option', () => {
    const c = {
      req: { url: 'https://example.com/feed', method: 'GET', header: () => undefined },
    } as unknown as Parameters<typeof serveFeed>[0]

    for (const badOpt of ['', 'en_US', 'en\r\nX: y', '*', 'en, ', 'en bad']) {
      expect(() => extraHeaders({ contentLanguage: badOpt })).toThrow(TypeError)
      expect(() => serveFeed(c, feedWithLang('en'), { contentLanguage: badOpt })).toThrow(TypeError)
    }
  })
})
