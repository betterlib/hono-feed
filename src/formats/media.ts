import type {
  FeedItem,
  FeedOptions,
  MediaContent,
  MediaMetadata,
  MediaText,
  MediaThumbnail,
} from '../types'
import { absolutize } from '../utils/url'
import { el, type Node, tag } from '../utils/xml'

export const MEDIA_NS = 'http://search.yahoo.com/mrss/'

// An item's `image` stands in as its thumbnail when the feed opts in and the item lists no thumbnails of its own.
function thumbnailsOf(item: FeedItem, options: FeedOptions): MediaThumbnail[] {
  const explicit = item.media?.thumbnails ?? []
  if (explicit.length > 0 || !item.image || !options.itemImageAsThumbnail) return explicit
  return [{ url: item.image }]
}

/** Whether `item` carries anything that needs the `media:` namespace declared. */
export function hasMedia(item: FeedItem, options: FeedOptions): boolean {
  return mediaItemNodes(item, options, undefined).length > 0
}

/** Media RSS elements for an item: its media objects and groups, then what describes all of them. */
export function mediaItemNodes(
  item: FeedItem,
  options: FeedOptions,
  base: string | undefined,
): Node[] {
  const { contents = [], groups = [], ...metadata } = item.media ?? {}
  return [
    ...contents.map((content) => contentNode(content, base)),
    ...groups.map((group) =>
      tag('media:group', [
        ...group.contents.map((content) => contentNode(content, base)),
        ...metadataNodes(group, base),
      ]),
    ),
    ...metadataNodes({ ...metadata, thumbnails: thumbnailsOf(item, options) }, base),
  ]
}

function contentNode(content: MediaContent, base: string | undefined): Node {
  return el(
    'media:content',
    {
      url: absolutize(content.url, base),
      type: content.type,
      medium: content.medium,
      width: content.width,
      height: content.height,
      duration: content.duration,
      fileSize: content.fileSize,
      bitrate: content.bitrate,
      framerate: content.framerate,
      samplingrate: content.samplingrate,
      channels: content.channels,
      lang: content.lang,
      // A string, because a `false` attribute value would be left out.
      isDefault: content.isDefault?.toString(),
      expression: content.expression,
    },
    metadataNodes(content, base),
  )
}

function metadataNodes(media: MediaMetadata, base: string | undefined): Node[] {
  const nodes: Node[] = []
  for (const { url, width, height, time } of media.thumbnails ?? []) {
    nodes.push(el('media:thumbnail', { url: absolutize(url, base), width, height, time }))
  }
  if (media.title) nodes.push(textNode('media:title', media.title))
  if (media.description) nodes.push(textNode('media:description', media.description))
  if (media.keywords?.length) nodes.push(tag('media:keywords', media.keywords.join(', ')))
  for (const { value, scheme, label } of media.categories ?? []) {
    nodes.push(el('media:category', { scheme, label }, value))
  }
  for (const { name, role, scheme } of media.credits ?? []) {
    nodes.push(el('media:credit', { role, scheme }, name))
  }
  for (const { value, scheme } of media.ratings ?? []) {
    nodes.push(el('media:rating', { scheme }, value))
  }
  for (const { relationship, type, value } of media.restrictions ?? []) {
    nodes.push(el('media:restriction', { relationship, type }, value))
  }
  if (media.player) {
    const { url, width, height } = media.player
    nodes.push(el('media:player', { url: absolutize(url, base), width, height }))
  }
  for (const { value, algo } of media.hashes ?? []) nodes.push(el('media:hash', { algo }, value))
  return nodes
}

function textNode(name: string, text: string | MediaText): Node {
  const { value, type }: MediaText = typeof text === 'string' ? { value: text } : text
  return el(name, { type }, value)
}
