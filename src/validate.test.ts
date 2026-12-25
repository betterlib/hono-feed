import { describe, expect, it } from 'vitest'
import type { FeedInput } from './types'
import { validateInput } from './validate'

const valid: FeedInput = {
  options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
  items: [
    {
      title: 'a',
      link: 'https://example.com/1',
      description: 'd',
      published: new Date('2026-06-29T00:00:00Z'),
    },
  ],
}

describe('validateInput', () => {
  it('passes a valid feed for every format', () => {
    expect(() => validateInput(valid, 'rss')).not.toThrow()
    expect(() => validateInput(valid, 'atom')).not.toThrow()
    expect(() => validateInput(valid, 'json')).not.toThrow()
  })

  it('accepts an item without a title when RSS gets a description instead', () => {
    const item = { link: 'https://example.com/1', published: new Date('2026-01-01T00:00:00Z') }
    const withItem = (fields: object): FeedInput => ({ ...valid, items: [{ ...item, ...fields }] })
    for (const title of [undefined, '']) {
      for (const format of ['rss', 'atom', 'json'] as const) {
        expect(() => validateInput(withItem({ title, description: 'd' }), format)).not.toThrow()
      }
      expect(() => validateInput(withItem({ title, content: '<p>c</p>' }), 'rss')).toThrow(
        new TypeError(
          'hono-feed: RSS item[0] requires "title" or "description" ("content" is not enough)',
        ),
      )
      expect(() => validateInput(withItem({ title, content: '<p>c</p>' }), 'atom')).not.toThrow()
      expect(() => validateInput(withItem({ title, content: '<p>c</p>' }), 'json')).not.toThrow()
    }
  })

  it('requires a feed title, and a string for an item title', () => {
    expect(() => validateInput({ options: { title: '' }, items: [] }, 'rss')).toThrow(TypeError)
    expect(() =>
      validateInput(
        {
          options: { title: 't', link: 'https://example.com/' },
          items: [{ title: null as never, description: 'd' }],
        },
        'rss',
      ),
    ).toThrow(new TypeError('hono-feed: item[0] "title" must be a string'))
  })

  it('rejects invalid dates', () => {
    const bad = {
      options: { title: 't', link: 'https://example.com/' },
      items: [{ title: 'a', published: new Date('nope') }],
    }
    expect(() => validateInput(bad, 'rss')).toThrow(/valid Date/)
  })

  it('rejects an invalid feed-level "published" date', () => {
    const bad: FeedInput = {
      options: { title: 't', link: 'https://example.com/', published: new Date('nope') },
      items: [],
    }
    expect(() => validateInput(bad, 'rss')).toThrow(/feed\.published.*valid Date/)
  })

  it('rejects an invalid podcast updateFrequency dtstart', () => {
    const bad: FeedInput = {
      options: {
        title: 't',
        link: 'https://example.com/',
        podcast: { updateFrequency: { text: 'Weekly', dtstart: new Date('nope') } },
      },
      items: [],
    }
    expect(() => validateInput(bad, 'rss')).toThrow(
      /feed\.podcast\.updateFrequency\.dtstart.*valid Date/,
    )
  })

  it.each([
    [{ remoteItem: [{ feedGuid: 'a' }, { feedGuid: '' }] }, /podcast\.remoteItem\[1\]\.feedGuid/],
    [{ podroll: [{ feedGuid: '' }] }, /podcast\.podroll\[0\]\.feedGuid/],
    [{ publisher: { feedGuid: '' } }, /podcast\.publisher\.feedGuid/],
  ])('rejects a podcast relation without a feedGuid: %j', (podcast, message) => {
    const input = { options: { title: 't', link: 'https://example.com/', podcast }, items: [] }
    expect(() => validateInput(input, 'rss')).toThrow(message)
  })

  it('rejects an invalid podcast trailer pubDate', () => {
    const bad: FeedInput = {
      options: {
        title: 't',
        link: 'https://example.com/',
        podcast: {
          trailer: [
            {
              title: 'Trailer',
              url: 'https://example.com/trailer.mp3',
              pubDate: new Date('nope'),
            },
          ],
        },
      },
      items: [],
    }

    expect(() => validateInput(bad, 'rss')).toThrow(
      /feed\.podcast\.trailer\[0\]\.pubDate.*valid Date/,
    )
  })

  it.each([
    ['no type', { type: '' }, /alternateEnclosure\[1\]\.type is required/],
    ['no source', { source: [] }, /alternateEnclosure\[1\]\.source requires at least one/],
    ['a source without a uri', { source: [{ uri: '' }] }, /source requires.*"uri"/],
    ['an empty integrity', { integrity: { type: 'sri', value: '' } }, /integrity\.value/],
    ['a fractional length', { length: 1.5 }, /alternateEnclosure\[1\]\.length/],
    ['a negative bitrate', { bitrate: -1 }, /alternateEnclosure\[1\]\.bitrate/],
    ['a fractional height', { height: 1.5 }, /alternateEnclosure\[1\]\.height/],
  ] as const)('rejects a podcast alternateEnclosure with %s', (_, broken, message) => {
    const valid = {
      type: 'audio/opus',
      bitrate: 160707.74,
      source: [{ uri: 'https://example.com/a.opus' }],
    }
    const withAlternates = (second: object): FeedInput => ({
      options: { title: 't', link: 'https://example.com/' },
      items: [{ title: 'a', podcast: { alternateEnclosure: [valid, { ...valid, ...second }] } }],
    })
    expect(() => validateInput(withAlternates({}), 'rss')).not.toThrow()
    expect(() => validateInput(withAlternates(broken), 'rss')).toThrow(message)
  })

  it('accepts a valid podcast trailer pubDate', () => {
    const good: FeedInput = {
      options: {
        title: 't',
        link: 'https://example.com/',
        podcast: {
          trailer: [
            {
              title: 'Trailer',
              url: 'https://example.com/trailer.mp3',
              pubDate: new Date('2026-06-29T00:00:00Z'),
            },
          ],
        },
      },
      items: [],
    }

    expect(() => validateInput(good, 'rss')).not.toThrow()
  })

  describe('required podcast fields', () => {
    const person = { name: 'Alice', role: 'host' }
    const license = { identifier: 'CC-BY-4.0' }
    const funding = { url: 'https://example.com/fund' }
    const transcript = { url: 'https://example.com/1.vtt', type: 'text/vtt' }
    const soundbite = { startTime: 0, duration: 30 }
    const trailer = {
      title: 'Trailer',
      url: 'https://example.com/trailer.mp3',
      pubDate: new Date('2026-06-29T00:00:00Z'),
    }
    const image = { href: 'https://example.com/a.jpg', alt: 'x' }
    const images = { srcset: 'https://example.com/a-320.jpg 320w' }
    const location = { name: 'Austin', geo: 'geo:30.2672,97.7431' }
    const txt = { value: 'S6lpp', purpose: 'verify' }
    const social = { protocol: 'activitypub', uri: 'https://example.com/@pod/1' }
    const chapters = { url: 'https://example.com/chapters.json' }
    const chat = { server: 'irc.zeronode.net', protocol: 'irc' }
    const updateFrequency = { text: 'Daily', complete: true }
    const podcastOwner = { name: 'Alice', email: 'alice@example.com' }
    const category = { text: 'Society & Culture', subcategory: 'Documentary' }
    const onFeed = (podcast: object): FeedInput => ({
      ...valid,
      options: { ...valid.options, podcast },
    })
    const onItem = (podcast: object): FeedInput => ({
      ...valid,
      items: [{ ...valid.items[0], podcast }],
    })

    // The bad entry of each list comes second, so the index in the message is checked too.
    const cases: Array<{ path: string; build: (missing: object) => FeedInput }> = [
      {
        path: 'feed.podcast.person[1].name',
        build: (missing) => onFeed({ person: [person, { ...person, ...missing }] }),
      },
      {
        path: 'item[0].podcast.person[1].name',
        build: (missing) => onItem({ person: [person, { ...person, ...missing }] }),
      },
      {
        path: 'feed.podcast.license.identifier',
        build: (missing) => onFeed({ license: { ...license, ...missing } }),
      },
      {
        path: 'item[0].podcast.license.identifier',
        build: (missing) => onItem({ license: { ...license, ...missing } }),
      },
      {
        path: 'feed.podcast.funding[1].url',
        build: (missing) => onFeed({ funding: [funding, { ...funding, ...missing }] }),
      },
      ...['url', 'type'].map((field) => ({
        path: `item[0].podcast.transcript[1].${field}`,
        build: (missing: object) =>
          onItem({ transcript: [transcript, { ...transcript, ...missing }] }),
      })),
      ...['startTime', 'duration'].map((field) => ({
        path: `item[0].podcast.soundbite[1].${field}`,
        build: (missing: object) =>
          onItem({ soundbite: [soundbite, { ...soundbite, ...missing }] }),
      })),
      ...['title', 'url', 'pubDate'].map((field) => ({
        path: `feed.podcast.trailer[1].${field}`,
        build: (missing: object) => onFeed({ trailer: [trailer, { ...trailer, ...missing }] }),
      })),
      ...(
        [
          ['feed', onFeed],
          ['item[0]', onItem],
        ] as const
      ).flatMap(([owner, on]) => [
        {
          path: `${owner}.podcast.podcastImage[1].href`,
          build: (missing: object) => on({ podcastImage: [image, { ...image, ...missing }] }),
        },
        {
          path: `${owner}.podcast.location.name`,
          build: (missing: object) => on({ location: { ...location, ...missing } }),
        },
        ...['server', 'protocol'].map((field) => ({
          path: `${owner}.podcast.chat.${field}`,
          build: (missing: object) => on({ chat: { ...chat, ...missing } }),
        })),
        {
          path: `${owner}.podcast.location[1].name`,
          build: (missing: object) => on({ location: [location, { ...location, ...missing }] }),
        },
        {
          path: `${owner}.podcast.txt[1].value`,
          build: (missing: object) => on({ txt: [txt, { ...txt, ...missing }] }),
        },
        {
          path: `${owner}.podcast.images.srcset`,
          build: (missing: object) => on({ images: { ...images, ...missing } }),
        },
        ...['protocol', 'uri'].map((field) => ({
          path: `${owner}.podcast.socialInteract[1].${field}`,
          build: (missing: object) => on({ socialInteract: [social, { ...social, ...missing }] }),
        })),
      ]),
      {
        path: 'item[0].podcast.chapters.url',
        build: (missing) => onItem({ chapters: { ...chapters, ...missing } }),
      },
      {
        path: 'feed.podcast.updateFrequency.text',
        build: (missing) => onFeed({ updateFrequency: { ...updateFrequency, ...missing } }),
      },
      ...['name', 'email'].map((field) => ({
        path: `feed.podcast.owner.${field}`,
        build: (missing: object) => onFeed({ owner: { ...podcastOwner, ...missing } }),
      })),
      {
        path: 'feed.podcast.category[1].text',
        build: (missing) => onFeed({ category: ['Technology', { ...category, ...missing }] }),
      },
    ]

    for (const { path, build } of cases) {
      it(`rejects a missing ${path}`, () => {
        const field = path.slice(path.lastIndexOf('.') + 1)
        expect(() => validateInput(build({ [field]: undefined }), 'rss')).toThrow(
          new TypeError(`hono-feed: ${path} is required`),
        )
        expect(() => validateInput(build({}), 'rss')).not.toThrow()
      })
    }

    it.each([undefined, null, 'no'])('rejects podcastBlock[].blocked: %s', (blocked) => {
      expect(() =>
        validateInput(onFeed({ podcastBlock: [{ blocked: false }, { blocked, id: 'x' }] }), 'rss'),
      ).toThrow(new TypeError('hono-feed: feed.podcast.podcastBlock[1].blocked must be a boolean'))
    })

    it('accepts a disabled socialInteract without a uri', () => {
      const disabled = { socialInteract: [{ protocol: 'disabled' }] }
      expect(() => validateInput(onFeed(disabled), 'rss')).not.toThrow()
      expect(() => validateInput(onItem(disabled), 'rss')).not.toThrow()
    })

    it('rejects an empty string like a missing field', () => {
      expect(() => validateInput(onItem({ person: [{ name: '' }] }), 'rss')).toThrow(
        /item\[0\]\.podcast\.person\[0\]\.name is required/,
      )
      expect(() => validateInput(onFeed({ funding: [{ url: '' }] }), 'rss')).toThrow(
        /feed\.podcast\.funding\[0\]\.url is required/,
      )
    })
  })

  it('requires link or feedUrl for RSS (channel <link> is mandatory)', () => {
    expect(() => validateInput({ options: { title: 't' }, items: [] }, 'rss')).toThrow(
      /RSS feed requires "link"/,
    )
    expect(() =>
      validateInput(
        { options: { title: 't', feedUrl: 'https://example.com/feed' }, items: [] },
        'rss',
      ),
    ).not.toThrow()
  })

  it('enforces Atom id/updated requirements only for atom', () => {
    expect(() => validateInput({ options: { title: 't' }, items: [] }, 'atom')).toThrow(
      /Atom feed requires/,
    )
    const noId = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [{ title: 'a' }],
    }
    expect(() => validateInput(noId, 'atom')).toThrow(/Atom item/)
    expect(() => validateInput(noId, 'rss')).not.toThrow()
  })

  it('requires the feed-level Atom id to be an absolute IRI (RFC 4287 §4.2.6)', () => {
    const slugFeedId: FeedInput = {
      options: {
        title: 't',
        link: 'https://example.com/',
        id: 'not-an-iri',
        author: { name: 'a' },
      },
      items: [],
    }
    expect(() => validateInput(slugFeedId, 'atom')).toThrow(/absolute IRI/)
    expect(() => validateInput(slugFeedId, 'rss')).not.toThrow()

    const urnFeedId = {
      ...slugFeedId,
      options: {
        ...slugFeedId.options,
        id: 'urn:uuid:1225c695-cfb8',
        updated: new Date('2026-06-29T00:00:00Z'),
      },
    }
    expect(() => validateInput(urnFeedId, 'atom')).not.toThrow()
  })

  it('requires an Atom item to carry updated or published', () => {
    const noDate: FeedInput = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [{ title: 'a', id: 'https://example.com/1', link: 'https://example.com/1' }],
    }
    expect(() => validateInput(noDate, 'atom')).toThrow(/requires "updated" \(or "published"\)/)
    expect(() => validateInput(noDate, 'rss')).not.toThrow()

    const withPublished = {
      ...noDate,
      items: [{ ...noDate.items[0], published: new Date('2026-06-29T00:00:00Z') }],
    }
    expect(() => validateInput(withPublished, 'atom')).not.toThrow()
  })

  it('requires an Atom author on the feed or on every item (RFC 4287 §4.1.1)', () => {
    const noAuthor: FeedInput = {
      options: { title: 't', link: 'https://example.com/' },
      items: [
        { title: 'a', link: 'https://example.com/1', updated: new Date('2026-06-29T00:00:00Z') },
      ],
    }
    expect(() => validateInput(noAuthor, 'atom')).toThrow(/requires an "author"/)
    expect(() => validateInput(noAuthor, 'rss')).not.toThrow()

    const itemAuthor = {
      ...noAuthor,
      items: [{ ...noAuthor.items[0], author: { name: 'a' } }],
    }
    expect(() => validateInput(itemAuthor, 'atom')).not.toThrow()

    const emptyAuthorArray = {
      ...noAuthor,
      items: [{ ...noAuthor.items[0], author: [] }],
    }
    expect(() => validateInput(emptyAuthorArray, 'atom')).toThrow(/requires an "author"/)

    const nonEmptyAuthorArray = {
      ...noAuthor,
      items: [{ ...noAuthor.items[0], author: [{ name: 'a' }] }],
    }
    expect(() => validateInput(nonEmptyAuthorArray, 'atom')).not.toThrow()

    // A feed-level author array satisfies the rule too, but an empty one doesn't count — matching the item-level array checks above.
    const feedAuthorArray = {
      ...noAuthor,
      options: { ...noAuthor.options, author: [{ name: 'a' }] },
    }
    expect(() => validateInput(feedAuthorArray, 'atom')).not.toThrow()

    const emptyFeedAuthorArray = { ...noAuthor, options: { ...noAuthor.options, author: [] } }
    expect(() => validateInput(emptyFeedAuthorArray, 'atom')).toThrow(/requires an "author"/)
  })

  it('requires Atom ids to be absolute IRIs (RFC 4287 §4.2.6)', () => {
    const slugId = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [
        {
          title: 'a',
          id: 'post-1',
          link: 'https://example.com/1',
          updated: new Date('2026-06-29T00:00:00Z'),
        },
      ],
    }
    expect(() => validateInput(slugId, 'atom')).toThrow(/absolute IRI/)
    expect(() => validateInput(slugId, 'rss')).not.toThrow()

    const urnId = { ...slugId, items: [{ ...slugId.items[0], id: 'urn:uuid:1225c695-cfb8' }] }
    expect(() => validateInput(urnId, 'atom')).not.toThrow()
  })

  it('requires link or content per Atom entry (RFC 4287 §4.1.2)', () => {
    const bare = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [
        {
          title: 'a',
          id: 'https://example.com/1',
          updated: new Date('2026-06-29T00:00:00Z'),
        },
      ],
    }
    expect(() => validateInput(bare, 'atom')).toThrow(
      /requires "link" \(or "content" or "contentText"\)/,
    )
    const withContent = { ...bare, items: [{ ...bare.items[0], content: '<p>b</p>' }] }
    expect(() => validateInput(withContent, 'atom')).not.toThrow()
    const withText = { ...bare, items: [{ ...bare.items[0], contentText: 'b' }] }
    expect(() => validateInput(withText, 'atom')).not.toThrow()
  })

  it('requires id/link and content/description per JSON Feed item', () => {
    const noId = {
      options: { title: 't', link: 'https://example.com/' },
      items: [{ title: 'a', content: '<p>b</p>' }],
    }
    expect(() => validateInput(noId, 'json')).toThrow(/requires "id"/)

    const noBody = {
      options: { title: 't', link: 'https://example.com/' },
      items: [{ title: 'a', link: 'https://example.com/1' }],
    }
    expect(() => validateInput(noBody, 'json')).toThrow(/requires "content"/)
    expect(() => validateInput(noBody, 'rss')).not.toThrow()

    const textOnly = { ...noBody, items: [{ ...noBody.items[0], contentText: 'b' }] }
    expect(() => validateInput(textOnly, 'json')).not.toThrow()
  })

  it('requires updated for an Atom feed with no items', () => {
    const empty = {
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [],
    }
    expect(() => validateInput(empty, 'atom')).toThrow(/requires "updated"/)
    expect(() =>
      validateInput(
        { ...empty, options: { ...empty.options, updated: new Date('2026-06-29T00:00:00Z') } },
        'atom',
      ),
    ).not.toThrow()
  })

  it('rejects paging.complete and paging.archive both set (RFC 5005 §2/§4 are mutually exclusive)', () => {
    const bothSet: FeedInput = {
      options: {
        title: 't',
        link: 'https://example.com/',
        paging: { complete: true, archive: true },
      },
      items: [],
    }
    expect(() => validateInput(bothSet, 'rss')).toThrow(/mutually exclusive/)
  })

  it('allows paging.complete or paging.archive set alone', () => {
    const completeOnly: FeedInput = {
      options: { title: 't', link: 'https://example.com/', paging: { complete: true } },
      items: [],
    }
    expect(() => validateInput(completeOnly, 'rss')).not.toThrow()

    const archiveOnly: FeedInput = {
      options: { title: 't', link: 'https://example.com/', paging: { archive: true } },
      items: [],
    }
    expect(() => validateInput(archiveOnly, 'rss')).not.toThrow()
  })

  it('rejects skipHours values outside 0-23', () => {
    const tooHigh: FeedInput = {
      options: { title: 't', link: 'https://example.com/', skipHours: [24] },
      items: [],
    }
    expect(() => validateInput(tooHigh, 'rss')).toThrow(/skipHours/)

    const negative: FeedInput = {
      options: { title: 't', link: 'https://example.com/', skipHours: [-1] },
      items: [],
    }
    expect(() => validateInput(negative, 'rss')).toThrow(/skipHours/)

    const nonInteger: FeedInput = {
      options: { title: 't', link: 'https://example.com/', skipHours: [1.5] },
      items: [],
    }
    expect(() => validateInput(nonInteger, 'rss')).toThrow(/skipHours/)
  })

  it('allows skipHours values within 0-23, including the boundaries', () => {
    const valid: FeedInput = {
      options: { title: 't', link: 'https://example.com/', skipHours: [0, 23] },
      items: [],
    }
    expect(() => validateInput(valid, 'rss')).not.toThrow()
  })

  it('rejects a negative or non-integer ttl', () => {
    const negative: FeedInput = {
      options: { title: 't', link: 'https://example.com/', ttl: -5 },
      items: [],
    }
    expect(() => validateInput(negative, 'rss')).toThrow(/"ttl"/)

    const nonInteger: FeedInput = {
      options: { title: 't', link: 'https://example.com/', ttl: 1.5 },
      items: [],
    }
    expect(() => validateInput(nonInteger, 'rss')).toThrow(/"ttl"/)
  })

  it('allows a non-negative integer ttl, including zero', () => {
    const valid: FeedInput = {
      options: { title: 't', link: 'https://example.com/', ttl: 0 },
      items: [],
    }
    expect(() => validateInput(valid, 'rss')).not.toThrow()
  })

  it('requires both title and url on an item source', () => {
    const withSource = (source: { title: string; url: string }): FeedInput => ({
      options: { title: 't', link: 'https://example.com/' },
      items: [{ title: 'a', link: 'https://example.com/1', source }],
    })
    expect(() =>
      validateInput(withSource({ title: '', url: 'https://o.example/f' }), 'rss'),
    ).toThrow(/item\[0\] "source" requires both "title" and "url"/)
    expect(() => validateInput(withSource({ title: 'T', url: '' }), 'rss')).toThrow(/"source"/)
    expect(() =>
      validateInput(withSource({ title: 'T', url: 'https://o.example/f' }), 'rss'),
    ).not.toThrow()
  })

  it('validates optional Atom source id and updated', () => {
    const withSource = (source: {
      title: string
      url: string
      id?: string
      updated?: Date
    }): FeedInput => ({
      options: { title: 't', link: 'https://example.com/', author: { name: 'a' } },
      items: [
        {
          title: 'a',
          link: 'https://example.com/1',
          updated: new Date('2026-12-01T00:00:00Z'),
          source,
        },
      ],
    })
    const base = { title: 'T', url: 'https://o.example/f' }
    expect(() => validateInput(withSource({ ...base, id: 'relative-id' }), 'atom')).toThrow(
      /item\[0\] "source.id" must be an absolute IRI/,
    )
    expect(() =>
      validateInput(withSource({ ...base, updated: new Date('invalid') }), 'atom'),
    ).toThrow(/item\[0\].source.updated must be a valid Date/)
    expect(() =>
      validateInput(
        withSource({
          ...base,
          id: 'urn:uuid:original-feed',
          updated: new Date('2026-12-01T00:00:00Z'),
        }),
        'atom',
      ),
    ).not.toThrow()
    expect(() => validateInput(withSource({ ...base, id: 'relative-id' }), 'rss')).not.toThrow()
  })

  it('requires a url on every enclosure, in every format', () => {
    const withEnclosures = (enclosure: { url: string; type: string }[]): FeedInput => ({
      ...valid,
      items: [{ ...valid.items[0], enclosure }],
    })
    const bad = withEnclosures([
      { url: 'https://example.com/a.mp3', type: 'audio/mpeg' },
      { url: '', type: 'audio/mpeg' },
    ])
    for (const format of ['rss', 'atom', 'json'] as const) {
      expect(() => validateInput(bad, format)).toThrow(/item\[0\] "enclosure" requires a "url"/)
    }
    expect(() =>
      validateInput(withEnclosures([{ url: '/a.mp3', type: 'audio/mpeg' }]), 'rss'),
    ).not.toThrow()
  })

  describe('numeric field validation', () => {
    for (const field of ['podcastSeason', 'podcastEpisode'] as const) {
      it(`requires a number when ${field} is present`, () => {
        const input = {
          ...valid,
          items: [{ ...valid.items[0], podcast: { [field]: {} } }],
        }
        const validate = () => validateInput(input, 'rss')
        expect(validate).toThrow(TypeError)
        expect(validate).toThrow(`item[0].podcast.${field}.number`)
      })
    }

    const baseTrailer = {
      title: 'Trailer',
      url: 'https://example.com/trailer.mp3',
      pubDate: new Date('2026-06-29T00:00:00Z'),
    }

    const integerCases: Array<{
      name: string
      pattern: RegExp
      build: (value: number) => FeedInput
    }> = [
      {
        name: 'feed.links[].length',
        pattern: /feed\.links\[0\]\.length/,
        build: (v) => ({
          ...valid,
          options: {
            ...valid.options,
            links: [{ rel: 'related', href: 'https://a.test', length: v }],
          },
        }),
      },
      {
        name: 'item[].links[].length',
        pattern: /item\[0\]\.links\[0\]\.length/,
        build: (v) => ({
          ...valid,
          items: [
            { ...valid.items[0], links: [{ rel: 'related', href: 'https://a.test', length: v }] },
          ],
        }),
      },
      {
        name: 'enclosure.length',
        pattern: /item\[0\]\.enclosure\[0\]\.length/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              enclosure: { url: 'https://a.test/a.mp3', type: 'audio/mpeg', length: v },
            },
          ],
        }),
      },
      {
        name: 'media.thumbnails[].width',
        pattern: /item\[0\]\.media\.thumbnails\[0\]\.width/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              media: { thumbnails: [{ url: 'https://a.test/t.jpg', width: v }] },
            },
          ],
        }),
      },
      {
        name: 'media.thumbnails[].height',
        pattern: /item\[0\]\.media\.thumbnails\[0\]\.height/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              media: { thumbnails: [{ url: 'https://a.test/t.jpg', height: v }] },
            },
          ],
        }),
      },
      {
        name: 'media.contents[].width',
        pattern: /item\[0\]\.media\.contents\[0\]\.width/,
        build: (v) => ({
          ...valid,
          items: [
            { ...valid.items[0], media: { contents: [{ url: 'https://a.test/v.mp4', width: v }] } },
          ],
        }),
      },
      {
        name: 'media.contents[].height',
        pattern: /item\[0\]\.media\.contents\[0\]\.height/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              media: { contents: [{ url: 'https://a.test/v.mp4', height: v }] },
            },
          ],
        }),
      },
      {
        name: 'media.contents[].fileSize',
        pattern: /item\[0\]\.media\.contents\[0\]\.fileSize/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              media: { contents: [{ url: 'https://a.test/v.mp4', fileSize: v }] },
            },
          ],
        }),
      },
      {
        name: 'feed.podcast.trailer[].length',
        pattern: /feed\.podcast\.trailer\[0\]\.length/,
        build: (v) => ({
          ...valid,
          options: { ...valid.options, podcast: { trailer: [{ ...baseTrailer, length: v }] } },
        }),
      },
      {
        name: 'feed.podcast.trailer[].season',
        pattern: /feed\.podcast\.trailer\[0\]\.season/,
        build: (v) => ({
          ...valid,
          options: { ...valid.options, podcast: { trailer: [{ ...baseTrailer, season: v }] } },
        }),
      },
      {
        name: 'feed.podcast.socialInteract[].priority',
        pattern: /feed\.podcast\.socialInteract\[0\]\.priority/,
        build: (v) => ({
          ...valid,
          options: {
            ...valid.options,
            podcast: {
              socialInteract: [
                { protocol: 'activitypub', uri: 'https://example.com/1', priority: v },
              ],
            },
          },
        }),
      },
      {
        name: 'item[].podcast.episode',
        pattern: /item\[0\]\.podcast\.episode/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { episode: v } }],
        }),
      },
      {
        name: 'item[].podcast.season',
        pattern: /item\[0\]\.podcast\.season/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { season: v } }],
        }),
      },
      {
        name: 'item[].podcast.podcastSeason.number',
        pattern: /item\[0\]\.podcast\.podcastSeason\.number/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { podcastSeason: { number: v } } }],
        }),
      },
      {
        name: 'item[].podcast.socialInteract[].priority',
        pattern: /item\[0\]\.podcast\.socialInteract\[0\]\.priority/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              podcast: {
                socialInteract: [
                  { protocol: 'activitypub', uri: 'https://example.com/1', priority: v },
                ],
              },
            },
          ],
        }),
      },
      {
        name: 'feed.podcast.podcastImage[].width',
        pattern: /feed\.podcast\.podcastImage\[0\]\.width/,
        build: (v) => ({
          ...valid,
          options: {
            ...valid.options,
            podcast: { podcastImage: { href: 'https://a.test/i.jpg', width: v } },
          },
        }),
      },
      {
        name: 'feed.podcast.podcastImage[].height',
        pattern: /feed\.podcast\.podcastImage\[0\]\.height/,
        build: (v) => ({
          ...valid,
          options: {
            ...valid.options,
            podcast: { podcastImage: { href: 'https://a.test/i.jpg', height: v } },
          },
        }),
      },
      {
        name: 'item[].podcast.podcastImage[].width',
        pattern: /item\[0\]\.podcast\.podcastImage\[0\]\.width/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              podcast: { podcastImage: [{ href: 'https://a.test/i.jpg', width: v }] },
            },
          ],
        }),
      },
      {
        name: 'item[].podcast.podcastImage[].height',
        pattern: /item\[0\]\.podcast\.podcastImage\[0\]\.height/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              podcast: { podcastImage: [{ href: 'https://a.test/i.jpg', height: v }] },
            },
          ],
        }),
      },
    ]

    for (const { name, pattern, build } of integerCases) {
      it(`rejects invalid integers for ${name} and accepts 0 and positive integers`, () => {
        for (const bad of [
          Number.NaN,
          Number.POSITIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
          -1,
          1.5,
        ]) {
          expect(() => validateInput(build(bad), 'rss')).toThrow(pattern)
        }
        expect(() => validateInput(build(0), 'rss')).not.toThrow()
        expect(() => validateInput(build(42), 'rss')).not.toThrow()
      })
    }

    const finiteCases: Array<{
      name: string
      pattern: RegExp
      build: (value: number) => FeedInput
    }> = [
      {
        name: 'media.contents[].duration',
        pattern: /item\[0\]\.media\.contents\[0\]\.duration/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              media: { contents: [{ url: 'https://a.test/v.mp4', duration: v }] },
            },
          ],
        }),
      },
      {
        name: 'enclosure.duration',
        pattern: /item\[0\]\.enclosure\[0\]\.duration/,
        build: (v) => ({
          ...valid,
          items: [
            {
              ...valid.items[0],
              enclosure: { url: 'https://a.test/a.mp3', type: 'audio/mpeg', duration: v },
            },
          ],
        }),
      },
      {
        name: 'item[].podcast.duration',
        pattern: /item\[0\]\.podcast\.duration/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { duration: v } }],
        }),
      },
      {
        name: 'item[].podcast.podcastEpisode.number',
        pattern: /item\[0\]\.podcast\.podcastEpisode\.number/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { podcastEpisode: { number: v } } }],
        }),
      },
      {
        name: 'item[].podcast.soundbite[].startTime',
        pattern: /item\[0\]\.podcast\.soundbite\[0\]\.startTime/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { soundbite: [{ startTime: v, duration: 10 }] } }],
        }),
      },
      {
        name: 'item[].podcast.soundbite[].duration',
        pattern: /item\[0\]\.podcast\.soundbite\[0\]\.duration/,
        build: (v) => ({
          ...valid,
          items: [{ ...valid.items[0], podcast: { soundbite: [{ startTime: 0, duration: v }] } }],
        }),
      },
    ]

    for (const { name, pattern, build } of finiteCases) {
      it(`rejects non-finite and negative values for ${name} while allowing decimals`, () => {
        for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0.5]) {
          expect(() => validateInput(build(bad), 'rss')).toThrow(pattern)
        }
        expect(() => validateInput(build(0), 'rss')).not.toThrow()
        expect(() => validateInput(build(12.5), 'rss')).not.toThrow()
        expect(() => validateInput(build(42), 'rss')).not.toThrow()
      })
    }

    it('rejects non-finite values for ttl and skipHours', () => {
      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(() =>
          validateInput(
            { options: { title: 't', link: 'https://example.com/', ttl: bad }, items: [] },
            'rss',
          ),
        ).toThrow(/"ttl"/)
        expect(() =>
          validateInput(
            { options: { title: 't', link: 'https://example.com/', skipHours: [bad] }, items: [] },
            'rss',
          ),
        ).toThrow(/skipHours/)
      }
    })
  })
})
