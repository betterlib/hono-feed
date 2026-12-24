// What encodeURIComponent leaves raw but RFC 8187 attr-char doesn't allow.
const NON_ATTR_CHARS = /['()*]/g

// Half of a surrogate pair, as `slice()` leaves when it cuts an emoji in two. `encodeURIComponent` throws on it.
const LONE_SURROGATES = /\p{Surrogate}/gu

/** RFC 8187 `ext-value` (`UTF-8''…`) for a non-ASCII header parameter such as `filename*` or `title*`. */
export function extValue(value: string): string {
  const encoded = encodeURIComponent(value.replace(LONE_SURROGATES, '\uFFFD')).replace(
    NON_ATTR_CHARS,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `UTF-8''${encoded}`
}
