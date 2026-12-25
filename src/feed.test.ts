import { describe, expect, it } from 'vitest'
import { Feed } from './feed'
import { toAtom, toJSONFeed, toRSS } from './formats'
import { lintInput } from './lint'
import type { FeedFormat } from './types'
import { validateInput } from './validate'

describe('Feed', () => {
  it('is chainable and collects items in order', () => {
    const input = new Feed({ title: 't' })
      .addItem({ title: 'a' })
      .addItems([{ title: 'b' }, { title: 'c' }])
      .toInput()
    expect(input.options.title).toBe('t')
    expect(input.items.map((i) => i.title)).toEqual(['a', 'b', 'c'])
  })

  it('adds more items at once than a call can take as arguments', () => {
    const items = Array.from({ length: 200_000 }, () => ({ title: 'x' }))
    expect(new Feed({ title: 't' }).addItems(items).toInput().items).toHaveLength(200_000)
  })

  it('returns a fresh items array from toInput', () => {
    const f = new Feed({ title: 't' }).addItem({ title: 'a' })
    f.toInput().items.push({ title: 'mutated' })
    expect(f.toInput().items).toHaveLength(1)
  })

  describe('passed without toInput()', () => {
    const feed = new Feed({
      title: 't',
      link: 'https://example.com/',
      author: { name: 'Ann' },
      absolutizeContent: true,
    }).addItem({
      title: 'a',
      link: 'https://example.com/1',
      content: '<a href="/2">2</a>',
      published: new Date('2026-06-29T00:00:00Z'),
    })
    const opts = { baseUrl: 'https://example.com' }

    it.each([
      ['toRSS', toRSS],
      ['toAtom', toAtom],
      ['toJSONFeed', toJSONFeed],
    ])('%s returns the same document', (_, serialize) => {
      const out = serialize(feed, opts)
      expect(out).toContain('https://example.com/2')
      expect(out).toBe(serialize(feed.toInput(), opts))
    })

    it.each<FeedFormat>(['rss', 'atom', 'json'])(
      'lintInput gives the same warnings for %s',
      (format) => {
        const warnings = lintInput(feed, format)
        expect(warnings).not.toEqual([])
        expect(warnings).toEqual(lintInput(feed.toInput(), format))
      },
    )

    it('validateInput accepts and rejects the same data', () => {
      expect(() => validateInput(feed, 'atom')).not.toThrow()
      expect(() => validateInput(new Feed({ title: 't', link: '/' }), 'atom')).toThrow(
        'hono-feed: Atom feed requires "updated" when it has no items',
      )
    })
  })
})
