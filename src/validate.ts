import type { Feed } from './feed'
import type {
  FeedFormat,
  FeedInput,
  FeedItem,
  FeedLink,
  ItemMedia,
  MediaContent,
  MediaMetadata,
  PodcastAlternateEnclosure,
  PodcastChat,
  PodcastImage,
  PodcastLicense,
  PodcastLiveItem,
  PodcastLocation,
  PodcastPerson,
  PodcastSocialInteract,
  PodcastTxt,
  PodcastValue,
  PodcastValueRecipient,
} from './types'
import { assertValidDate } from './utils/date'
import { toFeedInput } from './utils/feed-input'
import { RESERVED_LINK_RELS } from './utils/links'
import { toList } from './utils/list'
import { assertNonNegativeFinite, assertNonNegativeInteger } from './utils/number'
import { hasIriScheme } from './utils/url'

const LIVE_STATUSES: ReadonlySet<string> = new Set<PodcastLiveItem['status']>([
  'pending',
  'live',
  'ended',
])

/**
 * Minimal validation after the format is decided. Invalid input throws `TypeError`.
 *
 * `serveFeed` calls this with a request-derived `options.feedUrl` fallback already folded in (the RSS channel `<link>` and Atom feed `id` rules accept it in place of `link`/`id`). Callers validating input for the low-level serializers directly must set `options.feedUrl` themselves first if they're relying on that fallback — same as they already must for serialization.
 */
export function validateInput(rawInput: FeedInput | Feed, format: FeedFormat): void {
  const input = toFeedInput(rawInput)
  assertValidFeedData(input)
  assertFormatRequirements(input, format)
}

/** The checks of `validateInput` that apply to every format and version, such as the title and valid dates. */
export function assertValidFeedData(input: FeedInput): void {
  const { options, items } = input

  if (!options || typeof options.title !== 'string' || options.title.length === 0) {
    throw new TypeError('hono-feed: feed "title" is required')
  }
  assertValidDate(options.updated, 'feed.updated')
  assertValidDate(options.published, 'feed.published')

  options.podcast?.trailer?.forEach((trailer, i) => {
    assertValidDate(trailer.pubDate, `feed.podcast.trailer[${i}].pubDate`)
  })
  assertValidDate(options.podcast?.updateFrequency?.dtstart, 'feed.podcast.updateFrequency.dtstart')

  // RFC 5005 defines <fh:complete/> (§2, "this is the whole feed") and <fh:archive/> (§4, "this page never changes") for different document types — a page can't be both at once.
  if (options.paging?.complete && options.paging?.archive) {
    throw new TypeError(
      'hono-feed: paging "complete" and "archive" are mutually exclusive (RFC 5005 §2/§4)',
    )
  }

  assertValidLinks(options.links, 'feed.links')

  // RSS <skipHours> holds GMT hours (0–23).
  if (options.skipHours?.some((hour) => !Number.isInteger(hour) || hour < 0 || hour > 23)) {
    throw new TypeError('hono-feed: "skipHours" values must be integers between 0 and 23')
  }

  // RSS <ttl> is a number of minutes; negative or fractional values are meaningless.
  assertNonNegativeInteger(options.ttl, '"ttl"')

  if (options.podcast) {
    options.podcast.funding?.forEach((funding, j) => {
      assertRequiredFields(funding, ['url'], `feed.podcast.funding[${j}]`)
    })
    options.podcast.podcastBlock?.forEach((block, j) => {
      // Any other value would be emitted as "yes" or "no" by truthiness, and could publish a feed meant to be blocked.
      if (typeof block.blocked !== 'boolean') {
        throw new TypeError(`hono-feed: feed.podcast.podcastBlock[${j}].blocked must be a boolean`)
      }
    })
    options.podcast.trailer?.forEach((trailer, j) => {
      assertRequiredFields(trailer, ['title', 'url', 'pubDate'], `feed.podcast.trailer[${j}]`)
      assertNonNegativeInteger(trailer.length, `feed.podcast.trailer[${j}].length`)
      assertNonNegativeInteger(trailer.season, `feed.podcast.trailer[${j}].season`)
    })
    assertValidSocialInteract(options.podcast.socialInteract, 'feed.podcast.socialInteract')
    assertValidPodcastImages(options.podcast.podcastImage, 'feed.podcast.podcastImage')
    for (const field of ['remoteItem', 'podroll', 'publisher'] as const) {
      toList(options.podcast[field]).forEach((item, j) => {
        if (!item.feedGuid) {
          throw new TypeError(
            `hono-feed: feed.podcast.${field}${field === 'publisher' ? '' : `[${j}]`}.feedGuid is required`,
          )
        }
      })
    }
    if (options.podcast.updateFrequency) {
      assertRequiredFields(
        options.podcast.updateFrequency,
        ['text'],
        'feed.podcast.updateFrequency',
      )
    }
    if (options.podcast.owner) {
      assertRequiredFields(options.podcast.owner, ['name', 'email'], 'feed.podcast.owner')
    }
    options.podcast.category?.forEach((category, j) => {
      if (typeof category === 'string') return
      assertRequiredFields(category, ['text'], `feed.podcast.category[${j}]`)
    })
    assertRequiredSharedFields(options.podcast, 'feed.podcast')
  }

  options.podcast?.liveItem?.forEach((live, j) => {
    assertValidLiveItem(live, `feed.podcast.liveItem[${j}]`)
  })
  items.forEach((item, i) => {
    assertValidItem(item, `item[${i}]`)
  })
}

