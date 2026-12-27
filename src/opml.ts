import type { Context } from 'hono'
import type { ServeFeedOptions, XmlVersion } from './types'
import { assertValidDate, rfc822 } from './utils/date'
import { OPML_MIME_TYPE } from './utils/mime'
import { assertNonNegativeInteger } from './utils/number'
import { DEFAULT_CACHE_CONTROL, extraHeaders, respond } from './utils/respond'
import { absolutize, assertBaseUrl } from './utils/url'
import {
  type Attrs,
  assertXmlName,
  el,
  type Node,
  tag,
  validateCustomNamespaces,
  xmlDocument,
} from './utils/xml'

/** One `<outline>` of an OPML document: a feed subscription, or a folder holding more outlines. */
export interface OpmlOutline {
  /** Display text. Required by OPML 2.0. */
  text: string
  /** Defaults to `'rss'` when `xmlUrl` is set; use `'atom'` or `'json'` for other formats, and `'link'` or `'include'` together with `url`. */
  type?: string
  /** URL of the feed itself. */
  xmlUrl?: string
  /** URL of the site the feed belongs to. */
  htmlUrl?: string
  /** Target of an outline with `type: 'link'` (a web page or an OPML file) or `type: 'include'` (an OPML file). */
  url?: string
  title?: string
  description?: string
  language?: string
  /** Slash-delimited category path, e.g. `'/News/Tech'`. */
  category?: string
  /** Version of the feed at `xmlUrl`, e.g. `'RSS2'`. */
  version?: string
  /** When the outline was created. */
  created?: Date
  /** Whether the outline is commented out. By default this applies to its `children` too. */
  isComment?: boolean
  /** Whether a breakpoint is set on the outline, for outlines that hold a script. */
  isBreakpoint?: boolean
  /**
   * More attributes, for data of a particular application. Values are escaped. OPML 2.0 asks for names in a namespace, so declare the prefix in `customNamespaces` of the document, unless the attributes belong to a `type` of your own. A name that has a field of its own throws.
   *
   * @example
   * customAttributes: { 'my:folderColor': 'blue' }
   */
  customAttributes?: Record<string, string | number | boolean | undefined>
  /** Nested outlines, which makes this one a folder. */
  children?: OpmlOutline[]
}

export interface OpmlInput {
  title?: string
  dateCreated?: Date
  dateModified?: Date
  ownerName?: string
  ownerEmail?: string
  /** URL identifying the owner, e.g. a profile page. */
  ownerId?: string
  /** URL of the documentation for the format of the file, e.g. `'https://2005.opml.org/spec2.html'`. */
  docs?: string
  /** Line numbers of the outlines to expand, for outliners. Each one is counted with the earlier ones already expanded. */
  expansionState?: number[]
  /** Line shown at the top of the window, counted with `expansionState` applied. */
  vertScrollState?: number
  /** Position of the top edge of the window, in pixels. This and the other edges can be negative, on a second monitor. */
  windowTop?: number
  /** Position of the left edge of the window, in pixels. */
  windowLeft?: number
  /** Position of the bottom edge of the window, in pixels. */
  windowBottom?: number
  /** Position of the right edge of the window, in pixels. */
  windowRight?: number
  /** `xmlns:*` declarations for the prefixes used in `customAttributes`, e.g. `{ 'xmlns:my': 'https://example.com/ns' }`. */
  customNamespaces?: Record<string, string>
  /** Top-level outlines. OPML 2.0 expects at least one, but an empty list is accepted, so that a user without subscriptions still gets a file. */
  outlines: OpmlOutline[]
}

export interface OpmlOptions {
  pretty?: boolean
  /** Base URL for absolutizing relative `xmlUrl` / `htmlUrl` / `url` / `ownerId`. */
  baseUrl?: string
  /** XML declaration version. Default '1.0'. */
  xmlVersion?: XmlVersion
  /** URL of a CSS file that browsers apply when someone opens the document, emitted as `<?xml-stylesheet?>` and resolved against `baseUrl`. */
  stylesheet?: string
}

const WINDOW_EDGES = ['windowTop', 'windowLeft', 'windowBottom', 'windowRight'] as const

function assertWindowState(input: OpmlInput): void {
  input.expansionState?.forEach((line, i) => {
    assertNonNegativeInteger(line, `OPML "expansionState[${i}]"`)
  })
  assertNonNegativeInteger(input.vertScrollState, 'OPML "vertScrollState"')
  for (const edge of WINDOW_EDGES) {
    if (input[edge] !== undefined && !Number.isInteger(input[edge])) {
      throw new TypeError(`hono-feed: OPML "${edge}" must be an integer`)
    }
  }
}

function assertCustomAttributes(
  attributes: Record<string, unknown>,
  builtIn: Attrs,
  prefixes: ReadonlySet<string>,
  where: string,
): void {
  for (const name of Object.keys(attributes)) {
    assertXmlName(name, 'attribute name')
    if (Object.hasOwn(builtIn, name)) {
      throw new TypeError(`hono-feed: OPML ${where} "${name}" has its own field`)
    }
    const [prefix, localName] = name.split(':')
    if (prefix === 'xmlns') {
      throw new TypeError(
        `hono-feed: OPML ${where} can't declare a namespace; use "customNamespaces"`,
      )
    }
    if (localName !== undefined && !prefixes.has(prefix)) {
      throw new TypeError(
        `hono-feed: OPML ${where} "${name}" needs "xmlns:${prefix}" in "customNamespaces"`,
      )
    }
  }
}

