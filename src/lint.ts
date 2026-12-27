import type { Feed } from './feed'
import { toAtom, toRSS } from './formats'
import type {
  FeedFormat,
  FeedInput,
  FeedItem,
  FeedOptions,
  FeedPodcast,
  ItemPodcast,
  RssVersion,
  XmlElementSpec,
} from './types'
import { toFeedInput } from './utils/feed-input'
import { absolutizeHtml, attributeUrls } from './utils/html'
import { isLanguageTag } from './utils/language-tag'
import { toList } from './utils/list'

/** Stable identifier of a lint rule, for `LintOptions.ignore`. */
export type LintRuleId =
  | 'feed-description'
  | 'feed-language'
  | 'language-tag'
  | 'feed-image'
  | 'atom-feed-id'
  | 'atom-feed-link'
  | 'paging-archive-current'
  | 'podcast-incomplete'
  | 'podcast-text-length'
  | 'item-id'
  | 'item-date'
  | 'item-author'
  | 'duplicate-id'
  | 'future-date'
  | 'relative-url'
  | 'enclosure'
  | 'item-body'
  | 'title'
  | 'item-count'
  | 'undeclared-prefix'

export interface LintOptions {
  /** Rules to skip, by id. */
  ignore?: LintRuleId[]
  /** The "current time" for the `future-date` rule. Defaults to `new Date()`; set it for deterministic tests. */
  now?: Date
  /** The RSS version you serve, for the `undeclared-prefix` rule: each version declares its own namespaces. Default '2.0'. */
  rssVersion?: RssVersion
}

type Report = (rule: LintRuleId, message: string) => void

// Dates a little ahead of the clock are normal (timezone rounding, clock skew); anything beyond a day is almost always a timezone mix-up.
const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000
const LONG_TITLE_LENGTH = 150
const PAGING_SUGGESTION_ITEM_COUNT = 100

// The longest text the Podcasting 2.0 tag docs ask for: [podcast field, property that holds the text, characters].
const PODCAST_TEXT_LIMITS: ReadonlyArray<
  [field: keyof FeedPodcast | keyof ItemPodcast, property: string, max: number]
> = [
  ['txt', 'value', 4000],
  ['funding', 'text', 128],
  ['person', 'name', 128],
  ['location', 'name', 128],
  ['trailer', 'title', 128],
  ['updateFrequency', 'text', 128],
  ['soundbite', 'title', 128],
  ['podcastSeason', 'name', 128],
  ['podcastEpisode', 'display', 32],
  ['alternateEnclosure', 'title', 32],
]

/**
 * Report recommended-but-missing fields — the "valid, but…" tier that `validateInput` doesn't cover. `validateInput` enforces hard spec requirements (missing → broken document); `lintInput` surfaces what feed validators warn about and directories/readers penalize.
 *
 * Returns a list of human-readable warnings (empty = clean); it never throws and `serveFeed` never calls it, so it can't slow the serve path. Meant for tests/CI — `expect(lintInput(input, 'rss')).toEqual([])` — and for tightening a feed before shipping. Pass `{ ignore: [...] }` to silence individual rules by id.
 */
export function lintInput(
  input: FeedInput | Feed,
  format: FeedFormat,
  lintOptions: LintOptions = {},
): string[] {
  const { options, items } = toFeedInput(input)
  const warnings: string[] = []
  const ignored = new Set(lintOptions.ignore)
  const report: Report = (rule, message) => {
    if (!ignored.has(rule)) warnings.push(message)
  }

  lintFeed(options, items.length, format, report)
  items.forEach((item, i) => {
    lintItem(item, i, options, format, lintOptions.now ?? new Date(), report)
  })
  lintDuplicateIds(items, report)
  if (format !== 'json') {
    lintCustomXmlPrefixes({ options, items }, format, lintOptions.rssVersion, report)
  }

  return warnings
}

