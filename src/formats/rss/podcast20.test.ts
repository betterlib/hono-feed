import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PodcastBlock, PodcastChat, PodcastSoundbite, PodcastTxt } from '../../index'
import type { FeedInput, ItemPodcast } from '../../types'
import { toRSS } from './index'

const NS = 'xmlns:podcast="https://podcastindex.org/namespace/1.0"'

const withFeed = (podcast: NonNullable<FeedInput['options']['podcast']>): FeedInput => ({
  options: { title: 't', link: 'https://example.com/', podcast },
  items: [{ title: 'a', link: 'https://example.com/1' }],
})
const withItem = (podcast: ItemPodcast): FeedInput => ({
  options: { title: 't', link: 'https://example.com/' },
  items: [{ title: 'a', link: 'https://example.com/1', podcast }],
})

describe('Podcasting 2.0 shared elements (feed and item level)', () => {
  const shared = {
    person: [
      {
        name: 'Ann Host',
        role: 'host',
        group: 'cast',
        img: '/ann.jpg',
        href: 'https://example.com/ann',
      },
      { name: 'Bob & Guest' },
    ],
    license: { identifier: 'CC-BY-4.0', url: '/license' },
    location: { name: 'Austin, TX', geo: 'geo:30.2672,-97.7431', osm: 'R113314' },
    images: { srcset: 'https://x.test/a-320.jpg 320w, https://x.test/a-640.jpg 640w' },
    socialInteract: [
      {
        protocol: 'activitypub',
        uri: 'https://mastodon.example/@show/1',
        accountId: '@show@mastodon.example',
        accountUrl: 'https://mastodon.example/@show',
        priority: 1,
      },
      { protocol: 'disabled' },
    ],
  }
  const expected = [
    '<podcast:person role="host" group="cast" img="https://example.com/ann.jpg" href="https://example.com/ann">Ann Host</podcast:person>',
    '<podcast:person>Bob &amp; Guest</podcast:person>',
    '<podcast:license url="https://example.com/license">CC-BY-4.0</podcast:license>',
    '<podcast:location geo="geo:30.2672,-97.7431" osm="R113314">Austin, TX</podcast:location>',
    '<podcast:images srcset="https://x.test/a-320.jpg 320w, https://x.test/a-640.jpg 640w"/>',
    '<podcast:socialInteract protocol="activitypub" uri="https://mastodon.example/@show/1" accountId="@show@mastodon.example" accountUrl="https://mastodon.example/@show" priority="1"/>',
    '<podcast:socialInteract protocol="disabled"/>',
  ]
  const opts = { baseUrl: 'https://example.com' }

  it('emits them at feed level, absolutized, and declares xmlns:podcast', () => {
    const out = toRSS(withFeed(shared), opts)
    expect(out).toContain(NS)
    for (const fragment of expected) expect(out).toContain(fragment)
  })

  it('emits them at item level, absolutized, and declares xmlns:podcast', () => {
    const out = toRSS(withItem(shared), opts)
    expect(out).toContain(NS)
    for (const fragment of expected) expect(out).toContain(fragment)
  })
})

describe('podcast:image', () => {
  const podcastImage = [
    {
      href: '/square.jpg',
      alt: 'An antenna & "waves"',
      aspectRatio: '1/1',
      width: 1500,
      height: 1500,
      type: 'image/jpeg',
      purpose: 'artwork social',
    },
    { href: 'https://cdn.example/wide.mp4', type: 'video/mp4' },
  ]
  const expected = [
    '<podcast:image href="https://example.com/square.jpg" alt="An antenna &amp; &quot;waves&quot;" aspect-ratio="1/1" width="1500" height="1500" type="image/jpeg" purpose="artwork social"/>',
    '<podcast:image href="https://cdn.example/wide.mp4" type="video/mp4"/>',
  ].join('')
  const opts = { baseUrl: 'https://example.com' }

  it.each([
    ['feed', withFeed({ podcastImage })],
    ['item', withItem({ podcastImage })],
  ])('emits one element per entry in order at %s level', (_level, input) => {
    const out = toRSS(input, opts)
    expect(out).toContain(NS)
    expect(out).toContain(expected)
  })

  it('accepts a single image, independently of itunes:image', () => {
    const out = toRSS(withItem({ image: '/itunes.jpg', podcastImage: { href: '/a.jpg' } }), opts)
    expect(out).toContain('<itunes:image href="https://example.com/itunes.jpg"/>')
    expect(out).toContain('<podcast:image href="https://example.com/a.jpg"/>')
  })

  it('emits nothing and declares no namespace for an empty list', () => {
    for (const input of [withFeed({ podcastImage: [] }), withItem({ podcastImage: [] })]) {
      expect(toRSS(input)).not.toContain('podcast:')
      expect(toRSS(input)).not.toContain('xmlns:podcast')
    }
  })
})

