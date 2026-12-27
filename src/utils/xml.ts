// Minimal XML builder: build a node tree, then serialize with optional pretty-printing. Text nodes are auto-escaped; `cdataNode()` wraps a value in CDATA instead.

import type { XmlElementSpec } from '../types'

export type AttrValue = string | number | boolean | null | undefined

export type Attrs = Record<string, AttrValue>

export type Node = string | CdataNode | ElNode

export interface CdataNode {
  kind: 'cdata'
  value: string
}

export interface ElNode {
  kind: 'el'
  name: string
  attrs?: Attrs
  children?: Node[]
}

// Characters forbidden in XML 1.0: the C0 controls except tab/LF/CR (\u0009 \u000A \u000D), the noncharacters \uFFFE/\uFFFF, and unpaired surrogates. None has an escaped form — not even a character reference — so the only valid output is to remove them. No `u` flag, so the surrogate alternatives match individual UTF-16 code units.
const INVALID_XML_CHARS =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: matching these chars is the intent
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

/** Drop characters that cannot legally appear anywhere in an XML 1.0 document. */
export function stripInvalidXmlChars(s: string): string {
  return s.replace(INVALID_XML_CHARS, '')
}

// A literal CR (or the CR half of a CRLF pair) is normalized to LF on parse (XML 1.0 §2.11 — end-of-line handling applies uniformly, text content included), so it's emitted as a numeric reference to survive round-trip; tab/LF need no such escaping in text content.
const TEXT_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '\r': '&#xD;',
}

/** Escape `& < >` (plus CR, so it survives §2.11 normalization) for text nodes, after dropping characters invalid in XML. */
export function escapeText(s: string): string {
  return stripInvalidXmlChars(s).replace(/[&<>\r]/g, (ch) => TEXT_ESCAPES[ch])
}

// Attribute-value normalization (XML 1.0 §3.3.3) additionally flattens any literal tab/LF to a space — on top of §2.11's CR handling above — so attribute values need tab/LF as numeric references too, beyond what escapeText requires for text content.
const ATTR_ESCAPES: Record<string, string> = {
  ...TEXT_ESCAPES,
  '"': '&quot;',
  "'": '&apos;',
  '\t': '&#x9;',
  '\n': '&#xA;',
}