function assertValidLiveItem(live: PodcastLiveItem, label: string): void {
  if (!LIVE_STATUSES.has(live.status)) {
    throw new TypeError(`hono-feed: ${label}.status must be "pending", "live" or "ended"`)
  }
  if (!live.start) throw new TypeError(`hono-feed: ${label}.start is required`)
  assertValidDate(live.start, `${label}.start`)
  assertValidDate(live.end, `${label}.end`)
  if (!live.podcast?.contentLink?.length) {
    throw new TypeError(`hono-feed: ${label}.podcast.contentLink requires at least one entry`)
  }
  assertValidItem(live, label)
}

function assertValidItem(item: FeedItem, label: string): void {
  if (item.title !== undefined && typeof item.title !== 'string') {
    throw new TypeError(`hono-feed: ${label} "title" must be a string`)
  }
  if (item.media) assertValidMedia(item.media, label)
  toList(item.enclosure).forEach((enclosure, j) => {
    if (!enclosure.url) {
      throw new TypeError(`hono-feed: ${label} "enclosure" requires a "url" on every entry`)
    }
    assertNonNegativeInteger(enclosure.length, `${label}.enclosure[${j}].length`)
    // JSON Feed duration_in_seconds and itunes:duration fallback allow fractional seconds.
    assertNonNegativeFinite(enclosure.duration, `${label}.enclosure[${j}].duration`)
  })
  if (item.podcast) {
    // itunes:duration allows fractional seconds.
    assertNonNegativeFinite(item.podcast.duration, `${label}.podcast.duration`)
    assertNonNegativeInteger(item.podcast.episode, `${label}.podcast.episode`)
    assertNonNegativeInteger(item.podcast.season, `${label}.podcast.season`)
    for (const field of ['podcastSeason', 'podcastEpisode'] as const) {
      const tag = item.podcast[field]
      if (tag && tag.number === undefined) {
        throw new TypeError(`hono-feed: ${label}.podcast.${field}.number is required`)
      }
    }
    assertNonNegativeInteger(
      item.podcast.podcastSeason?.number,
      `${label}.podcast.podcastSeason.number`,
    )
    // Podcasting 2.0 allows fractional episode numbers (e.g. 12.5).
    assertNonNegativeFinite(
      item.podcast.podcastEpisode?.number,
      `${label}.podcast.podcastEpisode.number`,
    )
    item.podcast.soundbite?.forEach((soundbite, j) => {
      for (const field of ['startTime', 'duration'] as const) {
        const where = `${label}.podcast.soundbite[${j}].${field}`
        if (soundbite[field] === undefined) {
          throw new TypeError(`hono-feed: ${where} is required`)
        }
        assertNonNegativeFinite(soundbite[field], where)
      }
    })
    assertValidSocialInteract(item.podcast.socialInteract, `${label}.podcast.socialInteract`)
    assertValidPodcastImages(item.podcast.podcastImage, `${label}.podcast.podcastImage`)
    assertValidAlternateEnclosures(
      item.podcast.alternateEnclosure,
      `${label}.podcast.alternateEnclosure`,
    )
    item.podcast.contentLink?.forEach((link, j) => {
      assertRequiredFields(link, ['href', 'text'], `${label}.podcast.contentLink[${j}]`)
    })
    if (item.podcast.chapters) {
      assertRequiredFields(item.podcast.chapters, ['url'], `${label}.podcast.chapters`)
    }
    assertRequiredSharedFields(item.podcast, `${label}.podcast`)
    item.podcast.transcript?.forEach((transcript, j) => {
      assertRequiredFields(transcript, ['url', 'type'], `${label}.podcast.transcript[${j}]`)
    })
  }
  if (item.source && (!item.source.title || !item.source.url)) {
    throw new TypeError(`hono-feed: ${label} "source" requires both "title" and "url"`)
  }
  assertNonNegativeInteger(item.commentCount, `${label}.commentCount`)
  assertValidLinks(item.links, `${label}.links`)
  assertValidDate(item.published, `${label}.published`)
  assertValidDate(item.updated, `${label}.updated`)
}

