import { Hono } from 'hono'
import { SaxesParser } from 'saxes'
import { describe, expect, it } from 'vitest'
import { type OpmlInput, serveOpml, toOPML } from './opml'

const input: OpmlInput = {
  title: 'My <subscriptions>',
  dateCreated: new Date('2026-01-01T00:00:00Z'),
  dateModified: new Date('2026-02-03T04:05:06Z'),
  ownerName: 'Ann',
  ownerEmail: 'ann@example.com',
  ownerId: '/ann',
  outlines: [
    { text: 'Blog & Co', xmlUrl: '/feed.xml', htmlUrl: '/', description: 'd', language: 'en' },
    {
      text: 'Tech',
      category: '/Tech',
      children: [
        { text: 'Atom one', type: 'atom', xmlUrl: 'https://a.example/atom' },
        { text: 'Plain', title: 'Plain title' },
      ],
    },
  ],
}

describe('toOPML', () => {
  it('produces an OPML 2.0 document with head and body', () => {
    const out = toOPML(input, { baseUrl: 'https://example.com' })
    expect(out.startsWith('<?xml version="1.0" encoding="utf-8"?><opml version="2.0"><head>')).toBe(
      true,
    )
    expect(out).toContain('<title>My &lt;subscriptions&gt;</title>')
    expect(out).toContain('<ownerName>Ann</ownerName><ownerEmail>ann@example.com</ownerEmail>')
    expect(out).toContain('<ownerId>https://example.com/ann</ownerId>')
    expect(out.endsWith('</body></opml>')).toBe(true)
  })

  it('writes dates in RFC 822 form (OPML 2.0 §head)', () => {
    const out = toOPML(input)
    expect(out).toContain('<dateCreated>Thu, 01 Jan 2026 00:00:00 GMT</dateCreated>')
    expect(out).toContain('<dateModified>Tue, 03 Feb 2026 04:05:06 GMT</dateModified>')
  })

  it('defaults type to rss for an outline with xmlUrl, absolutizes URLs and escapes text', () => {
    const out = toOPML(input, { baseUrl: 'https://example.com' })
    expect(out).toContain(
      '<outline text="Blog &amp; Co" type="rss" xmlUrl="https://example.com/feed.xml" htmlUrl="https://example.com/" description="d" language="en"/>',
    )
    expect(out).toContain('<outline text="Atom one" type="atom" xmlUrl="https://a.example/atom"/>')
  })

  it('nests children inside a folder outline, which has no type', () => {
    const out = toOPML(input)
    expect(out).toContain('<outline text="Tech" category="/Tech"><outline text="Atom one"')
    expect(out).toContain('<outline text="Plain" title="Plain title"/></outline>')
  })

  it('emits docs in the head, as written', () => {
    const out = toOPML({ ownerId: '/ann', docs: 'https://2005.opml.org/spec2.html', outlines: [] })
    expect(out).toContain(
      '<ownerId>/ann</ownerId><docs>https://2005.opml.org/spec2.html</docs></head>',
    )
  })

  it('emits created, version, isComment and isBreakpoint, on nested outlines too', () => {
    const out = toOPML({
      outlines: [
        {
          text: 'Folder',
          created: new Date('2026-01-01T00:00:00Z'),
          isComment: true,
          isBreakpoint: false,
          children: [
            {
              text: 'Blog',
              xmlUrl: 'https://example.com/feed.xml',
              version: 'RSS2',
              created: new Date('2026-02-03T04:05:06Z'),
              isComment: false,
              isBreakpoint: true,
            },
          ],
        },
      ],
    })
    expect(out).toContain(
      '<outline text="Folder" created="Thu, 01 Jan 2026 00:00:00 GMT" isComment="true" isBreakpoint="false">',
    )
    expect(out).toContain(
      '<outline text="Blog" type="rss" xmlUrl="https://example.com/feed.xml" version="RSS2" created="Tue, 03 Feb 2026 04:05:06 GMT" isComment="false" isBreakpoint="true"/>',
    )
  })

  it('makes the url of a link or include outline absolute', () => {
    const outlines = [
      { text: 'Page', type: 'link', url: '/about' },
      { text: 'More', children: [{ text: 'List', type: 'include', url: 'lists/tech.opml' }] },
    ]
    const out = toOPML({ outlines }, { baseUrl: 'https://example.com' })
    expect(out).toContain('<outline text="Page" type="link" url="https://example.com/about"/>')
    expect(out).toContain(
      '<outline text="List" type="include" url="https://example.com/lists/tech.opml"/>',
    )
  })

  it('emits the window state in the head, including zero and negative positions', () => {
    const out = toOPML({
      expansionState: [1, 6, 13],
      vertScrollState: 0,
      windowTop: -61,
      windowLeft: 304,
      windowBottom: 562,
      windowRight: 842,
      outlines: [],
    })
    expect(out).toContain(
      '<head><expansionState>1,6,13</expansionState><vertScrollState>0</vertScrollState><windowTop>-61</windowTop><windowLeft>304</windowLeft><windowBottom>562</windowBottom><windowRight>842</windowRight></head>',
    )
    expect(toOPML({ expansionState: [], outlines: [] })).not.toContain('expansionState')
  })

  it.each([
    [{ expansionState: [1, -1] }, '"expansionState[1]" must be a non-negative integer'],
    [{ expansionState: [1.5] }, '"expansionState[0]" must be a non-negative integer'],
    [{ vertScrollState: -1 }, '"vertScrollState" must be a non-negative integer'],
    [{ windowTop: 0.5 }, '"windowTop" must be an integer'],
    [{ windowRight: Number.NaN }, '"windowRight" must be an integer'],
  ])('rejects the window state %j', (state, message) => {
    expect(() => toOPML({ ...state, outlines: [] })).toThrow(message)
  })

  it('emits customAttributes, escaped, on nested outlines too', () => {
    const customAttributes = {
      'my:label': '"a" & <b>',
      'my:count': 0,
      'my:hidden': false,
      'my:unset': undefined,
      plain: 'x',
      'xml:lang': 'en',
    }
    const out = toOPML({
      customNamespaces: { 'xmlns:my': 'https://example.com/ns' },
      outlines: [{ text: 'a', children: [{ text: 'b', customAttributes }] }],
    })
    expect(out).toContain('<opml version="2.0" xmlns:my="https://example.com/ns">')
    expect(out).toContain(
      '<outline text="b" my:label="&quot;a&quot; &amp; &lt;b&gt;" my:count="0" my:hidden="false" plain="x" xml:lang="en"/>',
    )
    expect(() => new SaxesParser({ xmlns: true }).write(out).close()).not.toThrow()
  })

  it.each([
    ['a b', 'invalid XML attribute name'],
    ['a="1" b', 'invalid XML attribute name'],
    ['my:x', '"my:x" needs "xmlns:my" in "customNamespaces"'],
    ['xmlns:my', "can't declare a namespace"],
    ['xmlns', "can't declare a namespace"],
    ['text', '"text" has its own field'],
    // Unset on the outline, but still a field.
    ['htmlUrl', '"htmlUrl" has its own field'],
  ])('rejects the custom attribute name %j', (name, message) => {
    const child = { text: 'b', customAttributes: { [name]: 'x' } }
    const call = () => toOPML({ outlines: [{ text: 'a', children: [child] }] })
    expect(call).toThrow(TypeError)
    expect(call).toThrow(message)
  })

  it('names the outline of a rejected custom attribute', () => {
    const child = { text: 'b', customAttributes: { text: 'x' } }
    expect(() => toOPML({ outlines: [{ text: 'a', children: [child] }] })).toThrow(
      'outlines[0].children[0].customAttributes',
    )
  })

  it('rejects an invalid customNamespaces key', () => {
    expect(() => toOPML({ customNamespaces: { my: 'urn:x' }, outlines: [] })).toThrow(
      'invalid customNamespaces key',
    )
    expect(() => toOPML({ customNamespaces: { xmlns: 'urn:x' }, outlines: [] })).toThrow(
      'can only declare prefixes',
    )
  })

  it('omits unset head elements and accepts an empty list', () => {
    expect(toOPML({ outlines: [] })).toBe(
      '<?xml version="1.0" encoding="utf-8"?><opml version="2.0"><head/><body/></opml>',
    )
  })

  it('pretty-prints and honours xmlVersion', () => {
    const out = toOPML({ outlines: [{ text: 'a' }] }, { pretty: true, xmlVersion: '1.1' })
    expect(out.startsWith('<?xml version="1.1" encoding="utf-8"?>\n<opml version="2.0">')).toBe(
      true,
    )
    expect(out).toContain('\n  <body>\n    <outline text="a"/>\n  </body>')
  })

  it('requires text on every outline, including nested ones', () => {
    expect(() => toOPML({ outlines: [{ text: '' }] })).toThrow(/OPML outlines\[0\] "text"/)
    expect(() =>
      toOPML({ outlines: [{ text: 'a', children: [{ text: 'ok' }, { text: '' }] }] }),
    ).toThrow(/outlines\[0\]\.children\[1\] "text" is required/)
  })

  it('rejects an invalid dateCreated or dateModified instead of writing "Invalid Date"', () => {
    const invalid = new Date('nope')
    expect(() => toOPML({ dateCreated: invalid, outlines: [] })).toThrow(
      /OPML "dateCreated" must be a valid Date/,
    )
    expect(() => toOPML({ dateModified: invalid, outlines: [] })).toThrow(
      /OPML "dateModified" must be a valid Date/,
    )
  })

  it('rejects an invalid created and names the outline', () => {
    const created = new Date('nope')
    expect(() => toOPML({ outlines: [{ text: 'a', created }] })).toThrow(
      new TypeError('hono-feed: OPML outlines[0] "created" must be a valid Date'),
    )
    expect(() =>
      toOPML({ outlines: [{ text: 'a', children: [{ text: 'b' }, { text: 'c', created }] }] }),
    ).toThrow('OPML outlines[0].children[1] "created" must be a valid Date')
  })
})