function lintFeed(options: FeedOptions, itemCount: number, format: FeedFormat, warn: Report): void {
  if (!options.description) {
    warn(
      'feed-description',
      format === 'rss'
        ? 'feed: no "description" — RSS requires <description>; an empty one is emitted'
        : 'feed: no "description" — readers show it as the feed subtitle/summary',
    )
  }
  if (!options.language) {
    warn(
      'feed-language',
      'feed: no "language" — readers and directories use it for filtering and display',
    )
  }
  lintLanguageTag(options.language, 'feed', warn)
  if (!options.image && !options.favicon) {
    warn(
      'feed-image',
      'feed: no "image" or "favicon" — directories and readers display placeholder art',
    )
  }
  // Atom's <id> falls back to link, then to the request URL at serve time; the latter changes with the host, so the feed's identity isn't stable across environments.
  if (format === 'atom' && !options.id && !options.link && !options.feedUrl) {
    warn(
      'atom-feed-id',
      'feed: no "id" (or "link"/"feedUrl") — Atom id falls back to the request URL, so the feed identity is unstable across hosts',
    )
  }
  // RFC 4287 §4.1.1: an Atom feed SHOULD carry a rel="alternate" link to a human-readable page.
  if (format === 'atom' && !options.link) {
    warn(
      'atom-feed-link',
      'feed: no "link" — Atom SHOULD have a rel="alternate" link to a human-readable page (RFC 4287 §4.1.1)',
    )
  }

  // RFC 5005 §4: an archive page SHOULD carry rel="current" back to the always-up-to-date document. Only RSS/Atom emit fh:archive/rel="current" at all — JSON Feed has no mapping.
  if (format !== 'json' && options.paging?.archive && !options.paging?.current) {
    warn(
      'paging-archive-current',
      'feed.paging: "archive" is set without "current" — RFC 5005 §4 recommends pointing archive pages at the current document',
    )
  }

  // Apple Podcasts won't list a show missing these; only worth flagging once podcast is opted in.
  if (format === 'rss' && options.podcast) {
    const p = options.podcast
    const missing: string[] = []
    if (!p.image) missing.push('image')
    if (!p.category?.length) missing.push('category')
    if (p.explicit === undefined) missing.push('explicit')
    if (missing.length) {
      warn(
        'podcast-incomplete',
        `feed.podcast: no ${missing.map((f) => `"${f}"`).join('/')} — Apple Podcasts requires ${missing.join('/')} to list a show`,
      )
    }
  }
  if (format === 'rss') {
    lintPodcastTextLength(options.podcast, 'feed.podcast', warn)
    options.podcast?.liveItem?.forEach((live, j) => {
      lintPodcastTextLength(live.podcast, `feed.podcast.liveItem[${j}].podcast`, warn)
    })
  }
  if (itemCount > PAGING_SUGGESTION_ITEM_COUNT && !options.paging) {
    warn(
      'item-count',
      `feed: ${itemCount} items in one document — consider "paging" (see paginate()) so readers don't download the whole archive on every poll`,
    )
  }
}