describe('podcast.images deprecation', () => {
  const images = { srcset: 'https://x.test/a-320.jpg 320w' }
  const { process } = globalThis as unknown as {
    process: { emitWarning: (warning: string, options?: unknown) => void }
  }

  // warnDeprecated remembers what it warned about per module instance, so each test loads its own.
  const loadToRSS = async () => (await import('./index')).toRSS
  beforeEach(() => {
    vi.resetModules()
    vi.spyOn(process, 'emitWarning').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['feed', withFeed({ images })],
    ['item', withItem({ images })],
  ])('warns with HONOFEED_DEP0004 and still emits the element at %s level', async (_l, input) => {
    const freshToRSS = await loadToRSS()
    expect(freshToRSS(input)).toContain('<podcast:images srcset="https://x.test/a-320.jpg 320w"/>')
    expect(process.emitWarning).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('podcastImage'),
      { type: 'DeprecationWarning', code: 'HONOFEED_DEP0004' },
    )
  })

  it('stays silent for podcastImage and with suppressDeprecationWarnings', async () => {
    const freshToRSS = await loadToRSS()
    freshToRSS(withFeed({ podcastImage: { href: 'https://x.test/a.jpg' } }))
    freshToRSS(withFeed({ images }), { suppressDeprecationWarnings: true })
    expect(process.emitWarning).not.toHaveBeenCalled()
  })

  it('stays silent about images for a version that ignores podcast', async () => {
    const freshToRSS = await loadToRSS()
    expect(freshToRSS(withFeed({ images }), { rssVersion: '0.92' })).not.toContain('podcast:')
    expect(process.emitWarning).not.toHaveBeenCalledWith(expect.anything(), {
      type: 'DeprecationWarning',
      code: 'HONOFEED_DEP0004',
    })
  })
})

