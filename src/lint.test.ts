import { describe, expect, it } from 'vitest'
import { type LintOptions, lintInput } from './lint'
import type { FeedFormat, FeedInput, FeedItem, FeedOptions } from './types'

const clean: FeedInput = {
  options: {
    title: 't',
    link: 'https://example.com/',
    description: 'd',
    language: 'en',
    image: 'https://example.com/icon.png',
  },
  items: [
    {
      title: 'a',
      id: 'https://example.com/1',
      link: 'https://example.com/1',
      published: new Date('2026-06-29T00:00:00Z'),
      author: { name: 'a' },
    },
  ],
}

describe('lintInput undeclared-prefix', () => {
  const withXml = (options: Partial<FeedOptions>, item: Partial<FeedItem> = {}): FeedInput => ({
    options: { ...clean.options, ...options },
    items: clean.items.map((i) => ({ ...i, ...item })),
  })
  const undeclared = (owner: string, prefix: string) =>
    `${owner}.customXml: the prefix "${prefix}" is not declared — XML parsers reject the whole feed; add "xmlns:${prefix}" to "customNamespaces"`

  const DOCUMENTS: [name: string, format: FeedFormat, options: LintOptions][] = [
    ['RSS 2.0', 'rss', {}],
    ['RSS 1.0', 'rss', { rssVersion: '1.0' }],
    ['Atom', 'atom', {}],
  ]

  it.each(DOCUMENTS)('reports a prefix on an element or an attribute in %s', (_, format, opts) => {
    const input = withXml(
      { customXml: [{ name: 'foo:a' }, { name: 'foo:b' }] },
      { customXml: [{ name: 'plain', children: [{ name: 'b', attrs: { 'bar:c': 1 } }] }] },
    )
    expect(lintInput(input, format, opts)).toEqual([
      undeclared('feed', 'foo'),
      undeclared('item[0]', 'bar'),
    ])
  })

  it.each(DOCUMENTS)('accepts a declared prefix in %s', (_, format, opts) => {
    const input = withXml({
      customNamespaces: { 'xmlns:foo': 'https://example.com/ns' },
      customXml: [
        { name: 'foo:a', attrs: { 'xml:lang': 'en' } },
        {
          name: 'bar:a',
          attrs: { 'xmlns:bar': 'https://example.com/bar', 'bar:b': 1 },
          children: [{ name: 'bar:c' }],
        },
      ],
    })
    expect(lintInput(input, format, opts)).toEqual([])
  })

  it('limits a declaration in "attrs" to the element and its children', () => {
    const input = withXml({
      customXml: [
        { name: 'foo:a', attrs: { 'xmlns:foo': 'https://example.com/ns' } },
        { name: 'foo:b' },
        { name: 'bar:a', attrs: { 'xmlns:bar': undefined } },
      ],
    })
    expect(lintInput(input, 'rss')).toEqual([undeclared('feed', 'foo'), undeclared('feed', 'bar')])
  })

  it('knows the prefixes hono-feed declares for the fields and the version in use', () => {
    const itunes = { customXml: [{ name: 'itunes:new-feed-url', text: 'https://example.com/' }] }
    const podcast = { image: 'https://example.com/a.png', category: ['Arts'], explicit: false }
    expect(lintInput(withXml(itunes), 'rss')).toEqual([undeclared('feed', 'itunes')])
    expect(lintInput(withXml({ ...itunes, podcast }), 'rss')).toEqual([])
    expect(lintInput(withXml({ ...itunes, podcast }), 'rss', { rssVersion: '1.0' })).toEqual([
      undeclared('feed', 'itunes'),
    ])
  })

  it('says nothing where customXml is left out or the feed cannot be generated', () => {
    const foo = [{ name: 'foo:a' }]
    expect(lintInput(withXml({ customXml: foo }), 'json')).toEqual([])
    expect(lintInput(withXml({ customXml: foo }), 'rss', { rssVersion: '0.90' })).toEqual([])
    expect(lintInput(withXml({ customXml: [...foo, { name: 'not a name' }] }), 'rss')).toEqual([])
  })
})