function lintItem(
  item: FeedItem,
  i: number,
  options: FeedOptions,
  format: FeedFormat,
  now: Date,
  warn: Report,
): void {
  if (!item.id) {
    warn(
      'item-id',
      `item[${i}]: no "id" — the ${format === 'atom' ? 'atom:id' : format === 'json' ? 'json id' : 'guid'} falls back to the link, which breaks readers if the URL changes`,
    )
  }
  if (!item.published && !item.updated) {
    warn(
      'item-date',
      `item[${i}]: no "published"/"updated" date — readers sort undated items unpredictably`,
    )
  } else if (!item.published && format === 'rss') {
    // RSS only emits <pubDate> (from published), so an updated-only item has no date in the feed.
    warn(
      'item-date',
      `item[${i}]: no "published" date — RSS doesn't emit "updated", so the item has no <pubDate>`,
    )
  }
  // A name-only author still surfaces (Atom/JSON author, RSS dc:creator); a missing one doesn't. Atom and JSON Feed define the feed's author as the default for its items; RSS has no such rule.
  const inheritsAuthor = format !== 'rss' && toList(options.author).length > 0
  if (toList(item.author).length === 0 && !inheritsAuthor) {
    warn('item-author', `item[${i}]: no "author" — readers can't attribute the item`)
  }

  // RSS has no element for an item's language.
  if (format !== 'rss') lintLanguageTag(item.language, `item[${i}]`, warn)

  for (const field of ['published', 'updated'] as const) {
    const date = item[field]
    if (date instanceof Date && date.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
      warn(
        'future-date',
        `item[${i}]: "${field}" is in the future (${date.toISOString()}) — usually a timezone mix-up`,
      )
    }
  }

  for (const field of ['content', 'description'] as const) {
    const relative = relativeUrlsIn(item[field], options.absolutizeContent)
    if (relative.length) {
      warn(
        'relative-url',
        `item[${i}]: "${field}" has ${relative.length} relative URL(s), e.g. "${relative[0]}" — feed readers can't resolve them against your site; use absolute URLs`,
      )
    }
  }
  // RSS has no element for a plain-text body, so contentText is left out there.
  if (format === 'rss' && item.contentText && !item.content && !item.description) {
    warn(
      'item-body',
      `item[${i}]: "contentText" is not emitted in RSS, so the item has no body — set "content" or "description"`,
    )
  }
  if (format === 'rss') lintPodcastTextLength(item.podcast, `item[${i}].podcast`, warn)
  const enclosures = toList(item.enclosure)
  if (format === 'rss' && enclosures.length > 1) {
    warn(
      'enclosure',
      `item[${i}]: ${enclosures.length - 1} additional enclosure(s) will be dropped in RSS`,
    )
  }
  for (const enclosure of enclosures) {
    if (!enclosure.type) {
      warn('enclosure', `item[${i}]: enclosure "${enclosure.url}" has no "type" (MIME type)`)
    }
    // Only RSS requires the attribute; Atom and JSON Feed leave an unset length out.
    if (format === 'rss' && !enclosure.length) {
      warn(
        'enclosure',
        `item[${i}]: enclosure "${enclosure.url}" has no "length" — it is emitted as 0, and some podcast clients and validators reject that`,
      )
    }
  }

  if (typeof item.title === 'string') {
    if (item.title.length > LONG_TITLE_LENGTH) {
      warn(
        'title',
        `item[${i}]: "title" is ${item.title.length} characters — readers truncate long titles`,
      )
    }
    if (/<\/?[a-z][^<>]*>/i.test(item.title)) {
      warn(
        'title',
        `item[${i}]: "title" contains HTML markup — titles are plain text and the tags would be escaped`,
      )
    }
  }
}

function lintLanguageTag(language: string | undefined, owner: string, warn: Report): void {
  if (!language || isLanguageTag(language)) return
  warn(
    'language-tag',
    `${owner}: "language" is ${JSON.stringify(language)}, not a language tag such as "en" or "pt-BR" — readers ignore a value they can't parse`,
  )
}

function lintPodcastTextLength(
  podcast: FeedPodcast | ItemPodcast | undefined,
  owner: string,
  warn: Report,
): void {
  const fields = (podcast ?? {}) as Record<string, unknown>
  for (const [field, property, max] of PODCAST_TEXT_LIMITS) {
    const value = fields[field]
    toList(value as Record<string, unknown> | Record<string, unknown>[] | undefined).forEach(
      (entry, j) => {
        const text = entry?.[property]
        if (typeof text !== 'string') return
        // Code points, so that an emoji outside the BMP counts as one character.
        const { length } = Array.from(text)
        if (length <= max) return
        const path = `${owner}.${field}${Array.isArray(value) ? `[${j}]` : ''}.${property}`
        warn(
          'podcast-text-length',
          `${path} is ${length} characters — the Podcasting 2.0 docs ask for at most ${max}, and apps may truncate it`,
        )
      },
    )
  }
}

function lintDuplicateIds(items: FeedItem[], warn: Report): void {
  const seen = new Map<string, number>()
  items.forEach((item, i) => {
    const key = item.id || item.link
    if (!key) return
    const first = seen.get(key)
    if (first === undefined) seen.set(key, i)
    else
      warn(
        'duplicate-id',
        `item[${i}]: same id/link as item[${first}] ("${key}") — readers will merge or drop one of them`,
      )
  })
}