describe('Podcasting 2.0 feed-level only elements', () => {
  it('emits podcast:medium', () => {
    const out = toRSS(withFeed({ medium: 'music' }))
    expect(out).toContain(NS)
    expect(out).toContain('<podcast:medium>music</podcast:medium>')
  })

  it('emits podcast:updateFrequency with text only and declares xmlns:podcast', () => {
    const out = toRSS(withFeed({ updateFrequency: { text: 'Weekly' } }))
    expect(out).toContain(NS)
    expect(out).toContain('<podcast:updateFrequency>Weekly</podcast:updateFrequency>')
  })

  it('emits podcast:updateFrequency attributes only when set', () => {
    const out = toRSS(
      withFeed({
        updateFrequency: {
          text: 'Every other Monday',
          rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO',
          dtstart: new Date('2026-08-28T00:00:00Z'),
          complete: false,
        },
      }),
    )
    expect(out).toContain(
      '<podcast:updateFrequency rrule="FREQ=WEEKLY;INTERVAL=2;BYDAY=MO" dtstart="2026-08-28T00:00:00.000Z" complete="false">Every other Monday</podcast:updateFrequency>',
    )
  })

  it('emits complete="true" when the schedule says the show is finished', () => {
    const out = toRSS(withFeed({ updateFrequency: { text: 'Ended', complete: true } }))
    expect(out).toContain(
      '<podcast:updateFrequency complete="true">Ended</podcast:updateFrequency>',
    )
  })

  it.each(['course', 'publisher', 'musicL', 'mixed'] as const)(
    'accepts the medium %s',
    (medium) => {
      expect(toRSS(withFeed({ medium }))).toContain(`<podcast:medium>${medium}</podcast:medium>`)
    },
  )

  const GUID = '917393e3-1b1e-5cef-ace4-edaa54e1f810'

  it('emits podcast:remoteItem, one element per entry', () => {
    const remoteItem = [
      {
        feedGuid: GUID,
        feedUrl: '/feeds/music.xml',
        itemGuid: 'ep240',
        medium: 'music' as const,
        title: 'Here Comes the Sun & more',
      },
      { feedGuid: GUID },
    ]
    const out = toRSS(withFeed({ remoteItem }), { baseUrl: 'https://example.com' })
    expect(out).toContain(NS)
    expect(out).toContain(
      `<podcast:remoteItem feedGuid="${GUID}" feedUrl="https://example.com/feeds/music.xml" itemGuid="ep240" medium="music" title="Here Comes the Sun &amp; more"/><podcast:remoteItem feedGuid="${GUID}"/>`,
    )
  })

  it('emits one podcast:podroll around all its entries', () => {
    const out = toRSS(
      withFeed({ podroll: [{ feedGuid: GUID, title: 'Podcasting 2.0' }, { feedGuid: 'other' }] }),
    )
    expect(out).toContain(NS)
    expect(out).toContain(
      `<podcast:podroll><podcast:remoteItem feedGuid="${GUID}" title="Podcasting 2.0"/><podcast:remoteItem feedGuid="other"/></podcast:podroll>`,
    )
  })

  it('emits podcast:publisher as a remote item with the publisher medium', () => {
    const publisher = { feedGuid: GUID, feedUrl: '/publisher.xml' }
    const out = toRSS(withFeed({ publisher }), { baseUrl: 'https://example.com' })
    expect(out).toContain(NS)
    expect(out).toContain(
      `<podcast:publisher><podcast:remoteItem feedGuid="${GUID}" feedUrl="https://example.com/publisher.xml" medium="publisher"/></podcast:publisher>`,
    )
  })

  it('emits nothing for an empty remoteItem or podroll, not even the namespace', () => {
    expect(toRSS(withFeed({ remoteItem: [], podroll: [] }))).not.toContain('podcast:')
  })

  it('emits podcast:block, one element per entry, independently of itunes:block', () => {
    const podcastBlock: PodcastBlock[] = [
      { blocked: true },
      { blocked: false, id: 'google' },
      { blocked: true, id: 'amazon' },
    ]
    const out = toRSS(withFeed({ podcastBlock }))
    expect(out).toContain(NS)
    expect(out).toContain(
      '<podcast:block>yes</podcast:block>' +
        '<podcast:block id="google">no</podcast:block>' +
        '<podcast:block id="amazon">yes</podcast:block>',
    )
    expect(out).not.toContain('itunes:')
  })

  it('emits nothing for an empty podcastBlock, not even the namespace', () => {
    expect(toRSS(withFeed({ podcastBlock: [] }))).not.toContain('podcast:')
  })

  it('emits podcast:trailer with an RFC 822 pubdate', () => {
    const out = toRSS(
      withFeed({
        trailer: [
          {
            title: 'Season 2 trailer',
            url: 'https://example.com/trailer.mp3',
            pubDate: new Date('2026-03-01T08:00:00Z'),
            length: 12345,
            type: 'audio/mpeg',
            season: 2,
          },
        ],
      }),
    )
    expect(out).toContain(
      '<podcast:trailer url="https://example.com/trailer.mp3" pubdate="Sun, 01 Mar 2026 08:00:00 GMT" length="12345" type="audio/mpeg" season="2">Season 2 trailer</podcast:trailer>',
    )
  })
})

describe('Podcasting 2.0 item-level season and episode', () => {
  it('emits podcast:season with a name and podcast:episode with a display label', () => {
    const out = toRSS(
      withItem({
        podcastSeason: { number: 2, name: 'Race to Mars' },
        podcastEpisode: { number: 12.5, display: 'Ch.12.5' },
      }),
    )
    expect(out).toContain(NS)
    expect(out).toContain('<podcast:season name="Race to Mars">2</podcast:season>')
    expect(out).toContain('<podcast:episode display="Ch.12.5">12.5</podcast:episode>')
  })

  it('is independent of the itunes:season / itunes:episode fields', () => {
    const out = toRSS(withItem({ season: 1, episode: 3, podcastSeason: { number: 1 } }))
    expect(out).toContain('<itunes:season>1</itunes:season>')
    expect(out).toContain('<itunes:episode>3</itunes:episode>')
    expect(out).toContain('<podcast:season>1</podcast:season>')
  })
})