/** The checks of `validateInput` that depend on the format, such as the Atom author. Expects data that passed `assertValidFeedData`. */
export function assertFormatRequirements(input: FeedInput, format: FeedFormat): void {
  const { options, items } = input

  if (format === 'atom') {
    if (!options.id && !options.link && !options.feedUrl) {
      throw new TypeError('hono-feed: Atom feed requires "id" (or "link" / "feedUrl")')
    }
    // RFC 4287 §4.2.6: an atom:id is an absolute IRI; relative references are excluded.
    if (options.id && !hasIriScheme(options.id)) {
      throw new TypeError('hono-feed: Atom feed "id" must be an absolute IRI (RFC 4287 §4.2.6)')
    }
    // Without any date the serializer would fall back to "now", changing the mandatory
    // <updated> (and the ETag) on every render.
    if (!options.updated && items.length === 0) {
      throw new TypeError('hono-feed: Atom feed requires "updated" when it has no items')
    }
    // RFC 4287 §4.1.1: the feed needs an author unless every entry carries one.
    if (toList(options.author).length === 0) {
      const missing = items.findIndex((item) => toList(item.author).length === 0)
      if (missing !== -1) {
        throw new TypeError(
          `hono-feed: Atom requires an "author" on the feed or on every item (item[${missing}] has none)`,
        )
      }
    }
    assertDistinctAlternates(options.links, 'feed.links', Boolean(options.link))
  }

  // Channel <link> is mandatory in every RSS version (the serializers fall back to feedUrl).
  if (format === 'rss' && !options.link && !options.feedUrl) {
    throw new TypeError('hono-feed: RSS feed requires "link" (or "feedUrl")')
  }

  if (format === 'rss') {
    options.podcast?.liveItem?.forEach((live, j) => {
      assertTitleOrDescription(live, `feed.podcast.liveItem[${j}]`)
    })
  }
  items.forEach((item, i) => {
    if (format === 'rss') assertTitleOrDescription(item, `item[${i}]`)
    if (format === 'atom') {
      if (!item.id && !item.link) {
        throw new TypeError(`hono-feed: Atom item[${i}] requires "id" (or "link")`)
      }
      if (item.id && !hasIriScheme(item.id)) {
        throw new TypeError(
          `hono-feed: Atom item[${i}] "id" must be an absolute IRI (RFC 4287 §4.2.6)`,
        )
      }
      if (!item.updated && !item.published) {
        throw new TypeError(`hono-feed: Atom item[${i}] requires "updated" (or "published")`)
      }
      if (item.source?.id && !hasIriScheme(item.source.id)) {
        throw new TypeError(
          `hono-feed: Atom item[${i}] "source.id" must be an absolute IRI (RFC 4287 §4.2.6)`,
        )
      }
      assertValidDate(item.source?.updated, `item[${i}].source.updated`)
      // RFC 4287 §4.1.2: an entry without atom:content must carry a rel="alternate" link.
      if (!item.link && !item.content && !item.contentText) {
        throw new TypeError(
          `hono-feed: Atom item[${i}] requires "link" (or "content" or "contentText")`,
        )
      }
      assertDistinctAlternates(item.links, `item[${i}].links`, Boolean(item.link))
    }

    if (format === 'json') {
      // Readers must discard items without an id.
      if (!item.id && !item.link) {
        throw new TypeError(`hono-feed: JSON Feed item[${i}] requires "id" (or "link")`)
      }
      // Every item needs content_html or content_text (description backs content_text).
      if (!item.content && !item.contentText && !item.description) {
        throw new TypeError(
          `hono-feed: JSON Feed item[${i}] requires "content" (or "contentText" or "description")`,
        )
      }
    }
  })
}