function lintCustomXmlPrefixes(
  input: FeedInput,
  format: 'rss' | 'atom',
  rssVersion: RssVersion | undefined,
  warn: Report,
): void {
  const { options, items } = input
  // RSS 0.90 leaves customXml out.
  if (format === 'rss' && rssVersion === '0.90') return
  // Only RSS 2.0 has live items.
  const liveItems =
    format === 'rss' && (rssVersion ?? '2.0') === '2.0' ? (options.podcast?.liveItem ?? []) : []
  if (!options.customXml && ![...liveItems, ...items].some((item) => item.customXml)) return
  const declared = declaredPrefixes(input, format, rssVersion)
  if (!declared) return

  const lintSpecs = (specs: XmlElementSpec[] | undefined, owner: string): void => {
    for (const prefix of new Set(specs?.flatMap((spec) => undeclaredPrefixes(spec, declared)))) {
      warn(
        'undeclared-prefix',
        `${owner}.customXml: the prefix "${prefix}" is not declared — XML parsers reject the whole feed; add "xmlns:${prefix}" to "customNamespaces"`,
      )
    }
  }
  lintSpecs(options.customXml, 'feed')
  liveItems.forEach((live, j) => {
    lintSpecs(live.customXml, `feed.podcast.liveItem[${j}]`)
  })
  items.forEach((item, i) => {
    lintSpecs(item.customXml, `item[${i}]`)
  })
}

/** The namespace prefixes usable in the whole document, or `undefined` when it can't be generated. */
function declaredPrefixes(
  input: FeedInput,
  format: 'rss' | 'atom',
  rssVersion: RssVersion | undefined,
): Set<string> | undefined {
  // Read from the generated document, because the serializers declare a namespace only when a field needs it.
  const opts = {
    rssVersion,
    baseUrl: PLACEHOLDER_BASE,
    feedUrl: PLACEHOLDER_BASE,
    suppressDeprecationWarnings: true,
  }
  let xml: string
  try {
    xml = format === 'rss' ? toRSS(input, opts) : toAtom(input, opts)
  } catch {
    return undefined
  }
  // ">" is escaped in attribute values, so the first one after the name closes the root tag.
  const rootStart = xml.search(/<[a-z]/i)
  const rootTag = xml.slice(rootStart, xml.indexOf('>', rootStart))
  const prefixes = Array.from(rootTag.matchAll(/ xmlns:([^\s=]+)="[^"]*"/g), ([, prefix]) => prefix)
  return new Set(['xml', ...prefixes])
}

function undeclaredPrefixes(spec: XmlElementSpec, inherited: ReadonlySet<string>): string[] {
  const names = Object.entries(spec.attrs ?? {})
    .filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([name]) => name)
  const declaredHere = names
    .filter((name) => name.startsWith('xmlns:'))
    .map((name) => name.slice(6))
  const declared = new Set([...inherited, ...declaredHere])

  const undeclared = [spec.name, ...names]
    .filter((name) => name.includes(':') && !name.startsWith('xmlns:'))
    .map((name) => name.slice(0, name.indexOf(':')))
    .filter((prefix) => !declared.has(prefix))
  return [
    ...undeclared,
    ...(spec.children ?? []).flatMap((child) => undeclaredPrefixes(child, declared)),
  ]
}

// Neither absolute (`scheme:`), protocol-relative, nor a fragment.
const NOT_RELATIVE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i

// The real base URL is only known when serializing. Any base shows which URLs absolutizeContent rewrites and which it leaves relative.
const PLACEHOLDER_BASE = 'https://base.invalid/'

function relativeUrlsIn(html: string | undefined, absolutizeContent = false): string[] {
  if (!html) return []
  return attributeUrls(absolutizeContent ? absolutizeHtml(html, PLACEHOLDER_BASE) : html).filter(
    (url) => url && !NOT_RELATIVE.test(url),
  )
}
