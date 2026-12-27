import type {
  Enclosure,
  FeedInput,
  FeedItem,
  FeedOptions,
  ItemPodcast,
  PodcastAlternateEnclosure,
  PodcastChat,
  PodcastImage,
  // biome-ignore lint/suspicious/noDeprecatedImports: the deprecated `podcast.images` option still has to work
  PodcastImages,
  PodcastLicense,
  PodcastLocation,
  PodcastPerson,
  PodcastRemoteItem,
  PodcastSocialInteract,
  PodcastTxt,
  PodcastValue,
  PodcastValueRecipient,
} from '../../types'
import { rfc822, rfc3339 } from '../../utils/date'
import { allItems } from '../../utils/items'
import { toList } from '../../utils/list'
import { absolutize } from '../../utils/url'
import { el, type Node, tag } from '../../utils/xml'

export const ITUNES_NS = 'http://www.itunes.com/dtds/podcast-1.0.dtd'
export const PODCAST_NS = 'https://podcastindex.org/namespace/1.0'

function hasItunesFeedFields(p: NonNullable<FeedOptions['podcast']>): boolean {
  return (
    p.author !== undefined ||
    p.category !== undefined ||
    p.explicit !== undefined ||
    p.image !== undefined ||
    p.owner !== undefined ||
    p.type !== undefined ||
    p.subtitle !== undefined ||
    p.summary !== undefined ||
    // block/complete only emit an element when true (absence means no — see podcastChannelNodes).
    p.block === true ||
    p.complete === true ||
    p.newFeedUrl !== undefined
  )
}

function hasPodcastNsFeedFields(p: NonNullable<FeedOptions['podcast']>): boolean {
  return (
    p.guid !== undefined ||
    p.usesPodping !== undefined ||
    p.locked !== undefined ||
    (p.funding?.length ?? 0) > 0 ||
    (p.person?.length ?? 0) > 0 ||
    p.license !== undefined ||
    p.medium !== undefined ||
    p.updateFrequency !== undefined ||
    toList(p.location).length > 0 ||
    toList(p.podcastImage).length > 0 ||
    p.images !== undefined ||
    (p.podcastBlock?.length ?? 0) > 0 ||
    (p.trailer?.length ?? 0) > 0 ||
    (p.remoteItem?.length ?? 0) > 0 ||
    (p.liveItem?.length ?? 0) > 0 ||
    (p.podroll?.length ?? 0) > 0 ||
    p.publisher !== undefined ||
    (p.socialInteract?.length ?? 0) > 0 ||
    p.chat !== undefined ||
    toList(p.value).length > 0 ||
    (p.txt?.length ?? 0) > 0
  )
}

function hasItunesItemFields(p: ItemPodcast): boolean {
  return (
    p.duration !== undefined ||
    p.explicit !== undefined ||
    p.episode !== undefined ||
    p.season !== undefined ||
    p.episodeType !== undefined ||
    p.image !== undefined ||
    p.title !== undefined ||
    // block only emits an element when true (absence means no — see podcastItemNodes).
    p.block === true
  )
}

function hasPodcastNsItemFields(p: ItemPodcast): boolean {
  return (
    (p.transcript?.length ?? 0) > 0 ||
    p.chapters !== undefined ||
    (p.person?.length ?? 0) > 0 ||
    p.license !== undefined ||
    toList(p.location).length > 0 ||
    toList(p.podcastImage).length > 0 ||
    p.images !== undefined ||
    (p.socialInteract?.length ?? 0) > 0 ||
    p.chat !== undefined ||
    toList(p.value).length > 0 ||
    p.podcastSeason !== undefined ||
    p.podcastEpisode !== undefined ||
    (p.soundbite?.length ?? 0) > 0 ||
    (p.contentLink?.length ?? 0) > 0 ||
    (p.alternateEnclosure?.length ?? 0) > 0 ||
    (p.txt?.length ?? 0) > 0
  )
}

