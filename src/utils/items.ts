import type { FeedInput, FeedItem } from '../types'

/** The live items of the feed and then its episodes, for work that covers both, such as finding the namespaces in use. */
export function allItems({ options, items }: FeedInput): FeedItem[] {
  return [...(options.podcast?.liveItem ?? []), ...items]
}
