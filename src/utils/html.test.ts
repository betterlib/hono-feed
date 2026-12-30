import { describe, expect, it } from 'vitest'
import { absolutizeHtml, attributeUrls } from './html'

const base = 'https://example.com/blog/'

describe('absolutizeHtml', () => {
  it('resolves relative src, href and poster against the base', () => {
    expect(
      absolutizeHtml('<img src="/a.png"><a href="post">x</a><video poster="p.jpg">', base),
    ).toBe(
      '<img src="https://example.com/a.png"><a href="https://example.com/blog/post">x</a><video poster="https://example.com/blog/p.jpg">',
    )
  })

  it('handles single-quoted and unquoted values, and normalizes them to double quotes', () => {
    expect(absolutizeHtml("<a href='/x'>a</a><a href=/y>b</a>", base)).toBe(
      '<a href="https://example.com/x">a</a><a href="https://example.com/y">b</a>',
    )
  })

  it('resolves protocol-relative URLs', () => {
    expect(absolutizeHtml('<img src="//cdn.test/a.png">', base)).toBe(
      '<img src="https://cdn.test/a.png">',
    )
  })

  it('leaves absolute URLs, fragments, empty values and other schemes alone', () => {
    const html =
      '<a href="https://a.test/">a</a><a href="#top">b</a><a href="">c</a><a href=" #top">b</a><a href="mailto:a@b.c">d</a><img src="data:image/png;base64,AAAA"><a href="tel:1">e</a>'
    expect(absolutizeHtml(html, base)).toBe(html)
  })

  it('resolves each srcset candidate and keeps its descriptor', () => {
    expect(
      absolutizeHtml('<img srcset="a.png 1x, /b.png 2x, https://c.test/c.png 3x">', base),
    ).toBe(
      '<img srcset="https://example.com/blog/a.png 1x, https://example.com/b.png 2x, https://c.test/c.png 3x">',
    )
    expect(absolutizeHtml('<img srcset="a.png 480w,b.png 800w">', base)).toBe(
      '<img srcset="https://example.com/blog/a.png 480w,https://example.com/blog/b.png 800w">',
    )
  })

  it.each([
    [
      'a data URL',
      'data:image/png;base64,AAAA 1x, /b.png 2x',
      'data:image/png;base64,AAAA 1x, https://example.com/b.png 2x',
    ],
    [
      'a URL containing commas',
      '/w_100,h_50/a.png 100w, /b.png 200w',
      'https://example.com/w_100,h_50/a.png 100w, https://example.com/b.png 200w',
    ],
    [
      'candidates without a descriptor',
      '/a.png, /b.png 2x',
      'https://example.com/a.png, https://example.com/b.png 2x',
    ],
    [
      'URLs of a single character',
      'a 1x, b 2x',
      'https://example.com/blog/a 1x, https://example.com/blog/b 2x',
    ],
  ])('splits srcset the way browsers do for %s', (_case, srcset, expected) => {
    expect(absolutizeHtml(`<img srcset="${srcset}">`, base)).toBe(`<img srcset="${expected}">`)
  })

  it.each([
    ['a data URL', '<img srcset="data:image/png;base64,AAAA 1x">'],
    ['an absolute URL, quotes and "&" included', "<img srcset='https://a.test/a.png?w=1&h=2 1x'>"],
  ])('leaves a srcset holding only %s as written', (_case, html) => {
    expect(absolutizeHtml(html, base)).toBe(html)
  })

  it('escapes double quotes from a single-quoted value, so they cannot end the rewritten one', () => {
    expect(absolutizeHtml(`<img srcset='/a.png 1x" onerror="x'>`, base)).toBe(
      '<img srcset="https://example.com/a.png 1x&quot; onerror=&quot;x">',
    )
  })

  it('does not touch text, comments, CDATA, script or style bodies', () => {
    const html =
      '<p>see href="/x" and src="/y"</p><!-- <a href="/c"> --><![CDATA[<a href="/d">]]><script>var s = \'<a href="/e">\'</script><style>a[href="/f"]{}</style>'
    expect(absolutizeHtml(html, base)).toBe(html)
  })

  it('does not end a tag early on a ">" inside a quoted attribute value', () => {
    expect(absolutizeHtml('<a title="a > b" href="/x">t</a>', base)).toBe(
      '<a title="a > b" href="https://example.com/x">t</a>',
    )
  })

  it('does not rewrite "href=" or "src=" written inside another attribute value', () => {
    expect(absolutizeHtml('<img alt="see href=foo" title=\'src="/t"\' src="a.png">', base)).toBe(
      '<img alt="see href=foo" title=\'src="/t"\' src="https://example.com/blog/a.png">',
    )
  })

  it('does not rewrite attributes that merely end in src/href', () => {
    const html = '<div data-src="/a" data-href="/b" nosrc="/c">'
    expect(absolutizeHtml(html, base)).toBe(html)
  })

  it('keeps every "&amp;" in a query string intact', () => {
    expect(absolutizeHtml('<a href="/s?a=1&amp;b=2&amp;c=3">x</a>', base)).toBe(
      '<a href="https://example.com/s?a=1&amp;b=2&amp;c=3">x</a>',
    )
  })

  it('accepts uppercase &AMP; in href and srcset values and normalizes it', () => {
    expect(absolutizeHtml('<a href="/s?a=1&AMP;b=2">x</a>', base)).toBe(
      '<a href="https://example.com/s?a=1&amp;b=2">x</a>',
    )
    expect(absolutizeHtml('<img srcset="/a.png?x=1&AMP;y=2 1x, /b.png 2x">', base)).toBe(
      '<img srcset="https://example.com/a.png?x=1&amp;y=2 1x, https://example.com/b.png 2x">',
    )
  })

  it('skips a value carrying an entity other than &amp; or &AMP;', () => {
    const html = '<a href="/a&#47;b">x</a>'
    expect(absolutizeHtml(html, base)).toBe(html)
    expect(absolutizeHtml('<a href="/a&Amp;b">x</a>', base)).toBe('<a href="/a&Amp;b">x</a>')
    expect(absolutizeHtml('<a href="/a&copy;b">x</a>', base)).toBe('<a href="/a&copy;b">x</a>')
  })

  it('is case-insensitive about tag and attribute names', () => {
    expect(absolutizeHtml('<IMG SRC="/a.png">', base)).toBe('<IMG SRC="https://example.com/a.png">')
  })

  it.each([
    ['tags', '<a'],
    ['comments', '<!--'],
    ['quoted values', '<a href="'],
    ['script elements', '<script>'],
    ['comments inside a script', '<script><!--'],
    ['noscript elements', '<noscript>'],
  ])('reads many unclosed %s without backtracking over them', (_case, piece) => {
    const html = piece.repeat(5000)
    expect(absolutizeHtml(html, base)).toBe(html)
    expect(attributeUrls(html)).toEqual([])
  })

  it('reads a quote as the start of a value only after "="', () => {
    expect(absolutizeHtml(`<p it's><a href="/x">x</a>`, base)).toBe(
      `<p it's><a href="https://example.com/x">x</a>`,
    )
  })

  it('leaves everything after an unclosed comment alone, like a browser', () => {
    const html = '<!-- draft <a href="/x">x</a>'
    expect(absolutizeHtml(html, base)).toBe(html)
  })

  it.each([
    ['a title', '<title><a href="/x"></title>'],
    ['a textarea', '<textarea><a href="/x"></textarea>'],
    ['a processing instruction', '<?x <a href="/x">'],
    ['a CDATA section, which HTML ends at the first ">"', '<![CDATA[ <a href="/x">'],
    ['an end tag', '</a href="/x">'],
  ])('does not take %s for a start tag', (_case, html) => {
    expect(absolutizeHtml(`${html}<a href="/y">y</a>`, base)).toBe(
      `${html}<a href="https://example.com/y">y</a>`,
    )
  })

  it.each([
    ['"-->"', '<!-- x -->'],
    ['"--!>"', '<!-- x --!>'],
    ['"<!-->"', '<!-->'],
    ['"<!--->"', '<!--->'],
  ])('ends a comment at %s', (_case, comment) => {
    expect(absolutizeHtml(`${comment}<a href="/x">x</a>`, base)).toBe(
      `${comment}<a href="https://example.com/x">x</a>`,
    )
  })

  it('goes on after a script that contains a comment, "<script" or an end tag of another element', () => {
    for (const script of ['<!-- x -->', 'a("<script")', '</p>', '']) {
      expect(absolutizeHtml(`<script>${script}</script><a href="/x">x</a>`, base)).toBe(
        `<script>${script}</script><a href="https://example.com/x">x</a>`,
      )
    }
  })

  it.each([
    ['a "<" in the text', '1 < 2 '],
    ['an end tag whose name contains a quote', '</a="b>'],
    ['"<!--<script" inside a textarea', '<textarea><!--<script></textarea>'],
    ['"<script" before a comment inside a script', '<script>"<script" <!-- x --></script>'],
    ['an end tag quoted in an attribute', '<p><img alt="</p>"></p>'],
    ['a processing instruction inside an SVG', '<svg><?x?></svg>'],
    ['"<>" in a CDATA section inside an SVG', '<svg><desc><![CDATA[<>]]></desc></svg>'],
    ['an attribute named "<" inside an SVG', '<svg><title <></title></svg>'],
  ])('goes on after %s', (_case, html) => {
    expect(absolutizeHtml(`${html}<a href="/x">x</a>`, base)).toBe(
      `${html}<a href="https://example.com/x">x</a>`,
    )
  })

  it.each([
    ['a script whose comment holds "<script"', '<script> <!--<script></script>'],
    ['a noscript whose end tag is inside an attribute', '<noscript><img alt="</noscript>">'],
    [
      'a noscript whose end tag is inside an attribute of a nested noscript',
      '<noscript><noscript title="</noscript>">',
    ],
  ])('stops at %s, where browsers disagree with a plain reading', (_case, html) => {
    const input = `${html}<a href="/x">x</a></noscript></script>`
    expect(absolutizeHtml(input, base)).toBe(input)
  })

  it.each(['plaintext', 'title'])('goes on after a stray </%s>', (name) => {
    expect(absolutizeHtml(`</${name}><a href="/x">x</a>`, base)).toBe(
      `</${name}><a href="https://example.com/x">x</a>`,
    )
  })

  it('goes on after inline SVG with a title and a CDATA section', () => {
    const svg = '<svg><title>i</title><desc><![CDATA[a > b]]></desc></svg>'
    expect(absolutizeHtml(`${svg}<a href="/x">x</a>`, base)).toBe(
      `${svg}<a href="https://example.com/x">x</a>`,
    )
  })

  it('still rewrites the usual embeds: iframe, noscript fallbacks and links around inline SVG', () => {
    expect(
      absolutizeHtml(
        '<iframe src="/v"></iframe><noscript><img src="/a.png"></noscript><svg><title>i</title><path d="M0 0"/></svg><a href="/x">x</a>',
        base,
      ),
    ).toBe(
      '<iframe src="https://example.com/v"></iframe><noscript><img src="https://example.com/a.png"></noscript><svg><title>i</title><path d="M0 0"/></svg><a href="https://example.com/x">x</a>',
    )
  })

  it('returns an empty string unchanged', () => {
    expect(absolutizeHtml('', base)).toBe('')
  })
})

describe('attributeUrls', () => {
  it('returns URLs without the white space around them', () => {
    expect(attributeUrls('<a href=" https://a.test/ ">a</a>')).toEqual(['https://a.test/'])
  })
})
