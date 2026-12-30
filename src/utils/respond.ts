import type { Context } from 'hono'
import type { CacheControlDirectives, ContentDispositionOptions } from '../types'
import { serializeCacheControl } from './cache-control'
import { parseHttpDate } from './date'
import { resolveEtag } from './etag'
import { hasControlCharacter } from './header-value'
import { isLanguageTag } from './language-tag'
import { extValue } from './rfc8187'

const ENCODER = new TextEncoder()

export const DEFAULT_CACHE_CONTROL = 'public, max-age=3600'

function assertHeaderSafe(name: string, value: string): void {
  if (hasControlCharacter(value)) {
    throw new TypeError(`hono-feed: ${name} must not contain control characters`)
  }
}

/** `Content-Language` value for the `contentLanguage` option: a language tag or a comma-separated list of them. */
function contentLanguageValue(value: string): string {
  assertHeaderSafe('contentLanguage', value)
  const tags = value.split(',').map((tag) => tag.trim())
  if (tags.some((tag) => !isLanguageTag(tag))) {
    throw new TypeError('hono-feed: contentLanguage must be a language tag or a list of them')
  }
  return tags.join(', ')
}

/**
 * `Content-Language` value derived from the feed's own `language`. Unlike the `contentLanguage` option, an invalid tag such as `en_US` gives no header instead of throwing: the feed never asked for one.
 */
export function feedContentLanguage(language: string | undefined): string | undefined {
  return language !== undefined && isLanguageTag(language) ? language : undefined
}

/** `Content-Disposition` value; a non-ASCII name gets an ASCII fallback plus an RFC 8187 `filename*`. */
export function contentDispositionValue(value: string | ContentDispositionOptions): string {
  if (typeof value === 'string') {
    assertHeaderSafe('contentDisposition', value)
    return value
  }
  assertHeaderSafe('contentDisposition filename', value.filename)
  const type = value.type ?? 'inline'
  const fallback = value.filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '\\$&')
  const parts = [type, `filename="${fallback}"`]
  if (/[^\x20-\x7e]/.test(value.filename)) parts.push(`filename*=${extValue(value.filename)}`)
  return parts.join('; ')
}

/** Headers contributed by the `robots`, `contentDisposition` and `contentLanguage` serve options. */
export function extraHeaders(options: {
  robots?: string
  contentDisposition?: string | ContentDispositionOptions
  contentLanguage?: string | false
}): Record<string, string> {
  const headers: Record<string, string> = {}
  if (options.robots) {
    assertHeaderSafe('robots', options.robots)
    headers['X-Robots-Tag'] = options.robots
  }
  if (options.contentDisposition) {
    headers['Content-Disposition'] = contentDispositionValue(options.contentDisposition)
  }
  if (typeof options.contentLanguage === 'string') {
    headers['Content-Language'] = contentLanguageValue(options.contentLanguage)
  }
  return headers
}

export function cacheControlValue(
  cacheControl: string | CacheControlDirectives | false,
): string | undefined {
  if (cacheControl === false) return undefined
  return typeof cacheControl === 'string' ? cacheControl : serializeCacheControl(cacheControl)
}

// RFC 9110 §13.1.2/§13.1.3: conditional request headers only govern GET/HEAD requests.
export function isConditionalMethod(c: Context): boolean {
  return c.req.method === 'GET' || c.req.method === 'HEAD'
}

// An entity-tag per RFC 9110 §8.8.3: `[ "W/" ] DQUOTE *etagc DQUOTE`. `etagc` legally includes a comma, so a list of tags must be tokenized by matching whole quoted tags — splitting on "," would break on a tag that itself contains one.
const ENTITY_TAG = /(?:W\/)?"[^"]*"/g

