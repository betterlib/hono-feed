import { describe, expect, it } from 'vitest'
import { absolutize, assertBaseUrl, hasIriScheme, isUrl, selfUrl } from './url'

describe('url utils', () => {
  it('absolutizes relative URLs and leaves absolute/undefined ones alone', () => {
    expect(absolutize('/a', 'https://example.com')).toBe('https://example.com/a')
    expect(absolutize('https://other.com/x', 'https://example.com')).toBe('https://other.com/x')
    expect(absolutize(undefined, 'https://example.com')).toBeUndefined()
    expect(absolutize('/a')).toBe('/a')
    expect(absolutize('https://example.com')).toBe('https://example.com')
  })

  it('returns the original string when the base is not a valid URL', () => {
    expect(absolutize('/a', 'not a valid base')).toBe('/a')
  })

  it.each(['https://example.com', 'https://example.com/blog/', 'http://localhost:3000'])(
    'accepts %s as a base',
    (baseUrl) => {
      expect(() => assertBaseUrl(baseUrl)).not.toThrow()
    },
  )

  it.each([undefined, ''])('accepts %j as an unset base', (baseUrl) => {
    expect(() => assertBaseUrl(baseUrl)).not.toThrow()
  })

  // "localhost:3000" parses as a URL with the scheme "localhost:", but nothing resolves against it.
  it.each(['example.com', 'localhost:3000', '/blog', '//example.com', 'mailto:a@example.com'])(
    'rejects %j as a base',
    (baseUrl) => {
      expect(() => assertBaseUrl(baseUrl)).toThrow(
        new TypeError(
          `hono-feed: "baseUrl" must be an absolute URL, such as "https://example.com" (got ${JSON.stringify(baseUrl)})`,
        ),
      )
    },
  )

  it('selfUrl: a serialize-time feedUrl wins over the option', () => {
    expect(
      selfUrl(
        { feedUrl: 'https://example.com/from-request' },
        { feedUrl: 'https://example.com/from-option' },
      ),
    ).toBe('https://example.com/from-request')
    expect(selfUrl({}, { feedUrl: '/feed' })).toBe('/feed')
    expect(selfUrl({ baseUrl: 'https://example.com' }, { feedUrl: '/feed' })).toBe(
      'https://example.com/feed',
    )
    expect(selfUrl({}, {})).toBeUndefined()
  })

  it('detects absolute http(s) URLs', () => {
    expect(isUrl('https://example.com')).toBe(true)
    expect(isUrl('http://example.com')).toBe(true)
    expect(isUrl('/relative')).toBe(false)
    expect(isUrl('mailto:a@example.com')).toBe(false)
  })

  it('ignores the case of the scheme, but wants it at the very start', () => {
    expect(isUrl('HTTPS://example.com')).toBe(true)
    expect(isUrl('javascript:x//https://example.com')).toBe(false)
    expect(isUrl(' https://example.com')).toBe(false)
  })

  it('sees an IRI scheme only at the start of the string', () => {
    expect(hasIriScheme('urn:uuid:1')).toBe(true)
    expect(hasIriScheme('tag:example.com,2026:1')).toBe(true)
    expect(hasIriScheme('/posts?next=https://example.com')).toBe(false)
    expect(hasIriScheme('1:2')).toBe(false)
    expect(hasIriScheme('')).toBe(false)
  })
})
