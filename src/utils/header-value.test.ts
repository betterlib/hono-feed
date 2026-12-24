import { describe, expect, it } from 'vitest'
import { hasControlCharacter } from './header-value'

describe('hasControlCharacter', () => {
  it.each([
    ['NUL', '\x00'],
    ['tab', '\t'],
    ['line feed', '\n'],
    ['carriage return', '\r'],
    ['the last C0 character', '\x1f'],
    ['DEL', '\x7f'],
  ])('finds %s anywhere in the value', (_name, character) => {
    expect(hasControlCharacter(character)).toBe(true)
    expect(hasControlCharacter(`${character}b`)).toBe(true)
    expect(hasControlCharacter(`a${character}`)).toBe(true)
  })

  it.each(['', ' ', '~', 'noindex, nofollow', '\x80', 'フィード'])('accepts %j', (value) => {
    expect(hasControlCharacter(value)).toBe(false)
  })
})
