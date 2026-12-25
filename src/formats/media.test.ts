import { describe, expect, it } from 'vitest'
import type { FeedInput } from '../types'
import { validateInput } from '../validate'
import { toAtom } from './atom'
import { toJSONFeed } from './json'
import { toRSS } from './rss'

const withMedia: FeedInput = {
  options: {
    title: 't',
    link: 'https://example.com/',
    author: { name: 'Ann' },
    updated: new Date('2026-01-01T00:00:00Z'),
  },
  items: [
    {
      title: 'a',
      link: 'https://example.com/1',
      content: '<p>x</p>',
      updated: new Date('2026-01-01T00:00:00Z'),
      media: {
        contents: [
          {
            url: '/clip.mp4',
            type: 'video/mp4',
            medium: 'video',
            width: 1280,
            height: 720,
            duration: 42,
            fileSize: 1024,
          },
        ],
        thumbnails: [{ url: '/thumb.jpg', width: 320, height: 180 }, { url: '/thumb2.jpg' }],
      },
    },
  ],
}

const plain: FeedInput = {
  ...withMedia,
  items: [{ ...withMedia.items[0], media: undefined }],
}

const opts = { baseUrl: 'https://example.com', feedUrl: 'https://example.com/feed' }
const MEDIA_NS = 'xmlns:media="http://search.yahoo.com/mrss/"'
const CONTENT =
  '<media:content url="https://example.com/clip.mp4" type="video/mp4" medium="video" width="1280" height="720" duration="42" fileSize="1024"/>'

describe('Media RSS', () => {
  it('emits media:content and media:thumbnail in RSS 2.0, absolutized, declaring xmlns:media', () => {
    const out = toRSS(withMedia, opts)
    expect(out).toContain(MEDIA_NS)
    expect(out).toContain(CONTENT)
    expect(out).toContain(
      '<media:thumbnail url="https://example.com/thumb.jpg" width="320" height="180"/>',
    )
    expect(out).toContain('<media:thumbnail url="https://example.com/thumb2.jpg"/>')
  })

  it('emits the same elements in Atom 1.0 entries', () => {
    const out = toAtom(withMedia, opts)
    expect(out).toContain(MEDIA_NS)
    expect(out).toContain(CONTENT)
    expect(out).toContain('<media:thumbnail url="https://example.com/thumb2.jpg"/>')
  })

  it('declares xmlns:media only when an item uses it', () => {
    expect(toRSS(plain, opts)).not.toContain('xmlns:media')
    expect(toAtom(plain, opts)).not.toContain('xmlns:media')

    const empty: FeedInput = { ...plain, items: [{ ...plain.items[0], media: {} }] }
    expect(toRSS(empty, opts)).not.toContain('xmlns:media')
  })

  it('is RSS 2.0 / Atom 1.0 only', () => {
    expect(toRSS(withMedia, { ...opts, rssVersion: '0.92' })).not.toContain('media:')
    expect(toRSS(withMedia, { ...opts, rssVersion: '1.0' })).not.toContain('media:')
    expect(toAtom(withMedia, { ...opts, atomVersion: '0.3' })).not.toContain('media:')
    expect(toJSONFeed(withMedia, opts)).not.toContain('thumb')
  })

  it('lets an explicit customNamespaces entry win over the automatic declaration', () => {
    const custom: FeedInput = {
      ...withMedia,
      options: { ...withMedia.options, customNamespaces: { 'xmlns:media': 'urn:custom' } },
    }
    const out = toRSS(custom, opts)
    expect(out).toContain('xmlns:media="urn:custom"')
    expect(out).not.toContain(MEDIA_NS)
  })

  it('emits the remaining media:content attributes and the thumbnail time', () => {
    const input: FeedInput = {
      ...plain,
      items: [
        {
          ...plain.items[0],
          media: {
            contents: [
              {
                url: '/a.mp4',
                bitrate: 128.5,
                framerate: 29.97,
                samplingrate: 44.1,
                channels: 2,
                lang: 'en',
                isDefault: true,
                expression: 'full',
              },
              { url: '/b.mp4', isDefault: false, expression: 'sample' },
            ],
            thumbnails: [{ url: '/t.jpg', width: 320, time: '12:05:01.123' }],
          },
        },
      ],
    }
    expect(() => validateInput(input, 'rss')).not.toThrow()
    for (const out of [toRSS(input, opts), toAtom(input, opts)]) {
      expect(out).toContain(
        '<media:content url="https://example.com/a.mp4" bitrate="128.5" framerate="29.97" samplingrate="44.1" channels="2" lang="en" isDefault="true" expression="full"/>',
      )
      expect(out).toContain(
        '<media:content url="https://example.com/b.mp4" isDefault="false" expression="sample"/>',
      )
      expect(out).toContain(
        '<media:thumbnail url="https://example.com/t.jpg" width="320" time="12:05:01.123"/>',
      )
    }
  })

  it('rejects a negative or non-finite rate or channel count', () => {
    for (const field of ['bitrate', 'framerate', 'samplingrate', 'channels'] as const) {
      for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
        const contents = [{ url: '/a.mp4' }, { url: '/b.mp4', [field]: value }]
        const input: FeedInput = { ...plain, items: [{ ...plain.items[0], media: { contents } }] }
        expect(() => validateInput(input, 'rss')).toThrow(
          `item[0].media.contents[1].${field} must be a non-negative`,
        )
      }
    }
  })

  it('requires a url on every thumbnail and content entry', () => {
    const missing = (media: NonNullable<FeedInput['items'][number]['media']>): FeedInput => ({
      ...plain,
      items: [{ ...plain.items[0], media }],
    })
    expect(() => validateInput(missing({ thumbnails: [{ url: '' }] }), 'rss')).toThrow(
      /item\[0\] media requires a "url"/,
    )
    expect(() => validateInput(missing({ contents: [{ url: '' }] }), 'atom')).toThrow(/media/)
    expect(() => validateInput(withMedia, 'rss')).not.toThrow()
  })
})

