import type { FeedOptions, SerializeOptions } from '../types'

/** Absolutize a relative URL against baseUrl. Returns the input on failure or no base, and `undefined` for an empty string, which counts as unset. */
export function absolutize(url: string | undefined, baseUrl?: string): string | undefined {
  if (!url) return undefined
  if (!baseUrl) return url
  try {
    return new URL(url, baseUrl).href
  } catch {
    return url
  }
}

/** Throw for a `baseUrl` that nothing can be resolved against, such as `example.com`. Resolving a path finds more than parsing does: `localhost:3000` parses, with `localhost:` as its scheme. */
export function assertBaseUrl(baseUrl: string | undefined): void {
  if (baseUrl === undefined) return
  try {
    new URL('/', baseUrl)
  } catch {
    throw new TypeError(
      `hono-feed: "baseUrl" must be an absolute URL, such as "https://example.com" (got ${JSON.stringify(baseUrl)})`,
    )
  }
}

/** The feed's self URL: a serialize-time feedUrl (request-derived) wins over the option. */
export function selfUrl(
  opts: Pick<SerializeOptions, 'feedUrl' | 'baseUrl'>,
  options: Pick<FeedOptions, 'feedUrl'>,
): string | undefined {
  return opts.feedUrl || absolutize(options.feedUrl, opts.baseUrl)
}

/** Whether the string is an absolute http(s) URL. */
export function isUrl(s: string): boolean {
  return /^https?:\/\//i.test(s)
}

/** Whether the string starts with an IRI scheme (RFC 3987); this intentionally checks no further. */
export function hasIriScheme(s: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(s)
}
