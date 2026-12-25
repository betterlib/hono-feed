import type { Feed } from '../feed'
import type { FeedInput } from '../types'

/** The plain `FeedInput` behind a `Feed`; any other input is returned as it is. */
export function toFeedInput(input: FeedInput | Feed): FeedInput {
  // Not `instanceof Feed`: the CommonJS build puts a copy of the class in every entry point, so a `Feed` from `hono-feed` is not an instance of the one in `hono-feed/renderer`. The import stays type-only, so `hono-feed/rss` and the like don't bundle the class.
  return 'toInput' in input ? input.toInput() : input
}
