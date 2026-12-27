// Each `*_VERSIONS`/`FEED_FORMATS` array is the single source of truth for its type: the type is derived from the array below it, so runtime validation (see negotiate.ts) can import the array instead of re-listing the literals and risking drift.

export const FEED_FORMATS = Object.freeze(['rss', 'atom', 'json'] as const)
export type FeedFormat = (typeof FEED_FORMATS)[number]

/** Supported XML declaration versions (used by RSS and Atom output). */
export type XmlVersion = '1.0' | '1.1'

/**
 * Supported RSS versions.
 * - `'0.91'` / `'0.92'` / `'0.93'` / `'0.94'` / `'2.0'` — `<rss version="…">` structure
 * - `'0.90'` / `'1.0'` — RDF (`<rdf:RDF>`): Netscape 0.90 and RSS 1.0 (RDF Site Summary)
 * - `'1.1'` — RSS 1.1 (RDF, `<Channel>` in the `purl.org/net/rss1.1#` namespace)
 */
export const RSS_VERSIONS = Object.freeze([
  '2.0',
  '0.94',
  '0.93',
  '0.92',
  '0.91',
  '1.1',
  '1.0',
  '0.90',
] as const)
export type RssVersion = (typeof RSS_VERSIONS)[number]

/** Supported Atom versions. `'0.3'` is the deprecated predecessor of Atom 1.0. */
export const ATOM_VERSIONS = Object.freeze(['1.0', '0.3'] as const)
export type AtomVersion = (typeof ATOM_VERSIONS)[number]

/** Supported JSON Feed versions (mapped to the canonical `version` URL). */
export const JSON_FEED_VERSIONS = Object.freeze(['1', '1.1'] as const)
export type JsonFeedVersion = (typeof JSON_FEED_VERSIONS)[number]

export interface Author {
  name: string
  email?: string
  url?: string
  /** Author image URL. JSON Feed `avatar`; no RSS/Atom equivalent. */
  avatar?: string
}

export interface Category {
  /** Display term. Atom `term` / RSS category body / JSON tag. */
  term: string
  /** Atom `scheme` / RSS `domain`. */
  scheme?: string
  /** Atom `label` (RFC 4287 §4.2.2.3) — human-readable display text. No RSS/JSON equivalent. */
  label?: string
}

export interface Enclosure {
  url: string
  /** MIME type. */
  type: string
  /** Size in bytes. RSS requires the attribute; emitted as 0 when unset, per the RSS Best Practices Profile. */
  length?: number
  /** Duration in seconds. JSON Feed `duration_in_seconds`; no RSS/Atom enclosure equivalent. */
  duration?: number
  /** Attachment name. JSON Feed `title`; Atom link `title`; no RSS equivalent. */
  title?: string
}

/** `itunes:owner` — the podcast's admin contact, shown only to Apple Podcasts, never in the UI. */
export interface PodcastOwner {
  name: string
  email: string
}

/** `podcast:funding` (Podcasting 2.0) — a single funding/support link. */
export interface PodcastFunding {
  url: string
  /** Link text shown to listeners. */
  text?: string
}

/** `podcast:transcript` (Podcasting 2.0) — a transcript in a specific format. */
export interface PodcastTranscript {
  url: string
  /** MIME type, e.g. `'text/vtt'`, `'application/srt'`, `'text/html'`. */
  type: string
  /** Language of the transcript (e.g. `'en'`, `'es'`); apps assume the feed's language when omitted. */
  language?: string
  /** Set to `'captions'` to mark the file as closed captions regardless of MIME type. */
  rel?: 'captions'
}

/** `podcast:chapters` (Podcasting 2.0) — a JSON Chapters file for the episode. */
export interface PodcastChapters {
  url: string
  /** Defaults to `'application/json+chapters'` when omitted, per the spec. */
  type?: string
}

/** `podcast:person` (Podcasting 2.0) — a host, guest or other contributor. */
export interface PodcastPerson {
  /** Display name (the element's text). */
  name: string
  /** Role such as `'host'`, `'guest'`, `'producer'`; defaults to `host` for readers when omitted. */
  role?: string
  /** Group such as `'cast'` or `'writing'`. */
  group?: string
  /** Avatar image URL. */
  img?: string
  /** Homepage or profile URL. */
  href?: string
}

/** `podcast:license` (Podcasting 2.0). */
export interface PodcastLicense {
  /** SPDX identifier (e.g. `'CC-BY-4.0'`) or a free-form name (the element's text). */
  identifier: string
  /** URL of the full license text, recommended when `identifier` isn't an SPDX one. */
  url?: string
}

/**
 * `podcast:location` (Podcasting 2.0) — the subject or origin of the show or episode.
 *
 * @example
 * // An episode about a museum in Birmingham, recorded in Austin.
 * location: [
 *   { name: 'Birmingham Civil Rights Museum', rel: 'subject', geo: 'geo:33.5159981,-86.8146098' },
 *   { name: 'Austin', rel: 'creator', osm: 'R113314', country: 'US' },
 * ]
 */
export interface PodcastLocation {
  /** Human-readable place name (the element's text). */
  name: string
  /** What the place is to the content: what it is about (`'subject'`, which apps assume when unset) or where it was made (`'creator'`). */
  rel?: 'subject' | 'creator'
  /** A `geo:` URI, e.g. `'geo:30.2672,-97.7431'`. */
  geo?: string
  /** OpenStreetMap identifier, e.g. `'R113314'`. */
  osm?: string
  /** ISO 3166-1 alpha-2 country code, e.g. `'US'`. */
  country?: string
}

/**
 * `podcast:image` (Podcasting 2.0) — one artwork image. Repeat it for other sizes, aspect ratios or purposes. Apps assume a square image when neither `aspectRatio` nor `purpose` is set.
 */
export interface PodcastImage {
  href: string
  /** Text alternative for the image. */
  alt?: string
  /** Emitted as `aspect-ratio`, in CSS syntax, e.g. `'1/1'` or `'16/9'`. */
  aspectRatio?: string
  /** Width in pixels. */
  width?: number
  /** Height in pixels. */
  height?: number
  /** MIME type, for anything other than a common image format, e.g. `'video/mp4'`. */
  type?: string
  /** Space-separated usage tokens, e.g. `'artwork social'`. */
  purpose?: string
}