// Weak comparison for If-None-Match (ignore the W/ prefix; a bare `*` always matches).
export function etagMatches(headerValue: string, etag: string): boolean {
  if (headerValue.trim() === '*') return true
  const target = etag.replace(/^W\//, '')
  for (const tag of headerValue.match(ENTITY_TAG) ?? []) {
    if (tag.replace(/^W\//, '') === target) return true
  }
  return false
}

function isNotModified(
  c: Context,
  etagValue: string | undefined,
  updatedDate: Date | undefined,
): boolean {
  if (!isConditionalMethod(c)) return false

  const inm = c.req.header('if-none-match')
  // RFC 9110 §13.1.3: a recipient MUST ignore If-Modified-Since when the request contains If-None-Match — even if there's no ETag on our side to compare it against.
  if (inm !== undefined) return etagValue !== undefined && etagMatches(inm, etagValue)

  if (updatedDate) {
    const ims = c.req.header('if-modified-since')
    if (ims) {
      const since = parseHttpDate(ims)
      if (since !== undefined) return Math.floor(updatedDate.getTime() / 1000) <= since / 1000
    }
  }
  return false
}

// RFC 9110 §15.4.5: a 304 SHOULD NOT carry representation metadata beyond what helps a cache update its stored response. Last-Modified does that only when there's no ETag to go by.
const NOT_MODIFIED_OMITTED: ReadonlySet<string> = new Set(['Content-Type', 'Content-Disposition'])

// Headers that hold a list, to which a middleware or the route may already have added its own values.
const LIST_HEADERS = ['Vary', 'Link']

// Split a `Link` value into its link-values; commas inside `<…>` or a quoted parameter don't separate them (RFC 8288 §3).
function splitLinkValues(value: string): string[] {
  const parts: string[] = []
  let current = ''
  let inTarget = false
  let inQuotes = false
  for (const char of value) {
    if (char === '"' && !inTarget) inQuotes = !inQuotes
    else if (char === '<' && !inQuotes) inTarget = true
    else if (char === '>' && !inQuotes) inTarget = false
    if (char === ',' && !inTarget && !inQuotes) {
      parts.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

/** A list header with repeated values dropped, keeping the first of each, so `Vary: Accept` set by a middleware isn't repeated by ours. Field names in `Vary` compare case-insensitively (RFC 9110 §5.1), and `Vary: *` already covers everything, so it stands alone. */
function dedupeListValue(name: string, value: string): string {
  const parts =
    name === 'Vary' ? value.split(',').map((field) => field.trim()) : splitLinkValues(value)
  if (name === 'Vary' && parts.includes('*')) return '*'
  const seen = new Set<string>()
  return parts
    .filter((part) => {
      const key = name === 'Vary' ? part.toLowerCase() : part
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .join(', ')
}

/** Build a response with `send`, adding `Vary` and `Link` to the values already on the context instead of replacing them. */
function sendWithHeaders(
  c: Context,
  headers: Record<string, string>,
  send: (headers: Record<string, string>) => Response,
): Response {
  const isList = ([name]: [string, string]) => LIST_HEADERS.includes(name)
  const entries = Object.entries(headers)
  const lists = entries.filter(isList)
  for (const [name, value] of lists) c.header(name, value, { append: true })

  const res = send(Object.fromEntries(entries.filter((entry) => !isList(entry))))
  // Before v4.8, Hono let a header set directly on `c.res`, as its own `cors` did with `Vary`, replace the one just added. It does so again when it takes over this response, so the value has to go on both.
  for (const [name, value] of lists) {
    if (`, ${res.headers.get(name)}, `.includes(`, ${value}, `)) continue
    res.headers.append(name, value)
    c.res.headers.append(name, value)
  }
  // Whatever was already on the context is only visible merged into `res` now: before v4.8 a `c.header` value isn't on `c.res` yet, and reading `c.res` before `send` would create its default 404 response and leak its `Content-Type` into a 304. Drop any repeats the append created, on both responses for the takeover above.
  for (const [name] of lists) {
    const current = res.headers.get(name)
    if (!current) continue
    const deduped = dedupeListValue(name, current)
    if (deduped === current) continue
    res.headers.set(name, deduped)
    c.res.headers.set(name, deduped)
  }
  return res
}

/** A 304 with the given 200 headers, minus the representation metadata a 304 should leave off. */
export function notModified(c: Context, headers: Record<string, string>): Response {
  const kept = Object.entries(headers).filter(
    ([name]) =>
      !NOT_MODIFIED_OMITTED.has(name) && !(name === 'Last-Modified' && headers.ETag !== undefined),
  )
  return sendWithHeaders(c, Object.fromEntries(kept), (rest) => c.body(null, 304, rest))
}

export interface RespondOptions {
  contentType: string
  cacheControl: string | CacheControlDirectives | false
  etag: boolean | ((body: string) => string)
  /** A tag already known (from `etagFrom`): used as-is instead of hashing the body. */
  etagValue?: string
  /** Source of `Last-Modified` and `If-Modified-Since` handling; none when undefined. */
  updated?: Date
  /** Set `Vary: Accept` (the format was negotiated). */
  vary?: boolean
  /** A ready `Link` header value. */
  link?: string
  /** A ready `Content-Language` header value. */
  contentLanguage?: string
  /** Additional ready headers (see `extraHeaders`). */
  extraHeaders?: Record<string, string>
}

// RFC 9110 §8.8.2.1: Last-Modified must not be later than the response itself. A scheduled item can put the feed's latest date in the future, so the current time stands in for it.
function notInFuture(date: Date): Date {
  return new Date(Math.min(date.getTime(), Date.now()))
}

/** Build the final 200 or 304 for a serialized body: caching headers, conditional requests and HEAD. */
export function respond(c: Context, body: string, options: RespondOptions): Response {
  const headers: Record<string, string> = { 'Content-Type': options.contentType }
  const cacheControl = cacheControlValue(options.cacheControl)
  if (cacheControl) headers['Cache-Control'] = cacheControl
  if (options.vary) headers.Vary = 'Accept'
  if (options.link) headers.Link = options.link
  if (options.contentLanguage) headers['Content-Language'] = options.contentLanguage
  Object.assign(headers, options.extraHeaders)

  // etagFrom already gave us the canonical tag; don't also hash the body.
  const etagValue =
    options.etagValue ??
    (options.etag
      ? resolveEtag(body, typeof options.etag === 'function' ? options.etag : undefined)
      : undefined)
  if (etagValue !== undefined) headers.ETag = etagValue

  const updated = options.updated && notInFuture(options.updated)
  if (updated) headers['Last-Modified'] = updated.toUTCString()

  if (isNotModified(c, etagValue, updated)) return notModified(c, headers)

  const bytes = ENCODER.encode(body)
  headers['Content-Length'] = String(bytes.length)

  return sendWithHeaders(c, headers, (rest) =>
    c.req.method === 'HEAD' ? c.body(null, 200, rest) : c.body(bytes, 200, rest),
  )
}