describe('podcast:soundbite', () => {
  it('emits multiple titled and untitled soundbites, preserving fractional times, and declares xmlns:podcast', () => {
    const soundbite: PodcastSoundbite[] = [
      { startTime: 73.5, duration: 42.25, title: 'Highlight & preview' },
      { startTime: 180, duration: 30 },
      { startTime: 0, duration: 12.125, title: 'Intro' },
    ]
    const out = toRSS(withItem({ soundbite }))
    expect(out).toContain(NS)
    expect(out).toContain(
      [
        '<podcast:soundbite startTime="73.5" duration="42.25">Highlight &amp; preview</podcast:soundbite>',
        '<podcast:soundbite startTime="180" duration="30"/>',
        '<podcast:soundbite startTime="0" duration="12.125">Intro</podcast:soundbite>',
      ].join(''),
    )
  })

  it('emits nothing and declares no namespace for an empty array', () => {
    const out = toRSS(withItem({ soundbite: [] }))
    expect(out).not.toContain('podcast:')
    expect(out).not.toContain('xmlns:podcast')
  })
})

describe('podcast:location', () => {
  const locations: ItemPodcast['location'] = [
    { name: 'Birmingham Civil Rights Museum', rel: 'subject', geo: 'geo:33.5159981,-86.8146098' },
    { name: 'Austin', rel: 'creator', osm: 'R113314', country: 'US' },
  ]
  const expected =
    '<podcast:location rel="subject" geo="geo:33.5159981,-86.8146098">Birmingham Civil Rights Museum</podcast:location>' +
    '<podcast:location rel="creator" osm="R113314" country="US">Austin</podcast:location>'

  it('emits one element per entry of a list, at feed and item level', () => {
    const channel = toRSS(withFeed({ location: locations })).split('<item>')[0]
    expect(channel).toContain(NS)
    expect(channel).toContain(expected)
    const [head, item] = toRSS(withItem({ location: locations })).split('<item>')
    expect(head).toContain(NS)
    expect(item).toContain(expected)
  })

  it('emits nothing for an empty list, not even the namespace', () => {
    for (const input of [withFeed({ location: [] }), withItem({ location: [] })]) {
      const out = toRSS(input)
      expect(out).not.toContain('podcast:location')
      expect(out).not.toContain(NS)
    }
  })
})

describe('podcast:alternateEnclosure', () => {
  it('emits one element per entry, with its sources and integrity', () => {
    const input = withItem({
      alternateEnclosure: [
        {
          type: 'video/mp4',
          length: 7924786,
          bitrate: 511276.52,
          height: 720,
          lang: 'en-US',
          title: 'Video & chat',
          rel: 'video',
          codecs: 'avc1.64001f, mp4a.40.2',
          default: false,
          source: [
            { uri: '/file-720.mp4' },
            { uri: 'ipfs://QmX33FYehk6ckGQ6g1D9D3FqZPix5JpKstKQKbaS8quUFb' },
            {
              uri: 'https://example.com/file-720.torrent',
              contentType: 'application/x-bittorrent',
            },
          ],
          integrity: { type: 'sri', value: 'sha384-ExVqijgY' },
        },
        { type: 'audio/opus', source: [{ uri: 'https://example.com/low.opus' }] },
      ],
    })
    const out = toRSS(input, { baseUrl: 'https://example.com' })
    expect(out).toContain(NS)
    expect(out).toContain(
      '<podcast:alternateEnclosure type="video/mp4" length="7924786" bitrate="511276.52" height="720" lang="en-US" title="Video &amp; chat" rel="video" codecs="avc1.64001f, mp4a.40.2" default="false">' +
        '<podcast:source uri="https://example.com/file-720.mp4"/>' +
        '<podcast:source uri="ipfs://QmX33FYehk6ckGQ6g1D9D3FqZPix5JpKstKQKbaS8quUFb"/>' +
        '<podcast:source uri="https://example.com/file-720.torrent" contentType="application/x-bittorrent"/>' +
        '<podcast:integrity type="sri" value="sha384-ExVqijgY"/>' +
        '</podcast:alternateEnclosure>' +
        '<podcast:alternateEnclosure type="audio/opus"><podcast:source uri="https://example.com/low.opus"/></podcast:alternateEnclosure>',
    )
  })

  it('emits nothing for an empty array, not even the namespace', () => {
    const out = toRSS(withItem({ alternateEnclosure: [] }))
    expect(out).not.toContain('podcast:')
  })
})