function assertOutlines(outlines: OpmlOutline[], path: string): void {
  outlines.forEach((outline, i) => {
    const where = `${path}[${i}]`
    if (typeof outline.text !== 'string' || outline.text.length === 0) {
      throw new TypeError(`hono-feed: OPML ${where} "text" is required`)
    }
    assertValidDate(outline.created, `OPML ${where} "created"`)
    if (outline.children) assertOutlines(outline.children, `${where}.children`)
  })
}

function outlineNode(
  outline: OpmlOutline,
  base: string | undefined,
  prefixes: ReadonlySet<string>,
  where: string,
): Node {
  const attrs: Attrs = {
    text: outline.text,
    type: outline.type ?? (outline.xmlUrl ? 'rss' : undefined),
    xmlUrl: absolutize(outline.xmlUrl, base),
    htmlUrl: absolutize(outline.htmlUrl, base),
    url: absolutize(outline.url, base),
    title: outline.title,
    description: outline.description,
    language: outline.language,
    category: outline.category,
    version: outline.version,
    created: outline.created && rfc822(outline.created),
    // Strings, because a `false` attribute value would be left out.
    isComment: outline.isComment?.toString(),
    isBreakpoint: outline.isBreakpoint?.toString(),
  }
  const { customAttributes = {} } = outline
  assertCustomAttributes(customAttributes, attrs, prefixes, `${where}.customAttributes`)
  for (const [name, value] of Object.entries(customAttributes)) attrs[name] = value?.toString()
  return el(
    'outline',
    attrs,
    outline.children?.map((child, i) =>
      outlineNode(child, base, prefixes, `${where}.children[${i}]`),
    ),
  )
}

/**
 * Serialize a list of feed subscriptions as an [OPML 2.0](http://opml.org/spec2.opml) document, the format feed readers use to import and export subscriptions.
 *
 * Throws `TypeError` when an outline has no `text`, when `dateCreated`, `dateModified` or the `created` of an outline is an invalid `Date`, when a line number or window edge isn't an integer, or when a name in `customAttributes` isn't usable.
 *
 * @example
 * ```ts
 * const opml = toOPML({
 *   title: 'My subscriptions',
 *   outlines: [
 *     { text: 'Example Blog', xmlUrl: 'https://example.com/feed.xml', htmlUrl: 'https://example.com/' },
 *     { text: 'Tech', children: [{ text: 'Another', type: 'atom', xmlUrl: 'https://a.example/atom' }] },
 *   ],
 * })
 * ```
 */
export function toOPML(input: OpmlInput, options: OpmlOptions = {}): string {
  assertValidDate(input.dateCreated, 'OPML "dateCreated"')
  assertValidDate(input.dateModified, 'OPML "dateModified"')
  assertWindowState(input)
  assertOutlines(input.outlines, 'outlines')
  const base = options.baseUrl
  assertBaseUrl(base)

  const head: Node[] = []
  if (input.title) head.push(tag('title', input.title))
  if (input.dateCreated) head.push(tag('dateCreated', rfc822(input.dateCreated)))
  if (input.dateModified) head.push(tag('dateModified', rfc822(input.dateModified)))
  if (input.ownerName) head.push(tag('ownerName', input.ownerName))
  if (input.ownerEmail) head.push(tag('ownerEmail', input.ownerEmail))
  if (input.ownerId) head.push(tag('ownerId', absolutize(input.ownerId, base)))
  if (input.docs) head.push(tag('docs', input.docs))
  if (input.expansionState?.length) {
    head.push(tag('expansionState', input.expansionState.join(',')))
  }
  for (const field of ['vertScrollState', ...WINDOW_EDGES] as const) {
    if (input[field] !== undefined) head.push(tag(field, String(input[field])))
  }

  const namespaces = validateCustomNamespaces(input.customNamespaces)
  // OPML 2.0 keeps its own elements out of any namespace, and a default one would pull them in.
  if (namespaces && 'xmlns' in namespaces) {
    throw new TypeError('hono-feed: OPML "customNamespaces" can only declare prefixes')
  }
  const prefixes = new Set(['xml', ...Object.keys(namespaces ?? {}).map((key) => key.slice(6))])
  const root = el('opml', { version: '2.0', ...namespaces }, [
    tag('head', head),
    tag(
      'body',
      input.outlines.map((outline, i) => outlineNode(outline, base, prefixes, `outlines[${i}]`)),
    ),
  ])
  return xmlDocument(root, {
    pretty: options.pretty,
    version: options.xmlVersion,
    stylesheet: absolutize(options.stylesheet, base),
  })
}

export type ServeOpmlOptions = OpmlOptions &
  Pick<ServeFeedOptions, 'cacheControl' | 'etag' | 'lastModified' | 'robots' | 'contentDisposition'>

/**
 * Turn an `OpmlInput` into a `Response` with the same caching behavior as `serveFeed`: `Cache-Control`, a weak `ETag`, `Last-Modified` from `dateModified`, `304` for conditional requests and an empty body for `HEAD`.
 *
 * `baseUrl` defaults to the request origin, so relative URLs in the outlines are made absolute.
 *
 * @example
 * ```ts
 * app.get('/subscriptions.opml', (c) => serveOpml(c, { title: 'My subscriptions', outlines }))
 * ```
 */
export function serveOpml(c: Context, input: OpmlInput, options: ServeOpmlOptions = {}): Response {
  const {
    cacheControl = DEFAULT_CACHE_CONTROL,
    etag = true,
    lastModified = true,
    baseUrl = new URL(c.req.url).origin,
    robots,
    contentDisposition,
    ...serializeOptions
  } = options
  const body = toOPML(input, { ...serializeOptions, baseUrl })
  return respond(c, body, {
    contentType: `${OPML_MIME_TYPE}; charset=utf-8`,
    cacheControl,
    etag,
    updated: lastModified ? input.dateModified : undefined,
    extraHeaders: extraHeaders({ robots, contentDisposition }),
  })
}