describe('stylesheet', () => {
  const instruction = '<?xml-stylesheet type="text/css" href="https://example.com/opml.css"?>'

  it('is emitted before the root, resolved against baseUrl', async () => {
    const opml = toOPML(input, { stylesheet: '/opml.css', baseUrl: 'https://example.com' })
    expect(opml).toContain(`?>${instruction}<opml `)

    const app = new Hono()
    app.get('/subs.opml', (c) => serveOpml(c, input, { stylesheet: '/opml.css' }))
    expect(await (await app.request('https://example.com/subs.opml')).text()).toBe(opml)
  })
})

describe('serveOpml', () => {
  const build = (options?: Parameters<typeof serveOpml>[2]) => {
    const app = new Hono()
    app.get('/subs.opml', (c) => serveOpml(c, input, options))
    return app
  }
  const url = 'https://example.com/subs.opml'

  it('serves the document with OPML content type, caching headers and the request origin as base', async () => {
    const res = await build().request(url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/x-opml; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600')
    expect(res.headers.get('etag')).toMatch(/^W\/"[^"]+"$/)
    expect(res.headers.get('last-modified')).toBe('Tue, 03 Feb 2026 04:05:06 GMT')
    expect(await res.text()).toContain('xmlUrl="https://example.com/feed.xml"')
  })

  it('answers 304 to a matching If-None-Match and a satisfied If-Modified-Since', async () => {
    const app = build()
    const first = await app.request(url)
    const etag = first.headers.get('etag') as string
    const byEtag = await app.request(url, { headers: { 'if-none-match': etag } })
    expect(byEtag.status).toBe(304)
    expect(await byEtag.text()).toBe('')

    const byDate = await app.request(url, {
      headers: { 'if-modified-since': 'Tue, 03 Feb 2026 04:05:06 GMT' },
    })
    expect(byDate.status).toBe(304)
  })

  it('returns an empty body with Content-Length for HEAD', async () => {
    const res = await build().request(url, { method: 'HEAD' })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('')
    expect(Number(res.headers.get('content-length'))).toBeGreaterThan(0)
  })

  it('lets cacheControl, etag, lastModified and baseUrl be configured', async () => {
    const res = await build({
      cacheControl: false,
      etag: false,
      lastModified: false,
      baseUrl: 'https://cdn.example',
    }).request(url)
    expect(res.headers.get('cache-control')).toBeNull()
    expect(res.headers.get('etag')).toBeNull()
    expect(res.headers.get('last-modified')).toBeNull()
    expect(await res.text()).toContain('xmlUrl="https://cdn.example/feed.xml"')
  })

  it('sends neither X-Robots-Tag nor Content-Disposition by default', async () => {
    const res = await build().request(url)
    expect(res.headers.get('x-robots-tag')).toBeNull()
    expect(res.headers.get('content-disposition')).toBeNull()
  })

  it('sends X-Robots-Tag and Content-Disposition from robots and contentDisposition', async () => {
    const res = await build({
      robots: 'noindex',
      contentDisposition: { filename: 'subscriptions.opml', type: 'attachment' },
    }).request(url)
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="subscriptions.opml"')
    expect(await res.text()).toBe(toOPML(input, { baseUrl: 'https://example.com' }))
  })

  it('keeps X-Robots-Tag but not Content-Disposition on a 304', async () => {
    const app = build({ robots: 'noindex', contentDisposition: 'attachment' })
    const etag = (await app.request(url)).headers.get('etag') as string
    const res = await app.request(url, { headers: { 'if-none-match': etag } })
    expect(res.status).toBe(304)
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
    expect(res.headers.get('content-disposition')).toBeNull()
  })
})