// Podcasting 2.0 elements that look the same at feed and item level.
function sharedPodcastNodes(
  p: {
    person?: PodcastPerson[]
    license?: PodcastLicense
    location?: PodcastLocation | PodcastLocation[]
    podcastImage?: PodcastImage | PodcastImage[]
    images?: PodcastImages
    socialInteract?: PodcastSocialInteract[]
    chat?: PodcastChat
    value?: PodcastValue | PodcastValue[]
    txt?: PodcastTxt[]
  },
  base: string | undefined,
): Node[] {
  const nodes: Node[] = []
  for (const person of p.person ?? []) {
    nodes.push(
      el(
        'podcast:person',
        {
          role: person.role,
          group: person.group,
          img: absolutize(person.img, base),
          href: absolutize(person.href, base),
        },
        person.name,
      ),
    )
  }
  if (p.license) {
    nodes.push(
      el('podcast:license', { url: absolutize(p.license.url, base) }, p.license.identifier),
    )
  }
  for (const { name, rel, geo, osm, country } of toList(p.location)) {
    nodes.push(el('podcast:location', { rel, geo, osm, country }, name))
  }
  for (const image of toList(p.podcastImage)) {
    nodes.push(
      el('podcast:image', {
        href: absolutize(image.href, base),
        alt: image.alt,
        'aspect-ratio': image.aspectRatio,
        width: image.width,
        height: image.height,
        type: image.type,
        purpose: image.purpose,
      }),
    )
  }
  if (p.images) nodes.push(el('podcast:images', { srcset: p.images.srcset }))
  for (const social of p.socialInteract ?? []) {
    nodes.push(
      el('podcast:socialInteract', {
        protocol: social.protocol,
        uri: absolutize(social.uri, base),
        accountId: social.accountId,
        accountUrl: absolutize(social.accountUrl, base),
        priority: social.priority,
      }),
    )
  }
  if (p.chat) {
    const { server, protocol, accountId, space } = p.chat
    nodes.push(el('podcast:chat', { server, protocol, accountId, space }))
  }
  for (const value of toList(p.value)) nodes.push(valueNode(value, base))
  for (const entry of p.txt ?? []) {
    nodes.push(el('podcast:txt', { purpose: entry.purpose }, entry.value))
  }
  return nodes
}

/**
 * Whether `xmlns:itunes` / `xmlns:podcast` are needed, across the feed and every item — `itunes:duration`'s `enclosure.duration` fallback (see `podcastItemNodes`) means an item can need `xmlns:itunes` from its enclosure alone, with no `item.podcast` at all.
 */
export function podcastNamespacesUsed(
  options: FeedOptions,
  items: FeedItem[],
): { itunes: boolean; podcast: boolean } {
  const feed = options.podcast
  return {
    itunes:
      (feed !== undefined && hasItunesFeedFields(feed)) ||
      items.some(
        (item) =>
          itunesDuration(item.podcast, toList(item.enclosure).at(0)) !== undefined ||
          (item.podcast !== undefined && hasItunesItemFields(item.podcast)),
      ),
    podcast:
      (feed !== undefined && hasPodcastNsFeedFields(feed)) ||
      items.some((item) => item.podcast !== undefined && hasPodcastNsItemFields(item.podcast)),
  }
}

// itunes:duration prefers item.podcast.duration; falling back to the (first) enclosure's duration means a plain Enclosure.duration (#71) still reaches podcast directories without requiring a caller to also set item.podcast.
function itunesDuration(
  podcast: ItemPodcast | undefined,
  enclosure: Enclosure | undefined,
): number | undefined {
  return podcast?.duration ?? enclosure?.duration
}

/** Whether the deprecated `podcast.images` is set on the feed or any item. */
export function usesPodcastImages(input: FeedInput): boolean {
  return (
    input.options.podcast?.images !== undefined ||
    allItems(input).some((item) => item.podcast?.images !== undefined)
  )
}

