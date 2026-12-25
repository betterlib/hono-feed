import { type Context, Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { feedLinks } from './discovery'
import { toAtom, toJSONFeed, toRSS } from './formats'
import { serveOpml, toOPML } from './opml'
import { serveFeed } from './serve'
import type { FeedInput } from './types'

const input: FeedInput = {
  options: {
    title: 'T',
    link: '/',
    updated: new Date('2026-06-29T00:00:00Z'),
    author: { name: 'A' },
  },
  items: [],
}
const outlines = { outlines: [{ text: 'A', xmlUrl: '/feed' }] }

// Every entry point that takes a `baseUrl`, called with the given one.
const calls: Record<string, (c: Context, baseUrl: string | undefined) => unknown> = {
  toRSS: (_, baseUrl) => toRSS(input, { baseUrl }),
  toAtom: (_, baseUrl) =>
    toAtom({ ...input, options: { ...input.options, id: 'urn:x:1' } }, { baseUrl }),
  toJSONFeed: (_, baseUrl) => toJSONFeed(input, { baseUrl }),
  toOPML: (_, baseUrl) => toOPML(outlines, { baseUrl }),
  feedLinks: (_, baseUrl) => feedLinks({ rss: '/feed.rss', baseUrl }),
  serveOpml: (c, baseUrl) => serveOpml(c, outlines, { baseUrl }),
  serveFeed: (c, baseUrl) => serveFeed(c, input, { baseUrl }),
  'serveFeed with an absolute feedUrl': (c, baseUrl) =>
    serveFeed(
      c,
      { ...input, options: { ...input.options, feedUrl: 'https://example.com/feed' } },
      { baseUrl },
    ),
  // Not a 422: a bad `baseUrl` is a mistake in the route, not in the query.
  'serveFeed with a format from the query': (c, baseUrl) =>
    serveFeed(c, input, { baseUrl, detectFromQuery: true }),
}

function run(call: (c: Context) => unknown): Promise<Error | undefined> {
  return new Promise((resolve) => {
    const app = new Hono()
    app.get('/feed', async (c) => {
      try {
        await call(c)
        resolve(undefined)
      } catch (err) {
        resolve(err as Error)
      }
      return c.body(null)
    })
    app.request('/feed?format=rss')
  })
}

describe('an invalid baseUrl', () => {
  it.each(Object.entries(calls))('%s names it in the error', async (_, call) => {
    for (const baseUrl of ['example.com', 'localhost:3000']) {
      const err = await run((c) => call(c, baseUrl))
      expect(err).toBeInstanceOf(TypeError)
      expect(err?.message).toMatch(/"baseUrl" must be an absolute URL/)
    }
    expect(await run((c) => call(c, 'https://example.com'))).toBeUndefined()
    expect(await run((c) => call(c, undefined))).toBeUndefined()
  })
})