/**
 * `podcast:images` (Podcasting 2.0) — responsive artwork as an HTML `srcset`-style string.
 *
 * @deprecated The namespace replaced this element with `podcast:image`; use `PodcastImage`.
 */
export interface PodcastImages {
  /** e.g. `'https://x.test/a-320.jpg 320w, https://x.test/a-640.jpg 640w'`. */
  srcset: string
}

/** `podcast:socialInteract` (Podcasting 2.0) — where listeners can discuss the show or an episode. */
export interface PodcastSocialInteract {
  /** `'activitypub'`, `'twitter'`, `'disabled'`, … */
  protocol: string
  /** URL of the root post or comment thread. */
  uri?: string
  /** The publisher's account handle on that protocol. */
  accountId?: string
  /** Link to the publisher's account. */
  accountUrl?: string
  /** Preference order when several are given; lower is preferred. */
  priority?: number
}

/** `podcast:trailer` (Podcasting 2.0) — a trailer for the show, at feed level. */
export interface PodcastTrailer {
  /** Trailer title (the element's text). */
  title: string
  url: string
  /** Publication date, emitted as `pubdate` in RFC 822 form. */
  pubDate: Date
  /** Size in bytes. */
  length?: number
  /** MIME type. */
  type?: string
  /** Season the trailer belongs to. */
  season?: number
}

/**
 * `podcast:updateFrequency` (Podcasting 2.0) — the intended release schedule of the podcast, as free-form text with optional structured attributes.
 */
export interface PodcastUpdateFrequency {
  /** Human-readable schedule (the element's text), e.g. `'Biweekly'`. The spec asks for at most 128 characters. */
  text: string
  /** iCalendar recurrence rule (RFC 5545 §3.3.10), emitted as `rrule`, e.g. `'FREQ=WEEKLY;INTERVAL=2'`. */
  rrule?: string
  /** When the recurrence begins, emitted as `dtstart` in ISO 8601 form. The spec requires it when `rrule` has a `COUNT`. */
  dtstart?: Date
  /** `complete` attribute — `true` when the podcast does not plan to release further episodes. */
  complete?: boolean
}

/** `podcast:season` (Podcasting 2.0) — a season number with an optional name. */
export interface PodcastSeason {
  number: number
  /** Season name, e.g. `'Race to Mars'`. */
  name?: string
}

/** `podcast:episode` (Podcasting 2.0) — an episode number, which may be fractional. */
export interface PodcastEpisode {
  number: number
  /** Display label, e.g. `'Ch.3'`. */
  display?: string
}

/** `podcast:soundbite` (Podcasting 2.0) — a highlighted clip or preview of an episode, in seconds. */
export interface PodcastSoundbite {
  /** Start offset within the episode, in seconds (fractional values allowed). */
  startTime: number
  /** Clip duration, in seconds (fractional values allowed). */
  duration: number
  /** Optional clip title (the element's text). */
  title?: string
}

/**
 * `podcast:block` (Podcasting 2.0) — whether a platform may show the feed in public. An entry with an `id` takes precedence over one without for that platform.
 *
 * @example
 * // Allow only Google and Amazon.
 * podcastBlock: [
 *   { blocked: true },
 *   { blocked: false, id: 'google' },
 *   { blocked: false, id: 'amazon' },
 * ]
 */
export interface PodcastBlock {
  blocked: boolean
  /** One platform, as a slug from the [service slug list](https://github.com/Podcastindex-org/podcast-namespace/blob/main/serviceslugs.txt). Unset means every platform. */
  id?: string
}

/** `podcast:source` (Podcasting 2.0) — one place an alternate enclosure can be downloaded or streamed from. */
export interface PodcastSource {
  /** A relative URL is resolved against `baseUrl`; other schemes, such as `ipfs:`, are kept. */
  uri: string
  /** MIME type of what `uri` returns when it isn't the media file itself, e.g. `'application/x-bittorrent'`. */
  contentType?: string
}

/** `podcast:integrity` (Podcasting 2.0) — a way to check that the file hasn't been tampered with. */
export interface PodcastIntegrity {
  type: 'sri' | 'pgp-signature'
  /** The SRI string, e.g. `'sha384-…'`, or the base64-encoded PGP signature. */
  value: string
}

/**
 * `podcast:alternateEnclosure` (Podcasting 2.0) — another version of the episode's `enclosure`, such as a video, a lower bitrate or another codec.
 */
export interface PodcastAlternateEnclosure {
  /** MIME type of the media file. */
  type: string
  /** `podcast:source` — where the file is available; at least one entry. */
  source: PodcastSource[]
  /** Size in bytes. */
  length?: number
  /** Average bitrate in bits per second; may be fractional. */
  bitrate?: number
  /** Height in pixels, for video. */
  height?: number
  /** Language of the media as a BCP 47 tag, e.g. `'ja'` or `'pt-BR'`. */
  lang?: string
  /** Name of this version, e.g. `'Low bandwidth'`. The spec asks for at most 32 characters. */
  title?: string
  /** Groups alternatives that carry the same content. Unset means an alternative to the `enclosure`. */
  rel?: string
  /** RFC 6381 codecs string, e.g. `'mp4a.40.2'`. */
  codecs?: string
  /** `true` when this is the same media as the `enclosure` and should be preferred over it. */
  default?: boolean
  /** `podcast:integrity`. */
  integrity?: PodcastIntegrity
}

type PodcastItemMedium =
  | 'podcast'
  | 'music'
  | 'video'
  | 'film'
  | 'audiobook'
  | 'newsletter'
  | 'blog'
  | 'publisher'
  | 'course'

/**
 * `podcast:medium` (Podcasting 2.0) — what kind of content a feed carries. The `L` variants, such as `'musicL'`, and `'mixed'` are for a list: a feed made of `remoteItem` entries instead of its own items.
 */
export type PodcastMedium = PodcastItemMedium | `${PodcastItemMedium}L` | 'mixed'

