import type { MiddlewareHandler } from 'hono'
import { FEED_FORMATS, type FeedFormat } from '../types'
import { isLanguageTag } from '../utils/language-tag'
import { FEED_MIME_TYPES } from '../utils/mime'
import { extValue } from '../utils/rfc8187'
import { absolutize, assertBaseUrl } from '../utils/url'
import { escapeAttr } from '../utils/xml'

/** One feed to advertise, for `FeedLinksOptions.links`. */
export interface FeedLinkEntry {
  format: FeedFormat
  /** Feed URL. */
  href: string
  /** Overrides the shared `title` for this link. */
  title?: string
  /** Language of the feed as a BCP 47 tag, e.g. `'ja'` or `'pt-BR'`. */
  hreflang?: string
}

export interface FeedLinksOptions {
  /** Shown to the reader in its "subscribe" UI, applied to every link without a title of its own. Omit to leave untitled. */
  title?: string
  /** RSS feed URL. */
  rss?: string
  /** Atom feed URL. */
  atom?: string
  /** JSON Feed URL. */
  json?: string
  /** More feeds, listed after the ones above: several in one format, or feeds with their own title or language. */
  links?: FeedLinkEntry[]
  /** Absolutizes each URL against this. Left relative (as given) when unset. */
  baseUrl?: string
}

export interface FeedLink {
  rel: 'alternate'
  /** MIME type, from the same table `serveFeed` uses for `Content-Type` — never drifts. */
  type: string
  href: string
  title?: string
  hreflang?: string
}

/**
 * Build `<link rel="alternate">` descriptors for whichever feed URLs are set: `rss`, `atom` and `json` first, then `links` in the order given.
 *
 * Throws `TypeError` when an `hreflang` is not a language tag.
 *
 * @example
 * ```ts
 * feedLinks({
 *   links: [
 *     { format: 'rss', href: '/en/feed.rss', title: 'Blog', hreflang: 'en' },
 *     { format: 'rss', href: '/ja/feed.rss', title: 'ブログ', hreflang: 'ja' },
 *   ],
 * })
 * ```
 */
export function feedLinks(options: FeedLinksOptions): FeedLink[] {
  const { baseUrl } = options
  assertBaseUrl(baseUrl)
  const entries: FeedLinkEntry[] = []
  for (const format of FEED_FORMATS) {
    const href = options[format]
    if (href) entries.push({ format, href })
  }
  entries.push(...(options.links ?? []))

  return entries.map(({ format, href, title = options.title, hreflang }) => {
    if (hreflang !== undefined && !isLanguageTag(hreflang)) {
      throw new TypeError(
        `hono-feed: hreflang ${JSON.stringify(hreflang)} must be a language tag, such as "en-US"`,
      )
    }
    return {
      rel: 'alternate',
      type: FEED_MIME_TYPES[format],
      href: absolutize(href, baseUrl) as string,
      title,
      hreflang,
    }
  })
}

/** Render `feedLinks(options)` as `<link>` tags, for splicing into an HTML `<head>`. */
export function feedLinksHtml(options: FeedLinksOptions): string {
  return feedLinks(options)
    .map((link) => {
      const attrs = [`rel="${link.rel}"`, `type="${escapeAttr(link.type)}"`]
      if (link.hreflang) attrs.push(`hreflang="${link.hreflang}"`)
      if (link.title) attrs.push(`title="${escapeAttr(link.title)}"`)
      attrs.push(`href="${escapeAttr(link.href)}"`)
      return `<link ${attrs.join(' ')}>`
    })
    .join('')
}

const HEADER_ENCODER = new TextEncoder()

// RFC 3986 unreserved + reserved characters stay raw, plus `%` so already-encoded hrefs pass through (`encodeURI` would double-encode them). Everything else is UTF-8 percent-encoded: a raw non-ASCII character in a header value makes `Headers.append` throw.
const HREF_UNSAFE = /[^A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]/gu

function encodeHref(href: string): string {
  return href.replace(HREF_UNSAFE, (ch) =>
    [...HEADER_ENCODER.encode(ch)]
      .map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`)
      .join(''),
  )
}

// Printable ASCII without `"` or `\`, so it fits an RFC 8288 quoted-string unescaped (receivers' quoted-pair support is spotty, so those two fall through to `title*`).
const PLAIN_TITLE = /^[ !#-[\]-~]*$/

/**
 * Serialize the title as a plain `title="…"` when simple ASCII, otherwise as RFC 8187 `title*=UTF-8''…`. Only one form is sent: receivers prefer `title*` when both are present, so pairing them would add bytes without changing behavior.
 */
function titleParam(title: string): string {
  return PLAIN_TITLE.test(title) ? `title="${title}"` : `title*=${extValue(title)}`
}

function linkHeaderValue(link: FeedLink): string {
  const parts = [`<${encodeHref(link.href)}>`, `rel="${link.rel}"`, `type="${link.type}"`]
  if (link.hreflang) parts.push(`hreflang="${link.hreflang}"`)
  if (link.title) parts.push(titleParam(link.title))
  return parts.join('; ')
}

function isHtmlResponse(contentType: string | undefined): boolean {
  if (!contentType) return false
  const ct = contentType.toLowerCase()
  return ct.includes('text/html') || ct.includes('application/xhtml+xml')
}

/**
 * Middleware that appends one `Link: <…>; rel="alternate"; type="…"` header (RFC 8288) per configured feed, but only to responses whose `Content-Type` is HTML (or XHTML) — a feed response itself has no use for advertising its own alternates. A link the response already carries is not repeated, so mounting the middleware twice is harmless.
 */
export function feedLinkHeader(options: FeedLinksOptions): MiddlewareHandler {
  const links = feedLinks(options).map(linkHeaderValue)
  return async (c, next) => {
    await next()
    if (!links.length) return
    if (!isHtmlResponse(c.res.headers.get('content-type') ?? undefined)) return
    // A response that came from `fetch` has immutable headers, so the links go on a copy.
    const res = new Response(c.res.body, c.res)
    for (const link of links) {
      // The commas on both ends make this match whole links only, not the start of a longer one.
      const present = `, ${res.headers.get('Link') ?? ''}, `.includes(`, ${link}, `)
      if (!present) res.headers.append('Link', link)
    }
    // Cleared first because Hono's setter merges the old headers into the new response, and in v4.0 that also writes to the old, immutable ones.
    c.res = undefined
    c.res = res
  }
}
