import type { Feed } from '../../feed'
import type { FeedInput, SerializeOptions } from '../../types'
import { warnDeprecated } from '../../utils/deprecation'
import { toFeedInput } from '../../utils/feed-input'
import { assertBaseUrl } from '../../utils/url'
import { withAbsoluteContent } from '../content'
import { usesPodcastImages } from './podcast'
import { toRSS2 } from './rss2'
import { toRSS10 } from './rss10'
import { toRSS11 } from './rss11'
import { toRSS090 } from './rss090'

export type { RssVersion } from '../../types'
export { RSS_VERSIONS } from '../../types'
export { validateInput } from '../../validate'

// RSS versions superseded by RSS 2.0; selecting one logs a deprecation warning.
const OBSOLETE_RSS = new Set(['0.90', '0.91', '0.92', '0.93', '0.94'])

// These specs make the <title> of an item mandatory. The others accept a <description> instead.
const ITEM_TITLE_REQUIRED: ReadonlySet<string> = new Set(['0.90', '0.91', '1.0', '1.1'])

/**
 * Serialize the neutral model to RSS. `rssVersion` '0.90' / '1.0' / '1.1' emit RDF; '2.0' / '0.94' / '0.93' / '0.92' / '0.91' emit the `<rss version="…">` structure.
 */
export function toRSS(rawInput: FeedInput | Feed, opts: SerializeOptions = {}): string {
  assertBaseUrl(opts.baseUrl)
  const input = withAbsoluteContent(toFeedInput(rawInput), opts.baseUrl)
  const version = opts.rssVersion
  // The 0.90 spec requires the exact <?xml version="1.0"?> declaration.
  if (version === '0.90' && opts.xmlVersion === '1.1') {
    throw new TypeError('hono-feed: RSS 0.90 requires an XML 1.0 declaration')
  }
  if (version && OBSOLETE_RSS.has(version) && !opts.suppressDeprecationWarnings) {
    warnDeprecated(
      `rss:${version}`,
      `RSS ${version} is an obsolete format; prefer RSS 2.0 (rssVersion: '2.0').`,
      'HONOFEED_DEP0001',
    )
  }
  if (version && ITEM_TITLE_REQUIRED.has(version)) {
    const untitled = input.items.findIndex((item) => !item.title)
    if (untitled !== -1) {
      throw new TypeError(`hono-feed: RSS ${version} item[${untitled}] requires "title"`)
    }
  }
  switch (version) {
    case '0.90':
      return toRSS090(input, opts)
    case '1.0':
      return toRSS10(input, opts)
    case '1.1':
      return toRSS11(input, opts)
    default:
      // The other versions routed here ignore `podcast`, so they never emit <podcast:images>.
      if (
        (version === undefined || version === '2.0') &&
        !opts.suppressDeprecationWarnings &&
        usesPodcastImages(input)
      ) {
        warnDeprecated(
          'podcast:images',
          'podcast.images (<podcast:images>) is deprecated by the Podcasting 2.0 namespace; prefer podcast.podcastImage (<podcast:image>).',
          'HONOFEED_DEP0004',
        )
      }
      return toRSS2(input, opts)
  }
}