/** `podcast:remoteItem` (Podcasting 2.0) — a pointer to another feed, or to one item in it. */
export interface PodcastRemoteItem {
  /** `podcast:guid` of the other feed. */
  feedGuid: string
  /** URL of the other feed, for apps that can't look up `feedGuid`. */
  feedUrl?: string
  /** `<guid>` of the item, when this points to an item and not to the feed. */
  itemGuid?: string
  /** Medium of the other feed, when it isn't `'podcast'`. */
  medium?: PodcastMedium
  /** Title to show without fetching the other feed. */
  title?: string
}

/** `podcast:valueRecipient` (Podcasting 2.0) — who receives a share of a payment. */
export interface PodcastValueRecipient {
  /** Who or what this recipient is, e.g. `'Alice (Podcaster)'`. */
  name?: string
  /** Kind of `address`: `'node'` for a Lightning node public key, `'lnaddress'` for a Lightning Address. */
  type: string
  address: string
  /** Number of shares, as an integer. It is relative to the shares of the other recipients, not a percentage. */
  split: number
  /** `true` takes this share off the top of the whole payment, before the other recipients get theirs. */
  fee?: boolean
  /** Name of a custom record to send along with the payment. */
  customKey?: string
  /** Value of the custom record named by `customKey`. */
  customValue?: string
}

interface PodcastTimeRange {
  /** Seconds into the episode at which these recipients take over; may be fractional. */
  startTime: number
  /** How long they stay in effect, in seconds; may be fractional. */
  duration: number
}

/** `podcast:valueTimeSplit` (Podcasting 2.0) — other recipients for part of an episode: either listed here, or those of an item in another feed. */
export type PodcastValueTimeSplit =
  | (PodcastTimeRange & {
      /** `podcast:valueRecipient` — at least one entry. */
      valueRecipient: PodcastValueRecipient[]
      remoteItem?: undefined
      remoteStartTime?: undefined
      remotePercentage?: undefined
    })
  | (PodcastTimeRange & {
      /** `podcast:remoteItem` — the item whose recipients get the payment, e.g. a song played in the episode. */
      remoteItem: PodcastRemoteItem
      /** Where the segment begins in the remote item, in seconds. Apps assume 0 when unset. */
      remoteStartTime?: number
      /** How much of the payment goes to the remote recipients, from 0 to 100. Apps assume 100 when unset. */
      remotePercentage?: number
      valueRecipient?: undefined
    })

/**
 * `podcast:value` (Podcasting 2.0) — how listeners can pay the people behind the show, also known as Value4Value. One on an episode replaces the one of the feed.
 *
 * @example
 * value: {
 *   type: 'lightning',
 *   method: 'lnaddress',
 *   suggested: '0.00000005000',
 *   valueRecipient: [
 *     { name: 'Alice', type: 'lnaddress', address: 'alice@example.com', split: 95 },
 *     { name: 'Host', type: 'lnaddress', address: 'host@example.com', split: 5, fee: true },
 *   ],
 * }
 */
export interface PodcastValue {
  /** Cryptocurrency or protocol layer, e.g. `'lightning'`. */
  type: string
  /** How the payment is sent, e.g. `'keysend'` or `'lnaddress'`. */
  method: string
  /** Suggested amount per payment, as a decimal string such as `'0.00000005000'` (BTC for Lightning). Not a number, because JavaScript writes one this small as `5e-8`. */
  suggested?: string
  /** `podcast:valueRecipient` — at least one entry. */
  valueRecipient: PodcastValueRecipient[]
  /** `podcast:valueTimeSplit` — one element per entry. */
  valueTimeSplit?: PodcastValueTimeSplit[]
}

/** `podcast:contentLink` (Podcasting 2.0) — the same content somewhere outside the app, such as a stream on YouTube. */
export interface PodcastContentLink {
  href: string
  /** Tells listeners where the link goes (the element's text), e.g. `'Live on YouTube!'`. */
  text: string
}

/** `podcast:chat` (Podcasting 2.0) — the official chat of the show or episode. */
export interface PodcastChat {
  /** Host name of the chat server, e.g. `'irc.zeronode.net'`. */
  server: string
  /** Protocol in use, e.g. `'irc'`, `'xmpp'`, `'nostr'` or `'matrix'`. */
  protocol: string
  /** Account of the podcaster on that server. */
  accountId?: string
  /** Room, channel or topic, in the form the protocol uses, e.g. `'#myawesomepodcast'`. */
  space?: string
}

/** `podcast:txt` (Podcasting 2.0) — free-form text, such as a verification token (e.g. `purpose: 'applepodcastsverify'`). */
export interface PodcastTxt {
  /** Text content of the element. */
  value: string
  /** Optional purpose token, e.g. `'applepodcastsverify'`. */
  purpose?: string
}

/**
 * An additional link beyond the ones hono-feed emits from dedicated fields — a related page, the original source, a license, or an alternate language (Atom 1.0 and RSS 2.0 only).
 */
export interface FeedLink {
  /** Relation, e.g. `'related'`, `'via'`, `'license'` (RFC 4946), `'alternate'`. Relations that have their own field (`self`, `hub`, `enclosure`, `replies`, and the paging ones) are rejected, and so is an Atom `'alternate'` link with the same `type` and `hreflang` as another alternate link, including the one built from `link`. */
  rel: string
  href: string
  /** MIME type of the target. */
  type?: string
  /** Language of the target, for `rel="alternate"` translations. */
  hreflang?: string
  title?: string
  /** Size in bytes (Atom `length`). */
  length?: number
}

/**
 * Podcast metadata for the feed as a whole (RSS 2.0 only — ignored by Atom, JSON Feed, and every other RSS version). Covers the iTunes namespace and the Podcasting 2.0 namespace; `xmlns:itunes` / `xmlns:podcast` are declared automatically, only when a field from that namespace is actually set somewhere in the feed. An explicit `customNamespaces` entry for either prefix always wins over the automatic one.
 */
