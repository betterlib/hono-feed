import { describe, expect, it } from 'vitest'
import * as atomSubpath from './formats/atom'
import * as jsonSubpath from './formats/json'
import * as rssSubpath from './formats/rss'
import type { AtomVersion, FeedFormat, JsonFeedVersion, RssVersion } from './index'
import * as honoFeed from './index'

describe('package root', () => {
  it('exports the documented runtime API', () => {
    expect(Object.keys(honoFeed).sort()).toEqual([
      'ATOM_VERSIONS',
      'FEED_FORMATS',
      'Feed',
      'JSON_FEED_VERSIONS',
      'RSS_VERSIONS',
      'feedExtensionMap',
      'feedMiddleware',
      'lintInput',
      'notifyHub',
      'paginate',
      'paginateTotal',
      'serveFeed',
      'serveOpml',
      'toAtom',
      'toJSONFeed',
      'toOPML',
      'toRSS',
      'validateInput',
    ])
  })

  it('exports readonly format and version constants from root and format subpaths', () => {
    const formats: readonly FeedFormat[] = honoFeed.FEED_FORMATS
    const rssVersions: readonly RssVersion[] = honoFeed.RSS_VERSIONS
    const atomVersions: readonly AtomVersion[] = honoFeed.ATOM_VERSIONS
    const jsonVersions: readonly JsonFeedVersion[] = honoFeed.JSON_FEED_VERSIONS

    expect(formats).toEqual(['rss', 'atom', 'json'])
    expect(rssVersions).toEqual(['2.0', '0.94', '0.93', '0.92', '0.91', '1.1', '1.0', '0.90'])
    expect(atomVersions).toEqual(['1.0', '0.3'])
    expect(jsonVersions).toEqual(['1', '1.1'])

    expect(Object.isFrozen(honoFeed.FEED_FORMATS)).toBe(true)
    expect(Object.isFrozen(honoFeed.RSS_VERSIONS)).toBe(true)
    expect(Object.isFrozen(honoFeed.ATOM_VERSIONS)).toBe(true)
    expect(Object.isFrozen(honoFeed.JSON_FEED_VERSIONS)).toBe(true)

    expect(rssSubpath.RSS_VERSIONS).toBe(honoFeed.RSS_VERSIONS)
    expect(atomSubpath.ATOM_VERSIONS).toBe(honoFeed.ATOM_VERSIONS)
    expect(jsonSubpath.JSON_FEED_VERSIONS).toBe(honoFeed.JSON_FEED_VERSIONS)
  })

  it('serializes with the exported functions', () => {
    const input = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [{ title: 'post', link: 'https://example.com/1', content: '<p>body</p>' }],
    }
    expect(honoFeed.toRSS(input)).toContain('<rss version="2.0"')
    expect(honoFeed.toAtom(input)).toContain('xmlns="http://www.w3.org/2005/Atom"')
    expect(JSON.parse(honoFeed.toJSONFeed(input)).version).toBe('https://jsonfeed.org/version/1.1')
  })
})
