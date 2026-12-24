import * as fc from 'fast-check'
import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'
import { describe, expect, it } from 'vitest'
import { absolutizeHtml, attributeUrls } from './html'

type Node = DefaultTreeAdapterTypes.Node

const BASE = 'https://example.com/blog/'
const URL_ATTRIBUTES = new Set(['src', 'href', 'poster', 'srcset'])

/** The tree a browser builds, one line per node, with the values `absolutizeHtml` may change left out. */
function outline(html: string, scriptingEnabled: boolean): string[] {
  const lines: string[] = []
  const visit = (node: Node, depth: number) => {
    const attrs = 'attrs' in node ? node.attrs : []
    const shown = attrs.map(({ name, value }) =>
      URL_ATTRIBUTES.has(name) ? name : { name, value },
    )
    // With scripting on, a <noscript> holds the source text of its content, where URLs are rewritten too.
    const isRewrittenText =
      scriptingEnabled && 'parentNode' in node && node.parentNode?.nodeName === 'noscript'
    const text = 'value' in node ? node.value : 'data' in node ? node.data : ''
    lines.push(`${depth} ${node.nodeName} ${JSON.stringify([shown, isRewrittenText ? '' : text])}`)
    if ('content' in node) visit(node.content, depth + 1)
    if ('childNodes' in node) for (const child of node.childNodes) visit(child, depth + 1)
  }
  visit(parseFragment(html, { scriptingEnabled }), 0)
  return lines
}

const ELEMENTS = [
  'a img p b table select option template svg math foreignObject mtext desc',
  'script style title textarea xmp iframe noembed noframes noscript plaintext',
].flatMap((names) => names.split(' '))

const element = fc.constantFrom(...ELEMENTS)
// Pieces that open or close something, so that random strings of them end up in every state of an HTML tokenizer.
const piece = fc.oneof(
  {
    weight: 3,
    arbitrary: fc.constantFrom('"', "'", '`', '>', '<', '=', '/', '\\', ' ', '\n', 'x'),
  },
  fc.constantFrom(
    '<!--',
    '-->',
    '--!>',
    '--',
    '<![CDATA[',
    ']]>',
    '<?',
    '<!x',
    '</',
    '&amp;',
    '&quot;',
  ),
  fc.constantFrom(" href='/a' onclick='x'", ' href=/a onclick=x ', '\\onclick=x', '/on\nclick=x'),
  element.map((name) => `</${name}>`),
  element.map((name) => `<${name}>`),
)
const attribute = fc
  .tuple(
    fc.constantFrom('href', 'src', 'srcset', 'poster', 'title', 'x'),
    fc.constantFrom('"', "'", ''),
    fc.array(piece, { maxLength: 5 }),
  )
  .map(([name, quote, value]) => `${name}=${quote}${value.join('')}${quote}`)
const startTag = fc
  .tuple(element, fc.array(attribute, { maxLength: 3 }), fc.constantFrom('', '/'))
  .map(([name, attributes, slash]) => `<${[name, ...attributes].join(' ')}${slash}>`)
const fragment = fc
  .array(fc.oneof(startTag, piece), { minLength: 1, maxLength: 10 })
  .map((parts) => parts.join(''))

// Rare in random fragments. In each one, a quote or an end tag means something else to a scanner that misses the named rule.
const TRICKY_FRAGMENTS = [
  // `<!--<script` keeps the script open past the next `</script>`.
  `<script><!--<script></script><a href='/x'></script>`,
  `<script><!--<SCRIPT></script><a href='/x'></script>`,
  // Raw text elements are ordinary elements inside these.
  `<svg><style><a title="</style><img src='/x'>">`,
  `<math><style><a title="</style><img src='/x'>">`,
  `<select><title><a title="</title><img src='/x'>">`,
  // CDATA sections exist inside these.
  `<svg><![CDATA[><a title="]]><img src='/x'>">`,
  // Text with scripting on, markup with scripting off.
  `<noscript><a title="</noscript><img src='/x'>">`,
  `<plaintext><a title='x' href='/x'>`,
  `</textarea><a href='/x'>`,
]

describe('absolutizeHtml, compared with an HTML parser', () => {
  it.each([true, false])('changes nothing but URL values (scripting: %s)', async (scripting) => {
    await fc.assert(
      fc.property(fragment, (html) => {
        expect(outline(absolutizeHtml(html, BASE), scripting)).toEqual(outline(html, scripting))
      }),
      { numRuns: 5000, examples: TRICKY_FRAGMENTS.map((html) => [html]) },
    )
  })

  it('finds the URLs of a fragment without unusual constructs', async () => {
    const simple = fc.array(
      fc.tuple(fc.constantFrom('a', 'img', 'p', 'b'), fc.webPath({ size: 'small' })),
    )
    await fc.assert(
      fc.property(simple, (tags) => {
        const html = tags.map(([name, path]) => `<${name} href="${path}">x</${name}>`).join('<br>')
        expect(attributeUrls(html)).toEqual(tags.map(([, path]) => path))
      }),
    )
  })
})