/** Build the channel-level podcast elements (iTunes + Podcasting 2.0). RSS 2.0 only. */
export function podcastChannelNodes(p: FeedOptions['podcast'], base: string | undefined): Node[] {
  if (!p) return []
  const nodes: Node[] = []
  if (p.author) nodes.push(tag('itunes:author', p.author))
  if (p.category) {
    for (const category of p.category) {
      if (typeof category === 'string') {
        nodes.push(el('itunes:category', { text: category }))
      } else {
        nodes.push(
          el(
            'itunes:category',
            { text: category.text },
            category.subcategory
              ? [el('itunes:category', { text: category.subcategory })]
              : undefined,
          ),
        )
      }
    }
  }
  if (p.explicit !== undefined) {
    nodes.push(tag('itunes:explicit', p.explicit ? 'true' : 'false'))
  }
  if (p.image) nodes.push(el('itunes:image', { href: absolutize(p.image, base) }))
  if (p.owner) {
    nodes.push(
      tag('itunes:owner', [tag('itunes:name', p.owner.name), tag('itunes:email', p.owner.email)]),
    )
  }
  if (p.type) nodes.push(tag('itunes:type', p.type))
  if (p.subtitle) nodes.push(tag('itunes:subtitle', p.subtitle))
  if (p.summary) nodes.push(tag('itunes:summary', p.summary))
  // Apple's documented value is "Yes"; absence (false/unset) means no, so there's no "No" to emit.
  if (p.block) nodes.push(tag('itunes:block', 'Yes'))
  if (p.complete) nodes.push(tag('itunes:complete', 'Yes'))
  if (p.newFeedUrl) nodes.push(tag('itunes:new-feed-url', absolutize(p.newFeedUrl, base)))
  if (p.guid) nodes.push(tag('podcast:guid', p.guid))
  if (p.usesPodping !== undefined) {
    nodes.push(el('podcast:podping', { usesPodping: String(p.usesPodping) }))
  }
  if (p.locked !== undefined) {
    nodes.push(el('podcast:locked', { owner: p.lockedOwner }, p.locked ? 'yes' : 'no'))
  }
  if (p.funding) {
    for (const funding of p.funding) {
      nodes.push(el('podcast:funding', { url: absolutize(funding.url, base) }, funding.text))
    }
  }
  if (p.medium) nodes.push(tag('podcast:medium', p.medium))
  if (p.updateFrequency !== undefined) {
    const { text, rrule, dtstart, complete } = p.updateFrequency
    nodes.push(
      el(
        'podcast:updateFrequency',
        {
          rrule,
          dtstart: dtstart === undefined ? undefined : rfc3339(dtstart),
          complete: complete === undefined ? undefined : complete ? 'true' : 'false',
        },
        text,
      ),
    )
  }
  for (const { blocked, id } of p.podcastBlock ?? []) {
    nodes.push(el('podcast:block', { id }, blocked ? 'yes' : 'no'))
  }
  for (const trailer of p.trailer ?? []) {
    nodes.push(
      el(
        'podcast:trailer',
        {
          url: absolutize(trailer.url, base),
          pubdate: rfc822(trailer.pubDate),
          length: trailer.length,
          type: trailer.type,
          season: trailer.season,
        },
        trailer.title,
      ),
    )
  }
  for (const item of p.remoteItem ?? []) nodes.push(remoteItemNode(item, base))
  if (p.podroll?.length) {
    nodes.push(
      tag(
        'podcast:podroll',
        p.podroll.map((item) => remoteItemNode(item, base)),
      ),
    )
  }
  if (p.publisher) {
    nodes.push(
      tag('podcast:publisher', [remoteItemNode({ ...p.publisher, medium: 'publisher' }, base)]),
    )
  }
  nodes.push(...sharedPodcastNodes(p, base))
  return nodes
}

function remoteItemNode(item: PodcastRemoteItem, base: string | undefined): Node {
  return el('podcast:remoteItem', {
    feedGuid: item.feedGuid,
    feedUrl: absolutize(item.feedUrl, base),
    itemGuid: item.itemGuid,
    medium: item.medium,
    title: item.title,
  })
}

function valueNode(value: PodcastValue, base: string | undefined): Node {
  const { type, method, suggested, valueRecipient, valueTimeSplit = [] } = value
  const timeSplits = valueTimeSplit.map((split) =>
    el(
      'podcast:valueTimeSplit',
      {
        startTime: split.startTime,
        duration: split.duration,
        remoteStartTime: split.remoteStartTime,
        remotePercentage: split.remotePercentage,
      },
      split.remoteItem
        ? remoteItemNode(split.remoteItem, base)
        : split.valueRecipient.map(valueRecipientNode),
    ),
  )
  return el('podcast:value', { type, method, suggested }, [
    ...valueRecipient.map(valueRecipientNode),
    ...timeSplits,
  ])
}

