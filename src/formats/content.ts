import type { FeedInput, FeedItem } from '../types'
import { absolutizeHtml } from '../utils/html'

/**
 * With `options.absolutizeContent` set and a base URL known, return the input with the HTML `content` and `description` of each item and live item made absolute; otherwise the input itself, untouched.
 */
export function withAbsoluteContent(input: FeedInput, baseUrl: string | undefined): FeedInput {
  const { options, items } = input
  if (!options.absolutizeContent || !baseUrl) return input
  const rewrite = <T extends FeedItem>(item: T): T => ({
    ...item,
    content: item.content && absolutizeHtml(item.content, baseUrl),
    description: item.description && absolutizeHtml(item.description, baseUrl),
  })
  const { podcast } = options
  if (!podcast?.liveItem) return { options, items: items.map(rewrite) }
  return {
    options: { ...options, podcast: { ...podcast, liveItem: podcast.liveItem.map(rewrite) } },
    items: items.map(rewrite),
  }
}
