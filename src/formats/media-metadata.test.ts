import { describe, expect, it } from 'vitest'
import type { FeedInput, ItemMedia, MediaMetadata } from '../types'
import { validateInput } from '../validate'
import { toAtom } from './atom'
import { toRSS } from './rss'

const withMedia = (media: ItemMedia): FeedInput => ({
  options: { title: 't', link: 'https://example.com/', author: { name: 'Ann' } },
  items: [
    {
      title: 'a',
      link: 'https://example.com/1',
      updated: new Date('2026-01-01T00:00:00Z'),
      media,
    },
  ],
})
const opts = { baseUrl: 'https://example.com', feedUrl: 'https://example.com/feed' }

const metadata: MediaMetadata = {
  title: 'Song & dance',
  description: { value: '<b>Bold</b>', type: 'html' },
  keywords: ['kitty', 'big dog'],
  categories: [{ value: 'music/song', scheme: 'urn:x', label: 'Songs' }, { value: 'plain' }],
  credits: [{ name: 'Ann', role: 'director', scheme: 'urn:ebu' }, { name: 'Bob' }],
  ratings: [{ value: 'pg', scheme: 'urn:mpaa' }, { value: 'nonadult' }],
  restrictions: [
    { relationship: 'allow', type: 'country', value: 'au us' },
    { relationship: 'deny', type: 'sharing' },
    { relationship: 'allow', value: 'all' },
  ],
  player: { url: '/play', width: 400, height: 200 },
  hashes: [{ value: 'dfde' }, { value: 'a9f1', algo: 'sha-1' }],
  thumbnails: [{ url: '/t.jpg' }],
}
const METADATA_XML = [
  '<media:thumbnail url="https://example.com/t.jpg"/>',
  '<media:title>Song &amp; dance</media:title>',
  '<media:description type="html">&lt;b&gt;Bold&lt;/b&gt;</media:description>',
  '<media:keywords>kitty, big dog</media:keywords>',
  '<media:category scheme="urn:x" label="Songs">music/song</media:category>',
  '<media:category>plain</media:category>',
  '<media:credit role="director" scheme="urn:ebu">Ann</media:credit>',
  '<media:credit>Bob</media:credit>',
  '<media:rating scheme="urn:mpaa">pg</media:rating>',
  '<media:rating>nonadult</media:rating>',
  '<media:restriction relationship="allow" type="country">au us</media:restriction>',
  '<media:restriction relationship="deny" type="sharing"/>',
  '<media:restriction relationship="allow">all</media:restriction>',
  '<media:player url="https://example.com/play" width="400" height="200"/>',
  '<media:hash>dfde</media:hash>',
  '<media:hash algo="sha-1">a9f1</media:hash>',
].join('')

describe.each([
  ['RSS 2.0', toRSS],
  ['Atom 1.0', toAtom],
])('Media RSS groups and metadata in %s', (_, serialize) => {
  it('emits metadata on the item, on a group and on a single media object', () => {
    const input = withMedia({
      ...metadata,
      contents: [{ url: '/a.mp4', ...metadata }],
      groups: [{ contents: [{ url: '/b.mp4', isDefault: true }, { url: '/c.mp4' }], ...metadata }],
    })
    expect(() => validateInput(input, 'rss')).not.toThrow()
    expect(serialize(input, opts)).toContain(
      `<media:content url="https://example.com/a.mp4">${METADATA_XML}</media:content>` +
        '<media:group><media:content url="https://example.com/b.mp4" isDefault="true"/>' +
        `<media:content url="https://example.com/c.mp4"/>${METADATA_XML}</media:group>${METADATA_XML}`,
    )
  })

  it.each<[string, ItemMedia]>([
    ['a group', { groups: [{ contents: [{ url: '/a.mp4' }] }] }],
    ['a title', { title: 'x' }],
    ['a player', { player: { url: '/play' } }],
  ])('declares xmlns:media for an item with only %s', (_label, media) => {
    expect(serialize(withMedia(media), opts)).toContain('xmlns:media=')
  })

  it('emits nothing for empty lists', () => {
    const media: ItemMedia = { groups: [], keywords: [], credits: [], hashes: [] }
    expect(serialize(withMedia(media), opts)).not.toContain('media:')
  })
})

describe('validateInput: Media RSS groups and metadata', () => {
  it.each<[unknown, string]>([
    [{ groups: [{}] }, 'groups[0].contents requires at least one entry'],
    [{ groups: [{ contents: [] }] }, 'groups[0].contents requires at least one entry'],
    [{ groups: [{ contents: [{}] }] }, 'item[0] media requires a "url" on every entry'],
    [
      { groups: [{ contents: [{ url: 'a', width: -1 }] }] },
      'item[0].media.groups[0].contents[0].width must be a non-negative integer',
    ],
    [
      {
        groups: [
          {
            contents: [
              { url: 'a', isDefault: true },
              { url: 'b', isDefault: true },
            ],
          },
        ],
      },
      'groups[0].contents can have only one "isDefault" entry',
    ],
  ])('rejects the group %j', (media, message) => {
    expect(() => validateInput(withMedia(media as ItemMedia), 'rss')).toThrow(message)
  })

  it.each<[unknown, string]>([
    [{ title: { type: 'html' } }, 'title.value is required'],
    [{ description: { value: '' } }, 'description.value is required'],
    [{ thumbnails: [{}] }, 'media requires a "url" on every entry'],
    [{ categories: [{}] }, 'categories[0].value is required'],
    [{ credits: [{ role: 'actor' }] }, 'credits[0].name is required'],
    [{ ratings: [{}] }, 'ratings[0].value is required'],
    [{ hashes: [{}] }, 'hashes[0].value is required'],
    [
      { hashes: [{ value: 'a' }, { value: 'b', algo: 'md5' }] },
      'hashes can have only one entry per "algo"',
    ],
    [{ player: {} }, 'player.url is required'],
    [{ player: { url: 'a', height: 1.5 } }, 'player.height must be a non-negative integer'],
    [{ restrictions: [{ type: 'country' }] }, 'restrictions[0].relationship is required'],
    [
      { restrictions: [{ relationship: 'allow', value: 'us' }] },
      'restrictions[0].type is required unless "value" is "all" or "none"',
    ],
  ])('rejects the metadata %j at every level', (broken, message) => {
    const levels: ItemMedia[] = [
      broken as ItemMedia,
      { contents: [{ url: 'a', ...(broken as MediaMetadata) }] },
      { groups: [{ contents: [{ url: 'a' }], ...(broken as MediaMetadata) }] },
    ]
    for (const media of levels) {
      expect(() => validateInput(withMedia(media), 'rss')).toThrow(message)
    }
  })
})