function valueRecipientNode(recipient: PodcastValueRecipient): Node {
  const { name, type, address, split, fee, customKey, customValue } = recipient
  return el('podcast:valueRecipient', { name, type, address, customKey, customValue, split, fee })
}

/**
 * Build the item-level podcast elements (iTunes + Podcasting 2.0). RSS 2.0 only. `itunes:duration` prefers `item.podcast.duration`, falling back to `enclosure.duration`.
 */
export function podcastItemNodes(
  podcast: ItemPodcast | undefined,
  enclosure: Enclosure | undefined,
  base: string | undefined,
): Node[] {
  const nodes: Node[] = []
  const duration = itunesDuration(podcast, enclosure)
  if (duration !== undefined) nodes.push(tag('itunes:duration', String(Math.round(duration))))
  if (!podcast) return nodes

  if (podcast.explicit !== undefined) {
    nodes.push(tag('itunes:explicit', podcast.explicit ? 'true' : 'false'))
  }
  if (podcast.episode !== undefined) {
    nodes.push(tag('itunes:episode', String(podcast.episode)))
  }
  if (podcast.season !== undefined) {
    nodes.push(tag('itunes:season', String(podcast.season)))
  }
  if (podcast.episodeType) nodes.push(tag('itunes:episodeType', podcast.episodeType))
  if (podcast.image) nodes.push(el('itunes:image', { href: absolutize(podcast.image, base) }))
  if (podcast.title) nodes.push(tag('itunes:title', podcast.title))
  // Apple's documented value is "Yes"; absence (false/unset) means no, so there's no "No" to emit.
  if (podcast.block) nodes.push(tag('itunes:block', 'Yes'))
  if (podcast.transcript) {
    for (const t of podcast.transcript) {
      nodes.push(
        el('podcast:transcript', {
          url: absolutize(t.url, base),
          type: t.type,
          language: t.language,
          rel: t.rel,
        }),
      )
    }
  }
  if (podcast.chapters) {
    nodes.push(
      el('podcast:chapters', {
        url: absolutize(podcast.chapters.url, base),
        // `type` is required by the Podcasting 2.0 namespace; default per PodcastChapters' doc.
        type: podcast.chapters.type ?? 'application/json+chapters',
      }),
    )
  }
  if (podcast.podcastSeason) {
    nodes.push(
      el(
        'podcast:season',
        { name: podcast.podcastSeason.name },
        String(podcast.podcastSeason.number),
      ),
    )
  }
  if (podcast.podcastEpisode) {
    nodes.push(
      el(
        'podcast:episode',
        { display: podcast.podcastEpisode.display },
        String(podcast.podcastEpisode.number),
      ),
    )
  }
  for (const soundbite of podcast.soundbite ?? []) {
    nodes.push(
      el(
        'podcast:soundbite',
        { startTime: soundbite.startTime, duration: soundbite.duration },
        soundbite.title,
      ),
    )
  }
  for (const { href, text } of podcast.contentLink ?? []) {
    nodes.push(el('podcast:contentLink', { href: absolutize(href, base) }, text))
  }
  for (const alternate of podcast.alternateEnclosure ?? []) {
    nodes.push(alternateEnclosureNode(alternate, base))
  }
  nodes.push(...sharedPodcastNodes(podcast, base))
  return nodes
}

function alternateEnclosureNode(
  alternate: PodcastAlternateEnclosure,
  base: string | undefined,
): Node {
  const { integrity } = alternate
  const children = alternate.source.map(({ uri, contentType }) =>
    el('podcast:source', { uri: absolutize(uri, base), contentType }),
  )
  if (integrity) {
    children.push(el('podcast:integrity', { type: integrity.type, value: integrity.value }))
  }
  return el(
    'podcast:alternateEnclosure',
    {
      type: alternate.type,
      length: alternate.length,
      bitrate: alternate.bitrate,
      height: alternate.height,
      lang: alternate.lang,
      title: alternate.title,
      rel: alternate.rel,
      codecs: alternate.codecs,
      default: alternate.default === undefined ? undefined : String(alternate.default),
    },
    children,
  )
}