export interface FeedPodcast {
  /** `itunes:author` — independent of the feed-level `author`, which iTunes doesn't read. */
  author?: string
  /**
   * `itunes:category` — one entry per top-level category; a `{ text, subcategory }` entry nests a second `<itunes:category>` inside it for Apple's two-level taxonomy (e.g. "Society & Culture" → "Documentary").
   */
  category?: Array<string | { text: string; subcategory?: string }>
  /** `itunes:explicit`. */
  explicit?: boolean
  /** `itunes:image` `href`. */
  image?: string
  /** `itunes:owner`. */
  owner?: PodcastOwner
  /** `itunes:type`. */
  type?: 'episodic' | 'serial'
  /** `podcast:guid` — a stable identifier for the podcast itself, distinct from any episode id. */
  guid?: string
  /** `podcast:podping` — whether this feed sends Podping notifications when it changes. */
  usesPodping?: boolean
  /** `podcast:locked` — `true` tells other hosting platforms not to import this feed. */
  locked?: boolean
  /**
   * `podcast:locked` `owner` — an email address that hosting platforms can use to verify ownership when the feed is moved. It is public to anyone who reads the feed. Does nothing unless `locked` is set.
   */
  lockedOwner?: string
  /** `podcast:funding` — one element per entry. */
  funding?: PodcastFunding[]
  /** `itunes:subtitle` — short show description shown in some directories. */
  subtitle?: string
  /** `itunes:summary` — longer show description (Apple falls back to `<description>`). */
  summary?: string
  /** `itunes:block` — `true` hides the show from Apple Podcasts. */
  block?: boolean
  /** `itunes:complete` — `true` marks the show as finished (no more episodes ever). */
  complete?: boolean
  /** `itunes:new-feed-url` — feed moved; directories should re-point to this URL. */
  newFeedUrl?: string
  /** `podcast:person` — one element per entry. */
  person?: PodcastPerson[]
  /** `podcast:license`. */
  license?: PodcastLicense
  /** `podcast:medium` — what kind of content the feed carries. */
  medium?: PodcastMedium
  /** `podcast:updateFrequency` — the intended release schedule (text plus optional `rrule`, `dtstart`, `complete`). */
  updateFrequency?: PodcastUpdateFrequency
  /** `podcast:location` — one element per entry. */
  location?: PodcastLocation | PodcastLocation[]
  /** `podcast:image` — one element per entry. Named apart from `image`, which is `itunes:image`. */
  podcastImage?: PodcastImage | PodcastImage[]
  /**
   * `podcast:images`.
   *
   * @deprecated Use `podcastImage`. Setting this logs `HONOFEED_DEP0004`.
   */
  images?: PodcastImages
  /** `podcast:block` — one element per entry. Named apart from `block`, which is `itunes:block`. */
  podcastBlock?: PodcastBlock[]
  /** `podcast:trailer` — one element per entry. */
  trailer?: PodcastTrailer[]
  /** `podcast:remoteItem` — the entries of a list feed (see `PodcastMedium`), one element per entry. */
  remoteItem?: PodcastRemoteItem[]
  /** `podcast:liveItem` — one element per entry, before the episodes. */
  liveItem?: PodcastLiveItem[]
  /** `podcast:podroll` — other podcasts you recommend. */
  podroll?: PodcastRemoteItem[]
  /** `podcast:publisher` — the feed of the publisher this podcast belongs to. */
  publisher?: Pick<PodcastRemoteItem, 'feedGuid' | 'feedUrl' | 'title'>
  /** `podcast:socialInteract` — one element per entry. */
  socialInteract?: PodcastSocialInteract[]
  /** `podcast:chat`. */
  chat?: PodcastChat
  /** `podcast:value` — one element per entry. */
  value?: PodcastValue | PodcastValue[]
  /** `podcast:txt` — one element per entry. */
  txt?: PodcastTxt[]
}

/**
 * `podcast:liveItem` (Podcasting 2.0) — a live audio or video stream. It takes every field of a normal item, and needs at least one `podcast.contentLink` for apps that can't play the stream.
 *
 * @example
 * liveItem: [
 *   {
 *     status: 'live',
 *     start: new Date('2026-09-26T07:30:00Z'),
 *     title: 'Live show',
 *     id: 'live-2026-09-26',
 *     enclosure: { url: 'https://example.com/live.mp3', type: 'audio/mpeg' },
 *     podcast: { contentLink: [{ href: 'https://example.com/live', text: 'Listen live' }] },
 *   },
 * ]
 */
export interface PodcastLiveItem extends FeedItem {
  /** Whether the stream has started or ended. Apps go by this, not by `start` and `end`. */
  status: 'pending' | 'live' | 'ended'
  /** When the stream is meant to start. */
  start: Date
  /** When the stream is meant to end. The spec recommends setting it. */
  end?: Date
  podcast: ItemPodcast & { contentLink: PodcastContentLink[] }
}

/** Podcast metadata for a single episode (RSS 2.0 only — see `FeedPodcast`). */
export interface ItemPodcast {
  /** `itunes:duration`, in seconds. Falls back to `enclosure.duration` when unset. */
  duration?: number
  /** `itunes:explicit`. */
  explicit?: boolean
  /** `itunes:episode`. */
  episode?: number
  /** `itunes:season`. */
  season?: number
  /** `itunes:episodeType`. */
  episodeType?: 'full' | 'trailer' | 'bonus'
  /** `itunes:image` `href`. */
  image?: string
  /** `podcast:transcript` — one element per entry. */
  transcript?: PodcastTranscript[]
  /** `podcast:chapters`. */
  chapters?: PodcastChapters
  /** `itunes:title` — episode title without numbering (Apple shows episode/season separately). */
  title?: string
  /** `itunes:block` — `true` hides this episode from Apple Podcasts. */
  block?: boolean
  /** `podcast:person` — one element per entry. */
  person?: PodcastPerson[]
  /** `podcast:license`. */
  license?: PodcastLicense
  /** `podcast:location` — one element per entry. */
  location?: PodcastLocation | PodcastLocation[]
  /** `podcast:image` — one element per entry. Named apart from `image`, which is `itunes:image`. */
  podcastImage?: PodcastImage | PodcastImage[]
  /**
   * `podcast:images`.
   *
   * @deprecated Use `podcastImage`. Setting this logs `HONOFEED_DEP0004`.
   */
  images?: PodcastImages
  /** `podcast:socialInteract` — one element per entry. */
  socialInteract?: PodcastSocialInteract[]
  /** `podcast:chat`. */
  chat?: PodcastChat
  /** `podcast:value` — one element per entry. */
  value?: PodcastValue | PodcastValue[]
  /** `podcast:season` — unlike `season` (`itunes:season`), it can carry a name. */
  podcastSeason?: PodcastSeason
  /** `podcast:episode` — unlike `episode` (`itunes:episode`), it can be fractional and carry a display label. */
  podcastEpisode?: PodcastEpisode
  /** `podcast:soundbite` — one element per entry. */
  soundbite?: PodcastSoundbite[]
  /** `podcast:contentLink` — one element per entry. */
  contentLink?: PodcastContentLink[]
  /** `podcast:alternateEnclosure` — one element per entry. */
  alternateEnclosure?: PodcastAlternateEnclosure[]
  /** `podcast:txt` — one element per entry. */
  txt?: PodcastTxt[]
}