/** Escape an attribute value: `& < > " '` plus tab/LF/CR as numeric references. */
export function escapeAttr(s: string): string {
  return stripInvalidXmlChars(s).replace(/[&<>"'\t\n\r]/g, (ch) => ATTR_ESCAPES[ch])
}

/**
 * Wrap in CDATA, splitting any `]]>` so the section cannot be broken. Characters invalid in XML are dropped first — CDATA changes how `& < >` are read, but cannot legalize them.
 */
export function cdata(s: string): string {
  return `<![CDATA[${stripInvalidXmlChars(s).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`
}

// Keep CDATA content unwrapped until the XML version is known.
export function cdataNode(value: string): CdataNode {
  return { kind: 'cdata', value }
}

export function el(name: string, attrs?: Attrs, children?: Node[] | Node): ElNode {
  const ch = children === undefined ? undefined : Array.isArray(children) ? children : [children]
  return { kind: 'el', name, attrs, children: ch }
}

/** An element with no attributes: `el(name, undefined, children)`. */
export function tag(name: string, children?: Node[] | Node): ElNode {
  return el(name, undefined, children)
}

// A pragmatic ASCII subset of the XML `Name` production, with one optional namespace-prefix colon. Names are structural and never escaped by `el()`, so `<`/`>`/whitespace must be rejected.
const XML_NAME = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?$/
// A pragmatic ASCII subset of XML `NCName` (no colon): a namespace prefix cannot itself contain `:`.
const XML_NCNAME = /^[A-Za-z_][\w.-]*$/
const XML_RESERVED_URI = 'http://www.w3.org/XML/1998/namespace'
const XMLNS_RESERVED_URI = 'http://www.w3.org/2000/xmlns/'

/** Throw a `TypeError` unless `name` can be used as is for an element or attribute. */
export function assertXmlName(name: string, what: string): void {
  if (!XML_NAME.test(name)) {
    throw new TypeError(`hono-feed: invalid XML ${what}: ${JSON.stringify(name)}`)
  }
}

/**
 * Validate `customNamespaces` entries before spreading them onto a root element. Keys must be `'xmlns'` or `'xmlns:<NCName>'` (respecting the reserved `xml`/`xmlns` prefix rules of Namespaces in XML 1.0 §3), and values must be non-empty strings.
 */
export function validateCustomNamespaces(
  namespaces?: Record<string, string>,
): Record<string, string> | undefined {
  if (!namespaces) return undefined
  for (const [key, value] of Object.entries(namespaces)) {
    if (key !== 'xmlns') {
      if (!key.startsWith('xmlns:')) {
        throw new TypeError(
          `hono-feed: invalid customNamespaces key ${JSON.stringify(key)} — expected "xmlns" or "xmlns:<prefix>"`,
        )
      }
      const prefix = key.slice(6)
      if (!XML_NCNAME.test(prefix)) {
        throw new TypeError(`hono-feed: invalid customNamespaces prefix in ${JSON.stringify(key)}`)
      }
      if (prefix === 'xmlns') {
        throw new TypeError(
          'hono-feed: customNamespaces must not declare the reserved "xmlns" prefix',
        )
      }
    }

    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new TypeError(
        `hono-feed: customNamespaces[${JSON.stringify(key)}] must be a non-empty namespace URI`,
      )
    }

    if (key === 'xmlns:xml' && value !== XML_RESERVED_URI) {
      throw new TypeError(
        `hono-feed: customNamespaces["xmlns:xml"] may only bind to ${XML_RESERVED_URI}`,
      )
    }
    if (key !== 'xmlns:xml' && (value === XML_RESERVED_URI || value === XMLNS_RESERVED_URI)) {
      throw new TypeError(
        `hono-feed: customNamespaces[${JSON.stringify(key)}] must not bind to reserved namespace URI ${value}`,
      )
    }
  }
  return namespaces
}

/**
 * Convert a JSON-shaped `XmlElementSpec` (the `customXml` escape hatch) into a `Node`. Element and attribute names are validated because, unlike values, they are never escaped and an invalid one would inject raw markup.
 */
export function specToNode(spec: XmlElementSpec): Node {
  assertXmlName(spec.name, 'element name')
  for (const key of Object.keys(spec.attrs ?? {})) assertXmlName(key, 'attribute name')

  if (spec.children?.length) {
    return el(spec.name, spec.attrs, spec.children.map(specToNode))
  }
  return el(spec.name, spec.attrs, spec.text)
}

// XML 1.1 RestrictedChar includes these C1 controls, but not NEL (U+0085).
function cleanValue(value: string, xml11: boolean): string {
  return xml11 ? value.replace(/[\u007F-\u0084\u0086-\u009F]/g, '') : value
}

function renderAttrs(attrs: Attrs | undefined, xml11: boolean): string {
  if (!attrs) return ''
  let out = ''
  for (const [k, v] of Object.entries(attrs)) {
    // `false` (like `null`/`undefined`) omits the attribute; `true` still needs a value — XML 1.0 has no valueless/boolean attribute syntax — so it falls through to `String(v)`.
    if (v === undefined || v === null || v === false) continue
    out += ` ${k}="${escapeAttr(cleanValue(String(v), xml11))}"`
  }
  return out
}

// depth < 0 renders compact (no newlines/indentation).
function render(node: Node, depth: number, xml11: boolean): string {
  if (typeof node === 'string') return escapeText(cleanValue(node, xml11))
  if (node.kind === 'cdata') return cdata(cleanValue(node.value, xml11))

  const pretty = depth >= 0
  const pad = pretty ? '  '.repeat(depth) : ''
  const open = `<${node.name}${renderAttrs(node.attrs, xml11)}`
  const children = node.children

  if (!children || children.length === 0) return `${pad}${open}/>`

  // Keep a single text/CDATA child on the same line (leaf element).
  const inlineOnly =
    children.length === 1 && (typeof children[0] === 'string' || children[0].kind !== 'el')

  if (!pretty || inlineOnly) {
    const inner = children.map((c) => render(c, -1, xml11)).join('')
    return `${pad}${open}>${inner}</${node.name}>`
  }

  const inner = children.map((c) => render(c, depth + 1, xml11)).join('\n')
  return `${pad}${open}>\n${inner}\n${pad}</${node.name}>`
}

export interface DocumentOptions {
  pretty?: boolean
  /** XML declaration version. Default '1.0'. */
  version?: string
  /** URL of a CSS file for browsers. */
  stylesheet?: string
}

/** Serialize a root node into a full document with the XML declaration. */
export function xmlDocument(root: Node, opts: DocumentOptions = {}): string {
  const xml11 = opts.version === '1.1'
  const parts = [`<?xml version="${opts.version ?? '1.0'}" encoding="utf-8"?>`]
  if (opts.stylesheet) {
    // Escaping ">" also keeps a "?>" in the URL from ending the instruction.
    const attrs = renderAttrs({ type: 'text/css', href: opts.stylesheet }, xml11)
    parts.push(`<?xml-stylesheet${attrs}?>`)
  }
  parts.push(render(root, opts.pretty ? 0 : -1, xml11))
  return parts.join(opts.pretty ? '\n' : '')
}
