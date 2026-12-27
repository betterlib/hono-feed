import { describe, expect, it } from 'vitest'
import type { FeedInput, PodcastValue, PodcastValueTimeSplit } from '../../types'
import { validateInput } from '../../validate'
import { toRSS } from './index'

const alice = { name: 'Alice & Co', type: 'lnaddress', address: 'alice@example.com', split: 95 }
const value: PodcastValue = {
  type: 'lightning',
  method: 'lnaddress',
  suggested: '0.00000005000',
  valueRecipient: [
    alice,
    { type: 'node', address: '03ae', split: 5, fee: true, customKey: '696969', customValue: 'x1' },
  ],
}
const NS = 'xmlns:podcast="https://podcastindex.org/namespace/1.0"'
const ALICE =
  '<podcast:valueRecipient name="Alice &amp; Co" type="lnaddress" address="alice@example.com" split="95"/>'
const VALUE = `<podcast:value type="lightning" method="lnaddress" suggested="0.00000005000">${ALICE}<podcast:valueRecipient type="node" address="03ae" customKey="696969" customValue="x1" split="5" fee="true"/></podcast:value>`

type Values = PodcastValue | PodcastValue[]
const onFeed = (feedValue: Values): FeedInput => ({
  options: { title: 't', link: 'https://example.com/', podcast: { value: feedValue } },
  items: [{ title: 'a', link: 'https://example.com/1' }],
})
const onItem = (itemValue: Values): FeedInput => ({
  options: { title: 't', link: 'https://example.com/' },
  items: [{ title: 'a', link: 'https://example.com/1', podcast: { value: itemValue } }],
})
const withTimeSplit = (split: unknown): FeedInput =>
  onItem({ ...value, valueTimeSplit: [split as PodcastValueTimeSplit] })

describe('podcast:value', () => {
  it.each([
    ['feed', onFeed],
    ['item', onItem],
  ])('is emitted at %s level and declares xmlns:podcast', (_, input) => {
    const out = toRSS(input(value))
    expect(out).toContain(VALUE)
    expect(out).toContain(NS)
  })

  it('takes several blocks, and an empty list emits nothing', () => {
    const out = toRSS(onFeed([value, { ...value, type: 'other' }]))
    expect(out).toContain(`${VALUE}<podcast:value type="other"`)
    expect(toRSS(onFeed([]))).not.toContain('podcast')
  })

  it('leaves out fee="false", which is what apps assume', () => {
    const out = toRSS(onItem({ ...value, valueRecipient: [{ ...alice, fee: false }] }))
    expect(out).toContain(ALICE)
  })

  it('emits time splits with their own recipients or a remote item, after the recipients', () => {
    const input = onItem({
      ...value,
      valueTimeSplit: [
        { startTime: 0, duration: 30.5, valueRecipient: [alice] },
        {
          startTime: 60,
          duration: 237,
          remoteStartTime: 0,
          remotePercentage: 0,
          remoteItem: { feedGuid: 'g', feedUrl: '/f.xml', itemGuid: 'i', medium: 'music' },
        },
      ],
    })
    expect(() => validateInput(input, 'rss')).not.toThrow()
    expect(toRSS(input, { baseUrl: 'https://example.com' })).toContain(
      `fee="true"/><podcast:valueTimeSplit startTime="0" duration="30.5">${ALICE}</podcast:valueTimeSplit>` +
        '<podcast:valueTimeSplit startTime="60" duration="237" remoteStartTime="0" remotePercentage="0"><podcast:remoteItem feedGuid="g" feedUrl="https://example.com/f.xml" itemGuid="i" medium="music"/></podcast:valueTimeSplit></podcast:value>',
    )
  })
})

describe('validateInput: podcast:value', () => {
  const remoteItem = { feedGuid: 'g' }

  it.each(['0', '5', '0.00000005000'])('accepts %j as suggested', (suggested) => {
    expect(() => validateInput(onFeed({ ...value, suggested }), 'rss')).not.toThrow()
  })

  it.each(['', '5e-8', '-1', '1.', 'NaN', 'Infinity', 5e-8])(
    'rejects %j as suggested',
    (suggested) => {
      const input = onFeed({ ...value, suggested: suggested as string })
      expect(() => validateInput(input, 'rss')).toThrow(
        'hono-feed: feed.podcast.value.suggested must be a decimal string',
      )
    },
  )

  it.each([
    [{ type: '' }, 'value.type is required'],
    [{ method: undefined }, 'value.method is required'],
    [{ valueRecipient: undefined }, 'value.valueRecipient requires at least one entry'],
    [{ valueRecipient: [] }, 'value.valueRecipient requires at least one entry'],
    [{ valueRecipient: [{ ...alice, type: '' }] }, 'valueRecipient[0].type is required'],
    [{ valueRecipient: [{ ...alice, address: '' }] }, 'valueRecipient[0].address is required'],
    [
      { valueRecipient: [alice, { ...alice, split: undefined }] },
      'valueRecipient[1].split is required',
    ],
    [{ valueRecipient: [{ ...alice, split: -1 }] }, 'split must be a non-negative integer'],
    [{ valueRecipient: [{ ...alice, split: 1.5 }] }, 'split must be a non-negative integer'],
  ])('rejects %j', (change, message) => {
    const broken = { ...value, ...change } as PodcastValue
    expect(() => validateInput(onFeed(broken), 'rss')).toThrow(message)
    expect(() => validateInput(onItem([value, broken]), 'rss')).toThrow('item[0].podcast.value[1].')
  })

  it.each([
    [{ duration: 1, remoteItem }, 'valueTimeSplit[0].startTime is required'],
    [{ startTime: 1, remoteItem }, 'valueTimeSplit[0].duration is required'],
    [{ startTime: -1, duration: 1, remoteItem }, 'startTime must be a non-negative finite number'],
    [{ startTime: 0, duration: 1 }, 'requires either "valueRecipient" or "remoteItem"'],
    [
      { startTime: 0, duration: 1, remoteItem, valueRecipient: [alice] },
      'requires either "valueRecipient" or "remoteItem"',
    ],
    [{ startTime: 0, duration: 1, valueRecipient: [] }, 'requires at least one entry'],
    [{ startTime: 0, duration: 1, remoteItem: {} }, 'remoteItem.feedGuid is required'],
    [
      { startTime: 0, duration: 1, remoteItem, remoteStartTime: Number.NaN },
      'remoteStartTime must be a non-negative finite number',
    ],
    [
      { startTime: 0, duration: 1, remoteItem, remotePercentage: -1 },
      'remotePercentage must be a non-negative finite number',
    ],
    [
      { startTime: 0, duration: 1, remoteItem, remotePercentage: 100.5 },
      'remotePercentage must be at most 100',
    ],
  ])('rejects the time split %j', (split, message) => {
    expect(() => validateInput(withTimeSplit(split), 'rss')).toThrow(message)
  })

  it('accepts a remotePercentage of 100', () => {
    const split = { startTime: 0, duration: 1, remoteItem, remotePercentage: 100 }
    expect(() => validateInput(withTimeSplit(split), 'rss')).not.toThrow()
  })
})