/**
 * A JSON-shaped XML element tree for the `customXml` escape hatch. Attribute values and `text` are escaped exactly like built-in elements — this isn't raw string injection. `name` and attribute keys are structural, not content, so they're validated against the XML `Name` production instead (a `TypeError` on violation) rather than escaped.
 */
export interface XmlElementSpec {
  /** Element name, e.g. `'itunes:author'`. Must match the XML `Name` production. */
  name: string
  /** Keys must match the XML `Name` production. */
  attrs?: Record<string, string | number | boolean | undefined>
  /** Nested elements. When set, `text` is ignored. */
  children?: XmlElementSpec[]
  text?: string
}

export interface FeedOptions {
  title: string
  /** Homepage URL (RSS link / Atom alternate / JSON home_page_url). */
  link?: string
  /** RSS description / Atom subtitle / JSON description. */
  description?: string
  /** Atom feed id. Falls back to `link`. */
  id?: string
  /** Self URL (atom:self / JSON feed_url). Falls back to the request URL. */
  feedUrl?: string
  language?: string
  /** RSS lastBuildDate / Atom updated. JSON derives it from items. */
  updated?: Date
  /** RSS channel `<pubDate>` (0.91+). No Atom/JSON feed-level equivalent (Atom has no feed-level published). */
  published?: Date
  /**
   * RSS managingEditor (first author, when it has an email), else one `dc:creator` per named author in RSS 2.0 / RSS 1.0 and 1.1 `dc:creator` per named author / Atom author (RFC 4287 §4.1.1 allows more than one) / JSON Feed authors.
   */
  author?: Author | Author[]
  /** Atom `<contributor>` (RFC 4287 §4.2.3). No RSS/JSON equivalent. */
  contributors?: Author[]
  copyright?: string
  /** RSS channel category / Atom feed category / RDF dc:subject. No JSON Feed equivalent. */
  categories?: Category[]
  /** RSS image.url / Atom logo / JSON icon. */
  image?: string
  /** Atom icon / JSON favicon. */
  favicon?: string
  /** Additional links: Atom `<link>` / RSS 2.0 `<atom:link>`. No JSON Feed equivalent. */
  links?: FeedLink[]
  /**
   * Rewrite relative `src` / `href` / `poster` / `srcset` URLs in each item's HTML `content` and `description` to absolute ones against `baseUrl`, so images and links survive in a reader that has no page to resolve them against. Default `false`. Only attribute values inside start tags are touched. Needs a base URL (`baseUrl`, which `serveFeed` defaults to the request origin); without one this does nothing.
   */
  absolutizeContent?: boolean
  /**
   * Emit an item's `image` as a `<media:thumbnail>` in RSS 2.0 and Atom 1.0, so readers that show thumbnails pick it up. Default `false`, so `image` stays JSON Feed-only. Items that already set `media.thumbnails` keep their own. `xmlns:media` is declared automatically, only when a thumbnail is emitted.
   */
  itemImageAsThumbnail?: boolean
  /** Defaults to 'hono-feed'. */
  generator?: string
  /** RSS ttl in minutes. */
  ttl?: number
  /** WebSub hub URL(s): RSS/Atom `link rel="hub"`, JSON Feed `hubs`. `serveFeed` also sends them, with the self URL, in a `Link` header (WebSub §4). */
  hub?: string | string[]
  /** JSON Feed `expired` — true tells readers the feed will never update again. */
  expired?: boolean
  /** JSON Feed `user_comment` — a human-readable note about the feed. No RSS/Atom equivalent. */
  userComment?: string
  /**
   * Pagination links for a paged feed (RFC 5005 §3 via `link rel`; JSON Feed `next_url`). RSS/Atom emit one `link`/`atom:link` per set field; JSON Feed only maps `next`.
   */
  paging?: {
    /** `rel="next"` (RSS/Atom) / JSON `next_url`. */
    next?: string
    /** `rel="previous"` (RFC 5005's term, not "prev"). No JSON Feed equivalent. */
    prev?: string
    /** `rel="first"`. No JSON Feed equivalent. */
    first?: string
    /** `rel="last"`. No JSON Feed equivalent. */
    last?: string
    /**
     * RFC 5005 §2 — this document contains the *entire* feed (readers may drop entries no longer present). Emits `<fh:complete/>` (RSS 2.0 / Atom 1.0 only). Mutually exclusive with `archive`.
     */
    complete?: boolean
    /**
     * RFC 5005 §4 — this document is an archive page whose content never changes (pairs naturally with `cacheControl: { immutable: true }`). Emits `<fh:archive/>` (RSS 2.0 / Atom 1.0 only). Mutually exclusive with `complete`.
     */
    archive?: boolean
    /** `rel="current"` — used together with `archive` (RFC 5005 §4) to point at the always-up-to-date document. No JSON Feed equivalent. */
    current?: string
    /** `rel="prev-archive"` — the immediately preceding archive document (RFC 5005 §4). No JSON Feed equivalent. */
    prevArchive?: string
    /** `rel="next-archive"` — the immediately following archive document (RFC 5005 §4). No JSON Feed equivalent. */
    nextArchive?: string
  }
  /**
   * Extra elements appended after the built-in channel/feed elements (XML formats only) — escape hatch for namespaced modules (iTunes, Media RSS, Dublin Core, …). RDF (RSS 1.0/1.1) and legacy RSS 0.9x accept these unconditionally; there's no built-in gating to opt out of.
   */
  customXml?: XmlElementSpec[]
  /**
   * Extra `xmlns` / `xmlns:*` declarations for the root element, e.g. `{ 'xmlns:itunes': '...' }`. Keys must be `'xmlns'` or `'xmlns:<NCName>'` (respecting the reserved `xml`/`xmlns` prefix rules), values must be non-empty, and explicit entries win over built-in or automatic declarations.
   */
  customNamespaces?: Record<string, string>
  /**
   * Extra keys merged into the JSON Feed object. Per the JSON Feed spec, custom keys should start with `_`. A built-in key always wins on collision — this can only add, not override.
   */
  customJson?: Record<string, unknown>
  /** Podcast metadata (iTunes + Podcasting 2.0 namespaces). RSS 2.0 only — see `FeedPodcast`. */
  podcast?: FeedPodcast
  /** RSS `webMaster` (email required, same rule as `author`/`managingEditor`). No Atom/JSON equivalent. Available since RSS 0.91. */
  webmaster?: Author
  /**
   * RSS `docs` — a URL pointing at the documentation for the RSS format itself (not your feed). `true` emits the canonical RSS 2.0 spec URL; a string emits that URL as-is. No Atom/JSON equivalent. Available since RSS 0.91.
   */
  docs?: boolean | string
  /** RSS `skipHours` — hours (0–23, GMT) when readers can skip polling. No Atom/JSON equivalent. Available since RSS 0.91. */
  skipHours?: number[]
  /** RSS `skipDays` — days when readers can skip polling. No Atom/JSON equivalent. Available since RSS 0.91. */
  skipDays?: Array<
    'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'
  >
}