describe('podcast:podping', () => {
  it.each([true, false])(
    'declares the namespace and emits usesPodping=%s on the channel',
    (usesPodping) => {
      const out = toRSS(withFeed({ usesPodping }))
      expect(out).toContain(NS)
      expect(out.split('<item>')[0]).toContain(`<podcast:podping usesPodping="${usesPodping}"/>`)
      expect(out.match(/<podcast:podping/g)).toHaveLength(1)
    },
  )

  it('omits the element and namespace when unset', () => {
    const out = toRSS(withFeed({}))
    expect(out).not.toContain('podcast:podping')
    expect(out).not.toContain(NS)
  })
})

describe('podcast:chat', () => {
  const chat: PodcastChat = {
    server: 'irc.zeronode.net',
    protocol: 'irc',
    accountId: '@jsmith',
    space: '#myawesomepodcast',
  }
  const expected =
    '<podcast:chat server="irc.zeronode.net" protocol="irc" accountId="@jsmith" space="#myawesomepodcast"/>'

  it('is emitted on the channel, declaring the namespace', () => {
    const out = toRSS(withFeed({ chat }))
    expect(out).toContain(NS)
    expect(out.split('<item>')[0]).toContain(expected)
    expect(out.match(/<podcast:chat/g)).toHaveLength(1)
  })

  it('is emitted on an item, declaring the namespace', () => {
    const out = toRSS(withItem({ chat }))
    expect(out).toContain(NS)
    expect(out.split('<item>')[1]).toContain(expected)
    expect(out.match(/<podcast:chat/g)).toHaveLength(1)
  })

  it('leaves out the optional attributes when unset', () => {
    expect(toRSS(withFeed({ chat: { server: 'chat.example', protocol: 'xmpp' } }))).toContain(
      '<podcast:chat server="chat.example" protocol="xmpp"/>',
    )
  })
})

describe('podcast:txt', () => {
  const txt: PodcastTxt[] = [
    { value: 'S6l3-7890-1234', purpose: 'applepodcastsverify' },
    { value: 'plain & simple' },
  ]
  const expected =
    '<podcast:txt purpose="applepodcastsverify">S6l3-7890-1234</podcast:txt><podcast:txt>plain &amp; simple</podcast:txt>'

  it.each([
    ['feed', withFeed({ txt })],
    ['item', withItem({ txt })],
  ])('emits one element per entry at %s level and declares xmlns:podcast', (_level, input) => {
    const out = toRSS(input)
    expect(out).toContain(NS)
    expect(out).toContain(expected)
  })

  it('emits nothing and declares no namespace for an empty array', () => {
    for (const input of [withFeed({ txt: [] }), withItem({ txt: [] })]) {
      const out = toRSS(input)
      expect(out).not.toContain('podcast:')
      expect(out).not.toContain('xmlns:podcast')
    }
  })
})

describe('Podcasting 2.0 namespace gating', () => {
  it('does not declare xmlns:podcast when none of the new fields is set', () => {
    expect(toRSS(withFeed({ author: 'a' }))).not.toContain('xmlns:podcast')
    expect(toRSS(withItem({ duration: 5 }))).not.toContain('xmlns:podcast')
  })

  it('leaves older RSS versions untouched', () => {
    expect(toRSS(withFeed({ medium: 'music' }), { rssVersion: '0.92' })).not.toContain('podcast:')
  })
})
