import type { Author, Category, Enclosure } from '../../types'
import { toList } from '../../utils/list'
import { absolutize, hasIriScheme } from '../../utils/url'
import { el, type Node, tag } from '../../utils/xml'

/** Resolve a relative IRI without rewriting an existing absolute identifier. */
function resolveAtomIri(value: string | undefined, base: string | undefined): string | undefined {
  return value && hasIriScheme(value) ? value : absolutize(value, base)
}

/**
 * Atom 0.3 and 1.0 share the same person-construct shape for both `<author>` (RFC 4287 §4.2.1) and `<contributor>` (§4.2.3); only the URL element's name (and the element itself) differs.
 */
function atomAuthorEl(
  a: Author,
  urlTag: 'uri' | 'url',
  base: string | undefined,
  elementName: 'author' | 'contributor' = 'author',
): Node {
  const ch: Node[] = [tag('name', a.name)]
  if (a.email) ch.push(tag('email', a.email))
  if (a.url) ch.push(tag(urlTag, resolveAtomIri(a.url, base)))
  return tag(elementName, ch)
}

/** `<author>` elements, then `<contributor>` elements when given. */
export function atomPeople(
  authors: Author | Author[] | undefined,
  contributors: Author[] | undefined,
  urlTag: 'uri' | 'url',
  base: string | undefined,
): Node[] {
  return [
    ...toList(authors).map((a) => atomAuthorEl(a, urlTag, base)),
    ...(contributors ?? []).map((c) => atomAuthorEl(c, urlTag, base, 'contributor')),
  ]
}

// A tag, or a character reference.
const HTML_MARKUP = /<\/?[a-z][^<>]*>|&(?:#\w+|\w+);/i

/**
 * `<summary>` for an item's `description`. RSS readers show that field as HTML, but an Atom text construct without a `type` is plain text (RFC 4287 §3.1.1), so a reader would print the tags. `htmlAttrs` is how the Atom version marks HTML; it is left out when there is no markup to mark.
 */
export function atomSummary(
  description: string | undefined,
  htmlAttrs: Record<string, string>,
): Node[] {
  if (!description) return []
  return [el('summary', HTML_MARKUP.test(description) ? htmlAttrs : undefined, description)]
}

/** One `<category>` per entry (RFC 4287 §4.2.2). */
export function atomCategories(
  categories: Category[] | undefined,
  base: string | undefined,
): Node[] {
  return (categories ?? []).map((cat) =>
    el('category', { term: cat.term, scheme: resolveAtomIri(cat.scheme, base), label: cat.label }),
  )
}

/**
 * One `<link rel="enclosure">` per enclosure (RFC 4287 §4.2.7.2); 0.3's link draft defines it the same way. Unlike RSS, Atom limits only `rel="alternate"` links, so every enclosure is kept.
 */
export function atomEnclosureLinks(
  enclosures: Enclosure | Enclosure[] | undefined,
  base: string | undefined,
): Node[] {
  return toList(enclosures).map((enclosure) =>
    el('link', {
      rel: 'enclosure',
      href: absolutize(enclosure.url, base),
      type: enclosure.type,
      length: enclosure.length,
      title: enclosure.title,
    }),
  )
}