/** `media:thumbnail` (Media RSS) — a preview image for an item. */
export interface MediaThumbnail {
  url: string
  width?: number
  height?: number
  /** Time offset of the frame in the media object, as an RTSP Normal Play Time, e.g. `'12:05:01.123'`. */
  time?: string
}

/** Text of a `media:title` or `media:description`. A plain string means `type: 'plain'`. */
export interface MediaText {
  value: string
  /** `'html'` when `value` is HTML markup. Readers assume `'plain'` when unset. */
  type?: 'plain' | 'html'
}

/** `media:category` (Media RSS). */
export interface MediaCategory {
  /** The category, e.g. `'music/artist/album/song'`. */
  value: string
  /** URI of the categorization scheme. */
  scheme?: string
  /** Human-readable label. */
  label?: string
}

/** `media:credit` (Media RSS) — a person, company or place that contributed to the media object. */
export interface MediaCredit {
  name: string
  /** Role in lowercase, e.g. `'director'` or `'photographer'`. */
  role?: string
  /** URI of the role scheme. Readers assume `'urn:ebu'` when unset. */
  scheme?: string
}

/** `media:rating` (Media RSS) — the audience the media object is meant for. */
export interface MediaRating {
  /** The rating, e.g. `'nonadult'`, or `'pg'` with `scheme: 'urn:mpaa'`. */
  value: string
  /** URI of the rating scheme. Readers assume `'urn:simple'` (`'adult'` or `'nonadult'`) when unset. */
  scheme?: string
}

/**
 * `media:restriction` (Media RSS) — where the media object may be shown. It is information for readers, not access control.
 *
 * @example
 * // Only in Australia and the United States.
 * { relationship: 'allow', type: 'country', value: 'au us' }
 */
export interface MediaRestriction {
  relationship: 'allow' | 'deny'
  /** What `value` lists. Required unless `value` is `'all'` or `'none'`. */
  type?: 'country' | 'uri' | 'sharing'
  /** Space-separated country codes or URIs, or `'all'` / `'none'`. Leave it out for `type: 'sharing'`. */
  value?: string
}

/** `media:player` (Media RSS) — a web page that plays the media object. */
export interface MediaPlayer {
  url: string
  /** Width of the window to open, in pixels. */
  width?: number
  /** Height of the window to open, in pixels. */
  height?: number
}

/** `media:hash` (Media RSS) — checksum of the media file. */
export interface MediaHash {
  value: string
  /** Readers assume `'md5'` when unset. Each algorithm can appear once. */
  algo?: 'md5' | 'sha-1'
}

/** Media RSS elements that describe media objects. On an item they apply to all of its media, and a value on a group or a single `media:content` takes precedence there. */
export interface MediaMetadata {
  /** `media:title`. */
  title?: string | MediaText
  /** `media:description`. */
  description?: string | MediaText
  /** `media:keywords` — emitted as one comma-separated element. The spec suggests at most 10. */
  keywords?: string[]
  /** `media:thumbnail` — one element per entry. */
  thumbnails?: MediaThumbnail[]
  /** `media:category` — one element per entry. */
  categories?: MediaCategory[]
  /** `media:credit` — one element per entry. */
  credits?: MediaCredit[]
  /** `media:rating` — one element per entry. */
  ratings?: MediaRating[]
  /** `media:restriction` — one element per entry. */
  restrictions?: MediaRestriction[]
  /** `media:player`. */
  player?: MediaPlayer
  /** `media:hash` — one element per entry. */
  hashes?: MediaHash[]
}

/** `media:content` (Media RSS) — a media object for an item, e.g. a video or a full-size image. */
export interface MediaContent extends MediaMetadata {
  url: string
  /** MIME type, e.g. `'video/mp4'`. */
  type?: string
  medium?: 'image' | 'audio' | 'video' | 'document' | 'executable'
  width?: number
  height?: number
  /** Duration in seconds. */
  duration?: number
  /** Size in bytes. */
  fileSize?: number
  /** Kilobits per second; may be fractional. */
  bitrate?: number
  /** Frames per second; may be fractional, e.g. `29.97`. */
  framerate?: number
  /** Thousands of samples per second (kHz), e.g. `44.1`. */
  samplingrate?: number
  /** Number of audio channels. */
  channels?: number
  /** Main language of the media object, e.g. `'en'`. */
  lang?: string
  /** Whether this is the default among several versions of the same media object. */
  isDefault?: boolean
  /** Whether this is a sample, the full version (what readers assume when unset) or a continuous stream. */
  expression?: 'sample' | 'full' | 'nonstop'
}

/** `media:group` (Media RSS) — several versions of the same media object, such as one video in two resolutions. */
export interface MediaGroup extends MediaMetadata {
  /** `media:content` — at least one entry. At most one can have `isDefault: true`. */
  contents: MediaContent[]
}