// RSS 2.0: "at least one of title or description must be present". content:encoded isn't part of the spec, so it doesn't count.
function assertTitleOrDescription(item: FeedItem, label: string): void {
  if (item.title || item.description) return
  throw new TypeError(
    `hono-feed: RSS ${label} requires "title" or "description" ("content" is not enough)`,
  )
}

function assertValidMedia(media: ItemMedia, itemLabel: string): void {
  const label = `${itemLabel}.media`
  assertValidMediaMetadata(media, itemLabel, label)
  assertValidMediaContents(media.contents, itemLabel, `${label}.contents`)
  media.groups?.forEach((group, j) => {
    const where = `${label}.groups[${j}]`
    if (!group.contents?.length) {
      throw new TypeError(`hono-feed: ${where}.contents requires at least one entry`)
    }
    if (group.contents.filter((content) => content.isDefault).length > 1) {
      throw new TypeError(`hono-feed: ${where}.contents can have only one "isDefault" entry`)
    }
    assertValidMediaMetadata(group, itemLabel, where)
    assertValidMediaContents(group.contents, itemLabel, `${where}.contents`)
  })
}

function assertValidMediaContents(
  contents: MediaContent[] | undefined,
  itemLabel: string,
  label: string,
): void {
  contents?.forEach((content, j) => {
    const where = `${label}[${j}]`
    assertMediaUrl(content, itemLabel)
    assertNonNegativeInteger(content.width, `${where}.width`)
    assertNonNegativeInteger(content.height, `${where}.height`)
    // Media RSS only defines it as a number of seconds, so fractions are fine.
    assertNonNegativeFinite(content.duration, `${where}.duration`)
    assertNonNegativeInteger(content.fileSize, `${where}.fileSize`)
    assertNonNegativeInteger(content.channels, `${where}.channels`)
    // Rates such as 29.97 frames per second or 44.1 kHz are fractional.
    for (const field of ['bitrate', 'framerate', 'samplingrate'] as const) {
      assertNonNegativeFinite(content[field], `${where}.${field}`)
    }
    assertValidMediaMetadata(content, itemLabel, where)
  })
}

function assertValidMediaMetadata(media: MediaMetadata, itemLabel: string, label: string): void {
  media.thumbnails?.forEach((thumb, j) => {
    assertMediaUrl(thumb, itemLabel)
    assertNonNegativeInteger(thumb.width, `${label}.thumbnails[${j}].width`)
    assertNonNegativeInteger(thumb.height, `${label}.thumbnails[${j}].height`)
  })
  if (media.player) {
    assertRequiredFields(media.player, ['url'], `${label}.player`)
    assertNonNegativeInteger(media.player.width, `${label}.player.width`)
    assertNonNegativeInteger(media.player.height, `${label}.player.height`)
  }
  for (const field of ['title', 'description'] as const) {
    const text = media[field]
    if (typeof text === 'object') assertRequiredFields(text, ['value'], `${label}.${field}`)
  }
  media.credits?.forEach((credit, j) => {
    assertRequiredFields(credit, ['name'], `${label}.credits[${j}]`)
  })
  for (const field of ['categories', 'ratings', 'hashes'] as const) {
    media[field]?.forEach((entry, j) => {
      assertRequiredFields(entry, ['value'], `${label}.${field}[${j}]`)
    })
  }
  const algorithms = media.hashes?.map((hash) => hash.algo ?? 'md5') ?? []
  if (new Set(algorithms).size < algorithms.length) {
    throw new TypeError(`hono-feed: ${label}.hashes can have only one entry per "algo"`)
  }
  media.restrictions?.forEach((restriction, j) => {
    const where = `${label}.restrictions[${j}]`
    assertRequiredFields(restriction, ['relationship'], where)
    const { type, value } = restriction
    if (!type && value !== 'all' && value !== 'none') {
      throw new TypeError(`hono-feed: ${where}.type is required unless "value" is "all" or "none"`)
    }
  })
}