describe('lintInput', () => {
  it('returns no warnings for a fully-populated feed, in every format', () => {
    expect(lintInput(clean, 'rss')).toEqual([])
    expect(lintInput(clean, 'atom')).toEqual([])
    expect(lintInput(clean, 'json')).toEqual([])
  })

  it('warns about a missing feed description, with RSS-specific wording', () => {
    const noDescription: FeedInput = {
      ...clean,
      options: { ...clean.options, description: undefined },
    }
    expect(lintInput(noDescription, 'rss')).toEqual([
      expect.stringMatching(/no "description".*<description>/),
    ])
    expect(lintInput(noDescription, 'atom')).toEqual([
      expect.stringMatching(/no "description".*subtitle\/summary/),
    ])
  })

  it('warns about a missing feed language', () => {
    const noLanguage: FeedInput = { ...clean, options: { ...clean.options, language: undefined } }
    expect(lintInput(noLanguage, 'rss')).toEqual([expect.stringMatching(/no "language"/)])
  })

  it('warns about a language that is not a language tag', () => {
    const withLanguage = (language: string): FeedInput => ({
      options: { ...clean.options, language },
      items: clean.items.map((item) => ({ ...item, language })),
    })
    const feed = 'feed: "language" is "en_US"'
    const item = 'item[0]: "language" is "en_US"'
    const starts = (texts: string[]) => texts.map((text) => expect.stringContaining(text))
    expect(lintInput(withLanguage('en_US'), 'atom')).toEqual(starts([feed, item]))
    expect(lintInput(withLanguage('en_US'), 'json')).toEqual(starts([feed, item]))
    expect(lintInput(withLanguage('en_US'), 'rss')).toEqual(starts([feed]))
    expect(lintInput(withLanguage('en_US'), 'atom', { ignore: ['language-tag'] })).toEqual([])
    for (const tag of ['ja', 'pt-BR', 'zh-Hant-TW']) {
      expect(lintInput(withLanguage(tag), 'atom')).toEqual([])
    }
  })

  it('warns about a missing image and favicon, but not when either is present', () => {
    const neither: FeedInput = { ...clean, options: { ...clean.options, image: undefined } }
    expect(lintInput(neither, 'rss')).toEqual([expect.stringMatching(/no "image" or "favicon"/)])

    const faviconOnly: FeedInput = {
      ...clean,
      options: { ...clean.options, image: undefined, favicon: 'https://example.com/fav.ico' },
    }
    expect(lintInput(faviconOnly, 'rss')).toEqual([])
  })

  it('warns about a missing Atom id/link/feedUrl, only for atom', () => {
    const noLink: FeedInput = { ...clean, options: { ...clean.options, link: undefined } }
    // Both the id-fallback rule and the separate rel="alternate" rule fire when link is entirely absent (id/feedUrl are unset too).
    expect(lintInput(noLink, 'atom')).toEqual([
      expect.stringMatching(/no "id" \(or "link"\/"feedUrl"\)/),
      expect.stringMatching(/no "link".*rel="alternate"/),
    ])
    expect(lintInput(noLink, 'rss')).toEqual([])

    const withFeedUrl: FeedInput = {
      ...clean,
      options: { ...clean.options, link: undefined, feedUrl: 'https://example.com/feed' },
    }
    // id fallback is satisfied via feedUrl, but the rel="alternate" rule still fires since link itself is still unset.
    expect(lintInput(withFeedUrl, 'atom')).toEqual([
      expect.stringMatching(/no "link".*rel="alternate"/),
    ])
  })

  it('warns about a missing Atom rel="alternate" link, only for atom', () => {
    const noLink: FeedInput = {
      ...clean,
      options: { ...clean.options, link: undefined, id: 'urn:uuid:1225c695-cfb8' },
    }
    expect(lintInput(noLink, 'atom')).toEqual([expect.stringMatching(/rel="alternate"/)])
    expect(lintInput(noLink, 'rss')).toEqual([])
    expect(lintInput(noLink, 'json')).toEqual([])
  })

  it('warns about paging.archive set without paging.current, for rss/atom but not json', () => {
    const archiveOnly: FeedInput = {
      ...clean,
      options: { ...clean.options, paging: { archive: true } },
    }
    expect(lintInput(archiveOnly, 'rss')).toEqual([
      expect.stringMatching(/"archive" is set without "current"/),
    ])
    expect(lintInput(archiveOnly, 'atom')).toEqual([
      expect.stringMatching(/"archive" is set without "current"/),
    ])
    expect(lintInput(archiveOnly, 'json')).toEqual([])

    const withCurrent: FeedInput = {
      ...clean,
      options: { ...clean.options, paging: { archive: true, current: 'https://example.com/' } },
    }
    expect(lintInput(withCurrent, 'rss')).toEqual([])
  })

  it('warns about missing Apple Podcasts fields, only when podcast is opted in', () => {
    const noPodcast = lintInput(clean, 'rss')
    expect(noPodcast).toEqual([])

    const emptyPodcast: FeedInput = { ...clean, options: { ...clean.options, podcast: {} } }
    expect(lintInput(emptyPodcast, 'rss')).toEqual([
      expect.stringMatching(/no "image"\/"category"\/"explicit"/),
    ])

    const partialPodcast: FeedInput = {
      ...clean,
      options: {
        ...clean.options,
        podcast: { image: 'https://example.com/cover.png', category: ['Tech'], explicit: false },
      },
    }
    expect(lintInput(partialPodcast, 'rss')).toEqual([])
  })

  it('warns about a missing item id, with per-format wording', () => {
    const noId: FeedInput = { ...clean, items: [{ ...clean.items[0], id: undefined }] }
    expect(lintInput(noId, 'atom')).toEqual([expect.stringMatching(/no "id".*atom:id/)])
    expect(lintInput(noId, 'json')).toEqual([expect.stringMatching(/no "id".*json id/)])
    expect(lintInput(noId, 'rss')).toEqual([expect.stringMatching(/no "id".*guid/)])
  })

  it('warns about a missing item date', () => {
    const noDate: FeedInput = {
      ...clean,
      items: [{ ...clean.items[0], published: undefined, updated: undefined }],
    }
    expect(lintInput(noDate, 'rss')).toEqual([
      expect.stringMatching(/no "published"\/"updated" date/),
    ])

    const withUpdated: FeedInput = {
      ...clean,
      items: [
        { ...clean.items[0], published: undefined, updated: new Date('2026-06-29T00:00:00Z') },
      ],
    }
    // RSS only emits <pubDate> (from published), so an updated-only item has no date in the feed.
    expect(lintInput(withUpdated, 'rss')).toEqual([
      expect.stringMatching(/item\[0\]: no "published" date.*RSS doesn't emit "updated"/),
    ])
    expect(lintInput(withUpdated, 'atom')).toEqual([])
    expect(lintInput(withUpdated, 'json')).toEqual([])
  })

  it('warns about a missing item author', () => {
    const noAuthor: FeedInput = { ...clean, items: [{ ...clean.items[0], author: undefined }] }
    expect(lintInput(noAuthor, 'rss')).toEqual([expect.stringMatching(/no "author"/)])

    const emptyAuthorArray: FeedInput = { ...clean, items: [{ ...clean.items[0], author: [] }] }
    expect(lintInput(emptyAuthorArray, 'rss')).toEqual([expect.stringMatching(/no "author"/)])
  })

  it('accepts the feed author for items in Atom and JSON Feed, but not in RSS', () => {
    const feedAuthor: FeedInput = {
      options: { ...clean.options, author: { name: 'a' } },
      items: [{ ...clean.items[0], author: undefined }],
    }
    expect(lintInput(feedAuthor, 'atom')).toEqual([])
    expect(lintInput(feedAuthor, 'json')).toEqual([])
    expect(lintInput(feedAuthor, 'rss')).toEqual([expect.stringMatching(/item\[0\]: no "author"/)])

    const emptyFeedAuthor: FeedInput = {
      ...feedAuthor,
      options: { ...clean.options, author: [] },
    }
    expect(lintInput(emptyFeedAuthor, 'atom')).toEqual([expect.stringMatching(/no "author"/)])
  })

  it('indexes item warnings by position', () => {
    const twoItems: FeedInput = {
      ...clean,
      items: [clean.items[0], { ...clean.items[0], id: undefined, link: undefined }],
    }
    expect(lintInput(twoItems, 'rss')).toEqual([expect.stringMatching(/^item\[1\]:/)])
  })

  it('never throws, even on a feed that would fail validateInput', () => {
    const empty: FeedInput = { options: { title: '' }, items: [] }
    expect(() => lintInput(empty, 'atom')).not.toThrow()
  })

  it('returns warnings instead of throwing for an item without a title', () => {
    const input = {
      ...clean,
      items: [{ ...clean.items[0], title: undefined, id: undefined }],
    } as unknown as FeedInput

    expect(() => lintInput(input, 'rss')).not.toThrow()
    expect(lintInput(input, 'rss')).toEqual([expect.stringMatching(/no "id"/)])
  })

  it('returns warnings instead of throwing for an item with a string date', () => {
    const input = {
      ...clean,
      items: [
        {
          ...clean.items[0],
          id: undefined,
          published: '2026-07-03T00:00:00Z',
          updated: '2026-07-03T00:00:00Z',
        },
      ],
    } as unknown as FeedInput

    expect(() => lintInput(input, 'rss')).not.toThrow()
    expect(lintInput(input, 'rss')).toEqual([expect.stringMatching(/no "id"/)])
  })
})

describe('lintInput rules', () => {
  const withItem = (patch: Partial<FeedInput['items'][number]>): FeedInput => ({
    ...clean,
    items: [{ ...clean.items[0], ...patch }],
  })
  const now = new Date('2026-07-01T00:00:00Z')

  it('flags items that share an id (or fall back to the same link)', () => {
    const dup: FeedInput = { ...clean, items: [clean.items[0], { ...clean.items[0] }] }
    expect(lintInput(dup, 'rss')).toEqual([expect.stringMatching(/item\[1\].*item\[0\]/)])
    const byLink: FeedInput = {
      ...clean,
      items: [
        { ...clean.items[0], id: undefined },
        { ...clean.items[0], id: undefined },
      ],
    }
    expect(lintInput(byLink, 'rss', { ignore: ['item-id'] })).toEqual([
      expect.stringMatching(/same id\/link/),
    ])
  })

  it('flags a date more than a day in the future, but not a small skew', () => {
    const future = withItem({ published: new Date('2026-07-03T00:00:00Z') })
    expect(lintInput(future, 'rss', { now })).toEqual([
      expect.stringMatching(/"published" is in the future/),
    ])
    expect(
      lintInput(withItem({ updated: new Date('2026-07-01T05:00:00Z') }), 'rss', { now }),
    ).toEqual([])
  })

  it('flags relative URLs in content and description, not absolute, fragment or mailto ones', () => {
    const relative = withItem({ content: '<img src="/a.png"><a href="post">x</a>' })
    expect(lintInput(relative, 'atom')).toEqual([
      expect.stringMatching(/"content" has 2 relative URL\(s\), e\.g\. "\/a\.png"/),
    ])
    expect(lintInput(withItem({ description: "<a href='x/y'>" }), 'rss')).toEqual([
      expect.stringMatching(/"description"/),
    ])
    const fine = withItem({
      content:
        '<a href="https://a.test/">a</a><a href="//a.test">b</a><a href="#top">c</a><a href="mailto:a@b.c">d</a>',
    })
    expect(lintInput(fine, 'atom')).toEqual([])
  })

  it('flags each relative srcset candidate, not absolute or data URLs', () => {
    const relative = withItem({
      content: '<img srcset="https://a.test/a.png 1x, /b.png 2x, c.png 3x">',
    })
    expect(lintInput(relative, 'atom')).toEqual([
      expect.stringMatching(/"content" has 2 relative URL\(s\), e\.g\. "\/b\.png"/),
    ])
    const fine = withItem({
      content: '<img srcset="data:image/png;base64,AAAA 1x, https://a.test/w_100,h_50/a.png 2x">',
    })
    expect(lintInput(fine, 'atom')).toEqual([])
  })

  it('flags only the URLs absolutizeContent leaves relative when it is set', () => {
    const withAbsolutize = (html: string): FeedInput => {
      const { items } = withItem({ content: html, description: html })
      return { options: { ...clean.options, absolutizeContent: true }, items }
    }
    const rewritten = '<a href="post">x</a><img src="/a.png" srcset="/a.png 1x, b.png 2x">'
    expect(lintInput(withAbsolutize(rewritten), 'rss')).toEqual([])
    // absolutizeHtml skips a value with an entity other than &amp;.
    expect(lintInput(withAbsolutize('<a href="/a&#47;b">x</a><a href="/c">y</a>'), 'rss')).toEqual([
      expect.stringMatching(/"content" has 1 relative URL\(s\), e\.g\. "\/a&#47;b"/),
      expect.stringMatching(/"description" has 1 relative URL/),
    ])
  })

  it('does not mistake attributes that merely end in src/href for URL attributes', () => {
    const lazy = withItem({ content: '<img data-src="/lazy.png" src="https://a.test/a.png">' })
    expect(lintInput(lazy, 'atom')).toEqual([])
    expect(lintInput(withItem({ content: '<a data-href="/x" nohref="/y">' }), 'atom')).toEqual([])
  })

  it('does not read "href=" written inside another attribute value, or in text, as a URL', () => {
    const quoted = withItem({
      content: '<img alt="see href=\'/x\'" src="https://a.test/a.png"><p>href="/y"</p>',
    })
    expect(lintInput(quoted, 'atom')).toEqual([])
  })

  it('flags an enclosure with no type or a zero length', () => {
    const noLength = withItem({ enclosure: { url: 'https://a.test/a.mp3', type: 'audio/mpeg' } })
    expect(lintInput(noLength, 'rss')).toEqual([expect.stringMatching(/no "length"/)])
    expect(lintInput(noLength, 'atom')).toEqual([])
    expect(lintInput(noLength, 'json')).toEqual([])
    const noType = withItem({ enclosure: { url: 'https://a.test/a.mp3', type: '', length: 5 } })
    for (const format of ['rss', 'atom', 'json'] as const) {
      expect(lintInput(noType, format)).toEqual([expect.stringMatching(/no "type"/)])
    }
    const ok = withItem({
      enclosure: { url: 'https://a.test/a.mp3', type: 'audio/mpeg', length: 5 },
    })
    expect(lintInput(ok, 'rss')).toEqual([])
  })
  it('warns when contentText is the only body of an RSS item', () => {
    const [first] = clean.items
    const input: FeedInput = { ...clean, items: [first, { ...first, id: '2', contentText: 'c' }] }

    expect(lintInput(input, 'rss')).toEqual([
      expect.stringMatching(/^item\[1\]: "contentText" is not emitted in RSS/),
    ])
    expect(lintInput(input, 'atom')).toEqual([])
    expect(lintInput(input, 'json')).toEqual([])
    expect(lintInput(input, 'rss', { ignore: ['item-body'] })).toEqual([])
  })

  it('does not warn about contentText when the RSS item has another body', () => {
    expect(lintInput(withItem({ contentText: 'c', content: '<p>c</p>' }), 'rss')).toEqual([])
    expect(lintInput(withItem({ contentText: 'c', description: 'd' }), 'rss')).toEqual([])
  })

  it('warns when RSS drops additional enclosures', () => {
    const input = withItem({
      enclosure: [
        { url: 'https://a.test/1.mp3', type: 'audio/mpeg', length: 100 },
        { url: 'https://a.test/2.mp3', type: 'audio/mpeg', length: 200 },
        { url: 'https://a.test/3.mp3', type: 'audio/mpeg', length: 300 },
      ],
    })

    expect(lintInput(input, 'rss')).toEqual([
      expect.stringMatching(/2 additional enclosure.*dropped in RSS/),
    ])
  })

  it('does not warn about additional enclosures in Atom or JSON Feed', () => {
    const input = withItem({
      enclosure: [
        { url: 'https://a.test/1.mp3', type: 'audio/mpeg', length: 100 },
        { url: 'https://a.test/2.mp3', type: 'audio/mpeg', length: 200 },
      ],
    })

    expect(lintInput(input, 'atom')).toEqual([])
    expect(lintInput(input, 'json')).toEqual([])
  })

  it('allows ignoring the additional enclosure warning', () => {
    const input = withItem({
      enclosure: [
        { url: 'https://a.test/1.mp3', type: 'audio/mpeg', length: 100 },
        { url: 'https://a.test/2.mp3', type: 'audio/mpeg', length: 200 },
      ],
    })

    expect(lintInput(input, 'rss', { ignore: ['enclosure'] })).toEqual([])
  })

  it('flags feed-level podcast text over its limit, with its path, length and limit', () => {
    const over = 'x'.repeat(129)
    const input: FeedInput = {
      ...clean,
      options: {
        ...clean.options,
        podcast: {
          image: 'https://example.com/cover.png',
          category: ['Tech'],
          explicit: false,
          txt: [{ value: 'ok' }, { value: 'x'.repeat(4001) }],
          funding: [{ url: 'https://example.com/fund', text: over }],
          person: [{ name: over }],
          location: { name: over },
          trailer: [{ title: over, url: '/t.mp3', pubDate: new Date('2026-01-01T00:00:00Z') }],
          updateFrequency: { text: over },
        },
      },
    }
    const warning = (path: string, length: number, max: number) =>
      `feed.podcast.${path} is ${length} characters — the Podcasting 2.0 docs ask for at most ${max}, and apps may truncate it`
    expect(lintInput(input, 'rss')).toEqual([
      warning('txt[1].value', 4001, 4000),
      warning('funding[0].text', 129, 128),
      warning('person[0].name', 129, 128),
      warning('location.name', 129, 128),
      warning('trailer[0].title', 129, 128),
      warning('updateFrequency.text', 129, 128),
    ])
    expect(lintInput(input, 'rss', { ignore: ['podcast-text-length'] })).toEqual([])
    expect(lintInput(input, 'atom')).toEqual([])
    expect(lintInput(input, 'json')).toEqual([])
  })

  // Every text is `extra` characters over its limit; `emoji` replaces the first one.
  const itemPodcast = (extra: number, emoji = ''): FeedInput => {
    const text = (max: number) => emoji + 'x'.repeat(max + extra - (emoji ? 1 : 0))
    return withItem({
      podcast: {
        txt: [{ value: text(4000) }],
        person: [{ name: text(128) }],
        location: { name: text(128) },
        soundbite: [{ startTime: 0, duration: 1, title: text(128) }],
        podcastSeason: { number: 1, name: text(128) },
        podcastEpisode: { number: 1, display: text(32) },
        alternateEnclosure: [
          { type: 'audio/mpeg', source: [{ uri: '/a.mp3' }] },
          { type: 'audio/mpeg', source: [{ uri: '/b.mp3' }], title: text(32) },
        ],
      },
    })
  }

  it('flags item-level podcast text over its limit', () => {
    const paths = [
      'txt[0].value is 4001',
      'person[0].name is 129',
      'location.name is 129',
      'soundbite[0].title is 129',
      'podcastSeason.name is 129',
      'podcastEpisode.display is 33',
      'alternateEnclosure[1].title is 33',
    ]
    expect(lintInput(itemPodcast(1), 'rss')).toEqual(
      paths.map((path) => expect.stringContaining(`item[0].podcast.${path} characters`)),
    )
  })

  it('accepts podcast text exactly at its limit, counting an emoji as one character', () => {
    expect(lintInput(itemPodcast(0), 'rss')).toEqual([])
    expect(lintInput(itemPodcast(0, '🎙'), 'rss')).toEqual([])
  })

  it('flags an overlong title and a title containing HTML', () => {
    expect(lintInput(withItem({ title: 'x'.repeat(151) }), 'rss')).toEqual([
      expect.stringMatching(/151 characters/),
    ])
    expect(lintInput(withItem({ title: 'a <b>bold</b> move' }), 'rss')).toEqual([
      expect.stringMatching(/HTML markup/),
    ])
    expect(lintInput(withItem({ title: '1 < 2 and 3 > 2' }), 'rss')).toEqual([])
  })

  it.each([
    ['Tips for <b>bold</b> text', true],
    ['Closing </p> only', true],
    ['An unclosed <a then a real <br>', true],
    ['a < b and c > d', false],
    ['x <3 y', false],
    ['unclosed <a', false],
  ])('tells markup in a title from plain "<" and ">": %s', (title, isMarkup) => {
    const { options, items } = clean
    const messages = lintInput({ options, items: [{ ...items[0], title }] }, 'rss')
    expect(messages.some((message) => message.includes('HTML markup'))).toBe(isMarkup)
  })

  it('suggests paging for a feed over 100 items, unless paging is set', () => {
    const many: FeedInput = {
      ...clean,
      items: Array.from({ length: 101 }, (_, i) => ({
        ...clean.items[0],
        id: `https://example.com/${i}`,
        link: `https://example.com/${i}`,
      })),
    }
    expect(lintInput(many, 'rss')).toEqual([expect.stringMatching(/101 items.*paging/)])
    const paged: FeedInput = {
      ...many,
      options: { ...many.options, paging: { next: 'https://example.com/?p=2' } },
    }
    expect(lintInput(paged, 'rss')).toEqual([])
  })

  it('skips ignored rules, including the pre-existing ones', () => {
    const bare: FeedInput = { options: { title: 't' }, items: [{ title: 'a' }] }
    const all = lintInput(bare, 'rss')
    const filtered = lintInput(bare, 'rss', { ignore: ['feed-description', 'item-author'] })
    expect(all.length - filtered.length).toBe(2)
    expect(filtered.join('\n')).not.toMatch(/"description"|"author"/)
  })
})