/** [Media RSS](https://www.rssboard.org/media-rss) elements for a single item (RSS 2.0 and Atom 1.0 only). */
export interface ItemMedia extends MediaMetadata {
  /** `media:content` — one element per entry. Put versions of the same media object in `groups` instead. */
  contents?: MediaContent[]
  /** `media:group` — one element per entry. */
  groups?: MediaGroup[]
}

/** The feed an item was republished from: RSS 2.0 `<source url>` and Atom 1.0 `<source>` (RFC 4287 §4.2.11). */
export interface ItemSource {
  /** Title of the original feed. */
  title: string
  /** URL of the original feed (its XML document, not its homepage). */
  url: string
  /** Atom 1.0 `<source><id>` — absolute IRI of the original feed. */
  id?: string
  /** Atom 1.0 `<source><updated>` — last update of the original feed. */
  updated?: Date
}

export interface FeedItem {
  /**
   * Optional, for short posts without one. RSS 2.0 and 0.92 to 0.94 then need a `description`, Atom gets an empty `<title>` (RFC 4287 §4.1.2 requires the element) and JSON Feed leaves it out. RSS 0.90, 0.91, 1.0 and 1.1 require a title.
   */
  title?: string
  link?: string
  /** Unique id (Atom id / RSS guid / JSON id). Falls back to `link`. */
  id?: string
  /** Summary (RSS description / Atom summary / JSON summary). May contain HTML, except that JSON Feed defines its summary as plain text. */
  description?: string
  /** Body HTML (RSS content:encoded / Atom content / JSON content_html). */
  content?: string
  /**
   * Plain-text body, separate from the summary. JSON `content_text`, alongside `content_html` when `content` is also set / Atom `<content type="text">`, only without `content`, since an entry has one content element. No RSS equivalent: its body fields hold HTML.
   */
  contentText?: string
  /**
   * RSS 2.0 `<author>` (first author, when it has an email), else one `dc:creator` per named author / RSS 1.0 and 1.1 `dc:creator` per named author / Atom author / JSON Feed authors.
   */
  author?: Author | Author[]
  /** Atom `<contributor>` (RFC 4287 §4.2.3). No RSS/JSON equivalent. */
  contributors?: Author[]
  /** RSS pubDate / Atom published / JSON date_published. */
  published?: Date
  /** Atom updated / JSON date_modified. */
  updated?: Date
  categories?: Category[]
  /** RSS enclosure (first only, as the RSS Best Practices Profile recommends) / Atom link rel="enclosure" (one per enclosure) / JSON attachments. */
  enclosure?: Enclosure | Enclosure[]
  /** URL of the item's comments page. RSS 2.0 `<comments>` / Atom 1.0 `<link rel="replies">` (RFC 4685); no JSON Feed mapping. */
  comments?: string
  /** Number of comments on the item. RSS 2.0 `<slash:comments>` / Atom 1.0 `<thr:total>` (RFC 4685 §5); no JSON Feed mapping. The matching `xmlns` is declared automatically, only when an item sets it. */
  commentCount?: number
  /** Media RSS content, thumbnails and metadata. `xmlns:media` is declared automatically, only when one is set. RSS 2.0 and Atom 1.0 only; no JSON Feed mapping (use `image`). */
  media?: ItemMedia
  /** Additional links: Atom `<link>` / RSS 2.0 `<atom:link>`. No JSON Feed equivalent. */
  links?: FeedLink[]
  /** Where the item was republished from. RSS 2.0 and Atom 1.0 only; no JSON Feed equivalent. */
  source?: ItemSource
  /** JSON `image`. Also emitted as a `media:thumbnail` in RSS 2.0 / Atom 1.0 when `itemImageAsThumbnail` is `true` and `media.thumbnails` is unset. */
  image?: string
  /** JSON `external_url` — the linkblog pattern: `link` is your post, this is what it links to. */
  externalUrl?: string
  /** JSON `banner_image`. */
  bannerImage?: string
  /** Per-item language override. Atom `xml:lang` on `<entry>` (1.0 only) / JSON Feed 1.1 `language`. */
  language?: string
  /** Extra elements appended after the built-in item/entry elements (XML formats only). */
  customXml?: XmlElementSpec[]
  /** Extra keys merged into the JSON Feed item object. A built-in key always wins on collision. */
  customJson?: Record<string, unknown>
  /** Podcast metadata (iTunes + Podcasting 2.0 namespaces). RSS 2.0 only — see `ItemPodcast`. */
  podcast?: ItemPodcast
}

export interface FeedInput {
  options: FeedOptions
  items: FeedItem[]
}

/** A structured alternative to hand-writing a `Cache-Control` value. */
export interface CacheControlDirectives {
  /** `public` — cacheable by shared caches even if the response would normally be private. */
  public?: boolean
  /** `private` — cacheable only by the end user's own cache. */
  private?: boolean
  /** `no-store` — must not be stored in any cache. */
  noStore?: boolean
  /** `no-cache` — may be stored, but must be revalidated before each reuse. */
  noCache?: boolean
  /** `max-age=<n>`, in seconds. */
  maxAge?: number
  /** `s-maxage=<n>`, in seconds (shared caches only; overrides `maxAge` for them). */
  sMaxAge?: number
  /** `must-revalidate` — forbid serving stale once past `max-age`. */
  mustRevalidate?: boolean
  /** `proxy-revalidate` — the shared-cache equivalent of `mustRevalidate`. */
  proxyRevalidate?: boolean
  /** `immutable` — the response body won't change while still fresh. */
  immutable?: boolean
  /** `stale-while-revalidate=<n>`, in seconds. */
  staleWhileRevalidate?: number
  /** `stale-if-error=<n>`, in seconds. */
  staleIfError?: number
}