function assertMediaUrl(entry: { url: string }, itemLabel: string): void {
  if (!entry.url) {
    throw new TypeError(`hono-feed: ${itemLabel} media requires a "url" on every entry`)
  }
}

// A link needs a relation and a target, and a relation that has its own field would be emitted twice.
function assertValidLinks(links: FeedLink[] | undefined, label: string): void {
  links?.forEach((link, j) => {
    if (!link.rel || !link.href) {
      throw new TypeError(`hono-feed: ${label}[${j}] requires both "rel" and "href"`)
    }
    if (RESERVED_LINK_RELS.has(link.rel.toLowerCase())) {
      throw new TypeError(
        `hono-feed: ${label}[${j}] rel "${link.rel}" has its own field and can't be set through "links"`,
      )
    }
    assertNonNegativeInteger(link.length, `${label}[${j}].length`)
  })
}

// The podcast fields that exist on both the feed and the item.
function assertRequiredSharedFields(
  podcast: {
    person?: PodcastPerson[]
    license?: PodcastLicense
    location?: PodcastLocation | PodcastLocation[]
    txt?: PodcastTxt[]
    images?: { srcset: string }
    chat?: PodcastChat
    value?: PodcastValue | PodcastValue[]
  },
  label: string,
): void {
  podcast.person?.forEach((person, j) => {
    assertRequiredFields(person, ['name'], `${label}.person[${j}]`)
  })
  if (podcast.license) assertRequiredFields(podcast.license, ['identifier'], `${label}.license`)
  toList(podcast.location).forEach((location, j) => {
    const index = Array.isArray(podcast.location) ? `[${j}]` : ''
    assertRequiredFields(location, ['name'], `${label}.location${index}`)
  })
  podcast.txt?.forEach((txt, j) => {
    assertRequiredFields(txt, ['value'], `${label}.txt[${j}]`)
  })
  if (podcast.chat) assertRequiredFields(podcast.chat, ['server', 'protocol'], `${label}.chat`)
  if (podcast.images) assertRequiredFields(podcast.images, ['srcset'], `${label}.images`)
  toList(podcast.value).forEach((value, j) => {
    assertValidPodcastValue(value, `${label}.value${Array.isArray(podcast.value) ? `[${j}]` : ''}`)
  })
}

// The types already require these, but data from a CMS or plain JavaScript can leave them out or empty.
function assertRequiredFields<T>(
  entry: T,
  fields: ReadonlyArray<keyof T & string>,
  label: string,
): void {
  for (const field of fields) {
    if (!entry[field]) throw new TypeError(`hono-feed: ${label}.${field} is required`)
  }
}

function assertValidPodcastImages(
  images: PodcastImage | PodcastImage[] | undefined,
  label: string,
): void {
  toList(images).forEach((image, j) => {
    assertRequiredFields(image, ['href'], `${label}[${j}]`)
    assertNonNegativeInteger(image.width, `${label}[${j}].width`)
    assertNonNegativeInteger(image.height, `${label}[${j}].height`)
  })
}

