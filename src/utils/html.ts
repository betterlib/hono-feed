import { hasIriScheme } from './url'

const URL_ATTRIBUTES: ReadonlySet<string> = new Set(['src', 'href', 'poster', 'srcset'])
// Split the way browsers do: a URL runs to the next whitespace, so a comma inside it (a data URL, a CDN's `w_100,h_50`) belongs to the URL. Only trailing commas end the candidate.
const SRCSET_CANDIDATE = /([^\s,](?:\S*[^\s,])?)(,+|[^,]*)/g

const HTML_WHITESPACE = ' \t\n\f\r'

/** A URL-bearing attribute of a start tag. `start`/`end` span the value in the source, quotes included. */
interface UrlAttribute {
  name: string
  value: string
  start: number
  end: number
}

/** Index of the first character at or after `from` that is in `stops`, or the end of the text. */
function indexOfAny(html: string, stops: string, from: number): number {
  let i = from
  while (i < html.length && !stops.includes(html[i])) i++
  return i
}

/** Index of the first character at or after `from` that is not in `skipped`, or the end of the text. */
function skipAny(html: string, skipped: string, from: number): number {
  let i = from
  while (i < html.length && skipped.includes(html[i])) i++
  return i
}

/**
 * Every `src` / `href` / `poster` / `srcset` value in the start tags of an HTML fragment, in order. Comments, CDATA and `<script>` / `<style>` elements are stepped over, so markup written inside them is never seen.
 *
 * Reads each character a fixed number of times rather than matching tags with a regular expression, whose backtracking on unclosed tags took time cubic in the length of the content. A construct that never ends swallows the rest of the text, as it does in a browser, so there is nothing to go back to.
 */
function* urlAttributes(html: string): Generator<UrlAttribute> {
  let i = html.indexOf('<')
  while (i !== -1) {
    if (html.startsWith('<!--', i)) {
      // From the second dash of the opener: `<!-->` is a complete, empty comment.
      const close = html.indexOf('-->', i + 2)
      if (close === -1) return
      i = html.indexOf('<', close + 3)
    } else if (html.startsWith('<![CDATA[', i)) {
      const close = html.indexOf(']]>', i + 9)
      if (close === -1) return
      i = html.indexOf('<', close + 3)
    } else if (/[a-z]/i.test(html[i + 1] ?? '')) {
      const nameEnd = indexOfAny(html, `${HTML_WHITESPACE}/>`, i + 1)
      const tagName = html.slice(i + 1, nameEnd).toLowerCase()
      const isRawText = tagName === 'script' || tagName === 'style'

      const attributes: UrlAttribute[] = []
      const tagEnd = readAttributes(html, nameEnd, attributes)
      if (tagEnd === undefined) return
      if (isRawText) {
        const closeTag = new RegExp(`</${tagName}[\\s/>]`, 'gi')
        closeTag.lastIndex = tagEnd
        if (!closeTag.test(html)) return
        i = html.indexOf('<', closeTag.lastIndex)
      } else {
        yield* attributes
        i = html.indexOf('<', tagEnd)
      }
    } else {
      i = html.indexOf('<', i + 1)
    }
  }
}

/** Collect the URL attributes of the start tag whose name ends at `from`. Returns the index after its `>`, or `undefined` when the tag never ends. */
function readAttributes(html: string, from: number, found: UrlAttribute[]): number | undefined {
  let i = from
  while (true) {
    i = skipAny(html, `${HTML_WHITESPACE}/`, i)
    if (i >= html.length) return undefined
    if (html[i] === '>') return i + 1

    // A name takes at least one character, even a stray "=", so the loop always moves on.
    const nameEnd = indexOfAny(html, `${HTML_WHITESPACE}/>=`, i + 1)
    const name = html.slice(i, nameEnd).toLowerCase()
    i = skipAny(html, HTML_WHITESPACE, nameEnd)
    if (html[i] !== '=') continue

    const start = skipAny(html, HTML_WHITESPACE, i + 1)
    const quote = html[start]
    let value: string
    if (quote === '"' || quote === "'") {
      const close = html.indexOf(quote, start + 1)
      if (close === -1) return undefined
      value = html.slice(start + 1, close)
      i = close + 1
    } else {
      i = indexOfAny(html, `${HTML_WHITESPACE}>`, start)
      value = html.slice(start, i)
    }
    if (URL_ATTRIBUTES.has(name)) found.push({ name, value, start, end: i })
  }
}

/** Resolve one attribute value, or return `undefined` to leave it alone. */
function resolveUrl(value: string, base: string): string | undefined {
  const trimmed = value.trim()
  // A fragment, an empty value, or anything with its own scheme (https:, mailto:, data:, …) needs no base.
  if (!trimmed || trimmed.startsWith('#') || hasIriScheme(trimmed)) return undefined
  try {
    return new URL(trimmed, base).href
  } catch {
    return undefined
  }
}

// Only "&amp;" is decoded and re-encoded; a value with any other entity is too ambiguous to rewrite safely, so it's skipped.
function rewriteValue(raw: string, attribute: string, base: string): string | undefined {
  if (/&(?!amp;)[#\w]+;/.test(raw)) return undefined
  const value = raw.replace(/&amp;/g, '&')
  let resolved: string
  if (attribute === 'srcset') {
    let changed = false
    resolved = value.replace(SRCSET_CANDIDATE, (candidate, url: string, rest: string) => {
      const absolute = resolveUrl(url, base)
      if (absolute === undefined) return candidate
      changed = true
      return `${absolute}${rest}`
    })
    if (!changed) return undefined
  } else {
    const absolute = resolveUrl(value, base)
    if (absolute === undefined) return undefined
    resolved = absolute
  }
  return resolved.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

/** Each URL in the `src` / `href` / `poster` / `srcset` attributes of an HTML fragment's start tags, as written (entities not decoded). A `srcset` contributes one URL per candidate. */
export function attributeUrls(html: string): string[] {
  const found: string[] = []
  for (const { name, value } of urlAttributes(html)) {
    if (name === 'srcset') {
      for (const [, url] of value.matchAll(SRCSET_CANDIDATE)) found.push(url)
    } else {
      found.push(value.trim())
    }
  }
  return found
}

/**
 * Rewrite relative `src` / `href` / `poster` / `srcset` attribute values in an HTML fragment to absolute URLs against `base`. Deliberately conservative: only attribute values inside start tags are touched — never text, comments, CDATA, or `<script>` / `<style>` bodies — and anything already absolute, a fragment, or carrying an unusual entity is left exactly as written.
 */
export function absolutizeHtml(html: string, base: string): string {
  let out = ''
  let copied = 0
  for (const { name, value, start, end } of urlAttributes(html)) {
    const rewritten = rewriteValue(value, name, base)
    if (rewritten === undefined) continue
    out += `${html.slice(copied, start)}"${rewritten}"`
    copied = end
  }
  return out + html.slice(copied)
}