export interface SerializeOptions {
  pretty?: boolean
  baseUrl?: string
  feedUrl?: string
  /**
   * XML declaration version (RSS/Atom). Default '1.0'. `'1.1'` is rejected for Atom (RFC 4287 §2 requires XML 1.0) and RSS 0.90 (its spec pins the exact declaration).
   */
  xmlVersion?: XmlVersion
  /**
   * URL of a CSS file that browsers apply when someone opens the feed, emitted as `<?xml-stylesheet?>` and resolved against `baseUrl`. JSON Feed and RSS 0.90 (its spec pins the start of the document) ignore it.
   */
  stylesheet?: string
  /** RSS version / structure. Default '2.0'. */
  rssVersion?: RssVersion
  /** Atom version. Default '1.0'. */
  atomVersion?: AtomVersion
  /** JSON Feed version. Default '1.1'. */
  jsonFeedVersion?: JsonFeedVersion
  /** Do not emit deprecation warnings for deprecated versions and options. Default false. */
  suppressDeprecationWarnings?: boolean
}

export interface ContentDispositionOptions {
  /** Suggested file name, e.g. `'feed.xml'`. Must not contain control characters. */
  filename: string
  /** `'inline'` (default) lets browsers render the feed; `'attachment'` makes them download it. */
  type?: 'inline' | 'attachment'
}

export interface ServeFeedOptions {
  /** Explicit format. When unset, negotiates query -> extension -> Accept -> default. */
  format?: FeedFormat
  /** Fallback when negotiation is inconclusive. Also what `application/xml` and `text/xml` in the Accept header mean: Atom with `'atom'`, RSS otherwise. Default 'rss'. */
  defaultFormat?: FeedFormat
  /** Detect format from the URL extension. Default true. */
  detectFromExtension?: boolean
  /**
   * Convenience switch for both `detectFormatFromQuery` and `detectVersionFromQuery`. Default false.
   */
  detectFromQuery?: boolean
  /**
   * Detect format from `?format=`. Defaults to `detectFromQuery`. An unrecognized value is silently ignored rather than rejected — format has a legitimate fallback chain (query → extension → Accept header), so there's always a next candidate to try. Contrast with `?version=`, which has no such fallback and answers 400 on an unrecognized value instead.
   */
  detectFormatFromQuery?: boolean
  /** Detect version (e.g. `rssVersion`) from `?version=`. Defaults to `detectFromQuery`. */
  detectVersionFromQuery?: boolean
  /** Query param name used to detect the format. Default 'format'. */
  formatQueryParam?: string
  /** Query param name used to detect the version. Default 'version'. */
  versionQueryParam?: string
  /**
   * When the Accept header explicitly rejects every supported format (every candidate at `q=0`), answer 406 Not Acceptable instead of falling back to `defaultFormat`. An absent Accept header, or one that simply doesn't match any format, still falls through to `defaultFormat` regardless of this option. Default false.
   */
  strictAccept?: boolean
  /**
   * Cache-Control value — a raw string, a `CacheControlDirectives` object, or `false` to omit. Default 'public, max-age=3600'.
   */
  cacheControl?: string | CacheControlDirectives | false
  /**
   * Emit an ETag and answer conditional requests with 304.
   * - `true` (default): a weak FNV-1a-64 hash of the body.
   * - a function: return your own tag for the body (e.g. from a revision you already track). Used verbatim if it is already an entity-tag (`"…"` / `W/"…"`), otherwise wrapped as `W/"…"`. Throws `TypeError` when the characters inside the quotes aren't valid in an entity-tag (RFC 9110 §8.8.3): a `"`, a space, a control character or anything outside Latin-1.
   * - `false`: no ETag.
   */
  etag?: boolean | ((body: string) => string)
  /** Emit Last-Modified from `feed.updated`, or from the latest item date when it is unset. Default true. */
  lastModified?: boolean
  /** Base URL for absolutizing relative URLs. Defaults to the request origin. */
  baseUrl?: string
  /**
   * `X-Robots-Tag` header value, e.g. `'noindex'` to keep the feed itself out of search results while readers can still fetch it. Omitted by default.
   */
  robots?: string
  /**
   * `Content-Disposition` header. A raw string is sent as-is; `{ filename }` builds `inline; filename="…"` (non-ASCII names also get an RFC 8187 `filename*`), or `attachment` with `type: 'attachment'` to make browsers download the feed instead of rendering it. Omitted by default.
   */
  contentDisposition?: string | ContentDispositionOptions
  /**
   * `Content-Language` header. Defaults to the feed's `language` when that is a valid language tag. Pass a tag or a comma-separated list (e.g. `'en-US'` or `'en, ja'`) to override it, also on a `304` answered by `etagFrom`, or `false` to omit the header. An invalid tag passed here throws a `TypeError`.
   */
  contentLanguage?: string | false
  /** Pretty-print the output. Default false. */
  pretty?: boolean
  /**
   * XML declaration version (RSS/Atom). Default '1.0'. `'1.1'` is rejected for Atom (RFC 4287 §2 requires XML 1.0) and RSS 0.90 (its spec pins the exact declaration).
   */
  xmlVersion?: XmlVersion
  /**
   * URL of a CSS file that browsers apply when someone opens the feed, e.g. `'/feed.css'`. Emitted as `<?xml-stylesheet?>` and resolved against `baseUrl` (default: the request origin). JSON Feed and RSS 0.90 ignore it.
   */
  stylesheet?: string
  /** RSS version / structure. Default '2.0'. */
  rssVersion?: RssVersion
  /** Atom version. Default '1.0'. */
  atomVersion?: AtomVersion
  /** JSON Feed version. Default '1.1'. */
  jsonFeedVersion?: JsonFeedVersion
  /** Do not emit deprecation warnings for deprecated versions and options. Default false. */
  suppressDeprecationWarnings?: boolean
  /**
   * A validator resolvable *before* the feed input exists — a content revision, a `max(updated_at)` scalar, … — checked against `If-None-Match` ahead of resolving `input` or serializing anything, so a match answers 304 without either. Only `If-None-Match` is checked this early (there's no `updated` date yet for `If-Modified-Since`); per RFC 9110 §13.1.3 a request carrying `If-None-Match` ignores `If-Modified-Since` anyway, so this still covers the common revalidation case.
   *
   * May return synchronously or asynchronously; `serveFeed`'s return type follows suit (`Response` normally, `Response | Promise<Response>` once `etagFrom` or a lazy `input` function is used). On a miss, the resolved value is used as the response ETag (the `etag` option is ignored) — same verbatim-vs-`W/"…"`-wrapping rule as a custom `etag` function.
   */
  etagFrom?: () => string | PromiseLike<string>
}
