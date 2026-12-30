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

// Elements whose content is text up to their own end tag.
const RAW_TEXT_ELEMENTS: ReadonlySet<string> = new Set([
  'script',
  'style',
  'title',
  'textarea',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
])

// Inside these a raw text element may be an ordinary one, and inside the first two CDATA sections exist.
const CONTEXT_CHANGING_ELEMENTS: ReadonlySet<string> = new Set(['svg', 'math', 'select'])

/** Index of the end tag of `tagName` at or after `from`, or -1. */
function indexOfEndTag(html: string, tagName: string, from: number): number {
  const endTag = new RegExp(`</${tagName}[\\s/>]`, 'gi')
  endTag.lastIndex = from
  return endTag.exec(html)?.index ?? -1
}

/** Index after the comment that starts at `from`, or `undefined` when it never ends. */
function commentEnd(html: string, from: number): number | undefined {
  // `<!-->` and `<!--->` are complete, empty comments.
  if (html.startsWith('>', from + 4)) return from + 5
  if (html.startsWith('->', from + 4)) return from + 6
  const close = /--!?>/g
  close.lastIndex = from + 4
  return close.test(html) ? close.lastIndex : undefined
}

/**
 * Every `src` / `href` / `poster` / `srcset` value in the start tags of an HTML fragment, in order. Comments and the content of elements such as `<script>` and `<textarea>` are stepped over, so markup written inside them is never seen.
 *
 * It has to split the text exactly as a browser does. If it took a quote for the end of a value where a browser doesn't, rewriting that value could turn harmless text into an attribute such as `onclick`. Where the split depends on something not tracked here (whether an `<svg>` is still open, whether scripting is on), it stops, and the rest is left as written.
 *
 * Reads each character a fixed number of times rather than matching tags with a regular expression, whose backtracking on unclosed tags took time cubic in the length of the content. A construct that never ends swallows the rest of the text, as it does in a browser, so there is nothing to go back to.
 */
function* urlAttributes(html: string): Generator<UrlAttribute> {
  let isContextKnown = true
  // With scripting on, everything up to this index is the text of a `<noscript>`.
  let noscriptEnd = -1
  let i = html.indexOf('<')
  while (i !== -1) {
    const attributes: UrlAttribute[] = []
    let end: number | undefined

    if (html.startsWith('<!--', i)) {
      end = commentEnd(html, i)
    } else if (/^<\/?[a-z]/i.test(html.slice(i, i + 3))) {
      const isEndTag = html[i + 1] === '/'
      const nameStart = isEndTag ? i + 2 : i + 1
      const nameEnd = indexOfAny(html, `${HTML_WHITESPACE}/>`, nameStart)
      const tagName = html.slice(nameStart, nameEnd).toLowerCase()
      end = readAttributes(html, nameEnd, attributes)
      if (end === undefined) return

      if (isEndTag) {
        attributes.length = 0
      } else if (tagName === 'plaintext') {
        return
      } else if (RAW_TEXT_ELEMENTS.has(tagName)) {
        const textEnd = indexOfEndTag(html, tagName, end)
        if (textEnd === -1) return
        const text = html.slice(end, textEnd)
        if (!isContextKnown && text.includes('<')) return
        // `<!--<script>` inside a script makes a browser skip the next `</script>`.
        const commentStart = tagName === 'script' ? text.indexOf('<!--') : -1
        if (commentStart !== -1 && /<script/i.test(text.slice(commentStart))) return
        end = textEnd
      } else if (CONTEXT_CHANGING_ELEMENTS.has(tagName)) {
        isContextKnown = false
      } else if (tagName === 'noscript' && noscriptEnd < i) {
        noscriptEnd = indexOfEndTag(html, tagName, end)
        if (noscriptEnd === -1) noscriptEnd = html.length
      }
    } else if (/^<[!?/]/.test(html.slice(i, i + 2))) {
      // Anything else that starts like this is a comment up to the next ">", even `<![CDATA[`, unless it is inside an `<svg>` or a `<math>`.
      const close = html.indexOf('>', i + 2)
      if (close === -1) return
      end = close + 1
      if (!isContextKnown && html.startsWith('<![CDATA[', i)) {
        const sectionEnd = html.indexOf(']]>', i + 9)
        if (sectionEnd === -1 || html.slice(end, sectionEnd).includes('<')) return
        end = sectionEnd + 3
      }
    } else {
      end = i + 1
    }

    if (end === undefined || (i < noscriptEnd && end > noscriptEnd)) return
    yield* attributes
    i = html.indexOf('<', end)
  }
}

/** Collect the URL attributes of the tag whose name ends at `from`. Returns the index after its `>`, or `undefined` when the tag never ends. */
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

// Only "&amp;" and "&AMP;" are decoded and re-encoded; a value with any other entity is too ambiguous to rewrite safely, so it's skipped.
function rewriteValue(raw: string, attribute: string, base: string): string | undefined {
  if (/&(?!(?:amp|AMP);)[#\w]+;/.test(raw)) return undefined
  const value = raw.replace(/&(amp|AMP);/g, '&')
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