function assertValidAlternateEnclosures(
  list: PodcastAlternateEnclosure[] | undefined,
  label: string,
): void {
  list?.forEach((alternate, j) => {
    if (!alternate.type) throw new TypeError(`hono-feed: ${label}[${j}].type is required`)
    if (!alternate.source?.length || alternate.source.some((source) => !source.uri)) {
      throw new TypeError(
        `hono-feed: ${label}[${j}].source requires at least one entry, each with a "uri"`,
      )
    }
    if (alternate.integrity && !alternate.integrity.value) {
      throw new TypeError(`hono-feed: ${label}[${j}].integrity.value is required`)
    }
    assertNonNegativeInteger(alternate.length, `${label}[${j}].length`)
    // Encoders report averages such as 160707.74.
    assertNonNegativeFinite(alternate.bitrate, `${label}[${j}].bitrate`)
    assertNonNegativeInteger(alternate.height, `${label}[${j}].height`)
  })
}

const DECIMAL_AMOUNT = /^\d+(?:\.\d+)?$/

function assertValidPodcastValue(value: PodcastValue, label: string): void {
  assertRequiredFields(value, ['type', 'method'], label)
  if (
    value.suggested !== undefined &&
    (typeof value.suggested !== 'string' || !DECIMAL_AMOUNT.test(value.suggested))
  ) {
    throw new TypeError(
      `hono-feed: ${label}.suggested must be a decimal string, such as "0.00000005000"`,
    )
  }
  assertValidValueRecipients(value.valueRecipient, `${label}.valueRecipient`)
  value.valueTimeSplit?.forEach((split, j) => {
    const where = `${label}.valueTimeSplit[${j}]`
    for (const field of ['startTime', 'duration'] as const) {
      if (split[field] === undefined) {
        throw new TypeError(`hono-feed: ${where}.${field} is required`)
      }
      assertNonNegativeFinite(split[field], `${where}.${field}`)
    }
    if (Boolean(split.remoteItem) === Boolean(split.valueRecipient)) {
      throw new TypeError(
        `hono-feed: ${where} requires either "valueRecipient" or "remoteItem", not both`,
      )
    }
    if (split.remoteItem) {
      assertRequiredFields(split.remoteItem, ['feedGuid'], `${where}.remoteItem`)
    } else {
      assertValidValueRecipients(split.valueRecipient, `${where}.valueRecipient`)
    }
    assertNonNegativeFinite(split.remoteStartTime, `${where}.remoteStartTime`)
    assertNonNegativeFinite(split.remotePercentage, `${where}.remotePercentage`)
    if (split.remotePercentage !== undefined && split.remotePercentage > 100) {
      throw new TypeError(`hono-feed: ${where}.remotePercentage must be at most 100`)
    }
  })
}

function assertValidValueRecipients(
  recipients: PodcastValueRecipient[] | undefined,
  label: string,
): void {
  if (!recipients?.length) throw new TypeError(`hono-feed: ${label} requires at least one entry`)
  recipients.forEach((recipient, j) => {
    assertRequiredFields(recipient, ['type', 'address'], `${label}[${j}]`)
    if (recipient.split === undefined) {
      throw new TypeError(`hono-feed: ${label}[${j}].split is required`)
    }
    assertNonNegativeInteger(recipient.split, `${label}[${j}].split`)
  })
}

function assertValidSocialInteract(list: PodcastSocialInteract[] | undefined, label: string): void {
  list?.forEach((social, j) => {
    // "disabled" says that comments are off, so there is nothing to link to.
    assertRequiredFields(
      social,
      social.protocol === 'disabled' ? ['protocol'] : ['protocol', 'uri'],
      `${label}[${j}]`,
    )
    assertNonNegativeInteger(social.priority, `${label}[${j}].priority`)
  })
}

// RFC 4287 §4.1.1/§4.1.2: at most one rel="alternate" link per type and hreflang combination. The alternate link built from "link" has neither.
function assertDistinctAlternates(
  links: FeedLink[] | undefined,
  label: string,
  hasLinkAlternate: boolean,
): void {
  const seen = new Set(hasLinkAlternate ? ['|'] : [])
  links?.forEach((link, j) => {
    if (link.rel.toLowerCase() !== 'alternate') return
    const key = `${link.type?.toLowerCase() ?? ''}|${link.hreflang?.toLowerCase() ?? ''}`
    if (seen.has(key)) {
      throw new TypeError(
        `hono-feed: ${label}[${j}] repeats the type and hreflang of another rel="alternate" link (RFC 4287 §4.1.1)`,
      )
    }
    seen.add(key)
  })
}
