import { describe, expect, it } from 'vitest'
import type { FeedInput } from '../types'
import { validateInput } from '../validate'
import { toAtom } from './atom'
import { toJSONFeed } from './json'
import { toRSS } from './rss'

const withCount = (...counts: Array<number | undefined>): FeedInput => ({
  options: { title: 't', link: 'https://example.com/', author: { name: 'Ann' } },
  items: counts.map((commentCount, i) => ({
    title: `${i}`,
    link: `https://example.com/${i}`,
    published: new Date('2026-01-01T00:00:00Z'),
    description: 'd',
    commentCount,
  })),
})
const SLASH_NS = 'xmlns:slash="http://purl.org/rss/1.0/modules/slash/"'
const THR_NS = 'xmlns:thr="http://purl.org/syndication/thread/1.0"'

describe('commentCount', () => {
  it('emits slash:comments in RSS 2.0, including 0, declaring xmlns:slash', () => {
    const out = toRSS(withCount(undefined, 0, 12))
    expect(out).toContain(SLASH_NS)
    expect(out.match(/<slash:comments>[^<]*<\/slash:comments>/g)).toEqual([
      '<slash:comments>0</slash:comments>',
      '<slash:comments>12</slash:comments>',
    ])
  })

  it('emits thr:total in Atom 1.0, including 0, declaring xmlns:thr (RFC 4685 §5)', () => {
    const out = toAtom(withCount(undefined, 0, 12))
    expect(out).toContain(THR_NS)
    expect(out.match(/<thr:total>[^<]*<\/thr:total>/g)).toEqual([
      '<thr:total>0</thr:total>',
      '<thr:total>12</thr:total>',
    ])
  })

  it('declares neither namespace when no item sets it', () => {
    expect(toRSS(withCount(undefined))).not.toContain('slash')
    expect(toAtom(withCount(undefined))).not.toContain('thr')
  })

  it('is RSS 2.0 / Atom 1.0 only', () => {
    const input = withCount(12)
    for (const rssVersion of ['0.92', '1.0', '1.1'] as const) {
      expect(toRSS(input, { rssVersion })).not.toContain('slash')
    }
    expect(toAtom(input, { atomVersion: '0.3' })).not.toContain('thr')
    expect(toJSONFeed(input)).toBe(toJSONFeed(withCount(undefined)))
  })

  it('is rejected by validateInput unless it is a non-negative integer', () => {
    for (const count of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '3' as unknown as number]) {
      expect(() => validateInput(withCount(0, count), 'rss')).toThrow(
        new TypeError('hono-feed: item[1].commentCount must be a non-negative integer'),
      )
    }
    expect(() => validateInput(withCount(0, 12), 'atom')).not.toThrow()
  })
})
