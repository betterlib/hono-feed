import { describe, expect, it } from 'vitest'
import { extValue } from './rfc8187'

describe('extValue', () => {
  it('replaces half an emoji, as left by slice(), with U+FFFD instead of throwing', () => {
    expect(extValue('Blog 🎉'.slice(0, 6))).toBe("UTF-8''Blog%20%EF%BF%BD")
    expect(extValue('🎉'.slice(1))).toBe("UTF-8''%EF%BF%BD")
  })

  it('keeps a whole emoji', () => {
    expect(extValue('🎉')).toBe("UTF-8''%F0%9F%8E%89")
  })
})