describe('item.image as a media:thumbnail', () => {
  const withImage: FeedInput = {
    ...plain,
    options: { ...plain.options, itemImageAsThumbnail: true },
    items: [{ ...plain.items[0], image: '/cover.jpg' }],
  }
  const THUMB = '<media:thumbnail url="https://example.com/cover.jpg"/>'

  it('emits item.image as media:thumbnail in RSS 2.0 and Atom 1.0 when opted in, declaring xmlns:media', () => {
    for (const out of [toRSS(withImage, opts), toAtom(withImage, opts)]) {
      expect(out).toContain(MEDIA_NS)
      expect(out).toContain(THUMB)
    }
  })

  it('defers to explicit media.thumbnails instead of adding a second one', () => {
    const both: FeedInput = {
      ...withImage,
      items: [{ ...withImage.items[0], media: { thumbnails: [{ url: '/thumb.jpg' }] } }],
    }
    const out = toRSS(both, opts)
    expect(out).toContain('<media:thumbnail url="https://example.com/thumb.jpg"/>')
    expect(out).not.toContain('cover.jpg')
  })

  it('keeps media:content and adds the image thumbnail when only contents are set', () => {
    const contentsOnly: FeedInput = {
      ...withImage,
      items: [{ ...withImage.items[0], media: { contents: [{ url: '/clip.mp4' }] } }],
    }
    const out = toAtom(contentsOnly, opts)
    expect(out).toContain('<media:content url="https://example.com/clip.mp4"/>')
    expect(out).toContain(THUMB)
  })

  it('is off by default, leaving image JSON Feed-only', () => {
    const notOptedIn: FeedInput = {
      ...withImage,
      options: { ...withImage.options, itemImageAsThumbnail: undefined },
    }
    for (const out of [toRSS(notOptedIn, opts), toAtom(notOptedIn, opts)]) {
      expect(out).not.toContain('media:')
      expect(out).not.toContain('cover.jpg')
    }
  })

  it('leaves older RSS/Atom versions and JSON Feed unchanged', () => {
    expect(toRSS(withImage, { ...opts, rssVersion: '0.92' })).not.toContain('media:')
    expect(toAtom(withImage, { ...opts, atomVersion: '0.3' })).not.toContain('media:')
    expect(toJSONFeed(withImage, opts)).toContain('"image":"https://example.com/cover.jpg"')
  })
})
