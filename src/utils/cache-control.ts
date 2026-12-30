import type { CacheControlDirectives } from '../types'
import { assertNonNegativeInteger } from './number'

function formatDeltaSeconds(value: number): string {
  return BigInt(value).toString()
}

/** Serialize `CacheControlDirectives` into a `Cache-Control` header value. */
export function serializeCacheControl(directives: CacheControlDirectives): string {
  assertNonNegativeInteger(directives.maxAge, 'cacheControl.maxAge')
  assertNonNegativeInteger(directives.sMaxAge, 'cacheControl.sMaxAge')
  assertNonNegativeInteger(directives.staleWhileRevalidate, 'cacheControl.staleWhileRevalidate')
  assertNonNegativeInteger(directives.staleIfError, 'cacheControl.staleIfError')

  const parts: string[] = []
  if (directives.noStore) parts.push('no-store')
  if (directives.noCache) parts.push('no-cache')
  if (directives.public) parts.push('public')
  if (directives.private) parts.push('private')
  if (directives.maxAge !== undefined)
    parts.push(`max-age=${formatDeltaSeconds(directives.maxAge)}`)
  if (directives.sMaxAge !== undefined)
    parts.push(`s-maxage=${formatDeltaSeconds(directives.sMaxAge)}`)
  if (directives.mustRevalidate) parts.push('must-revalidate')
  if (directives.proxyRevalidate) parts.push('proxy-revalidate')
  if (directives.immutable) parts.push('immutable')
  if (directives.staleWhileRevalidate !== undefined) {
    parts.push(`stale-while-revalidate=${formatDeltaSeconds(directives.staleWhileRevalidate)}`)
  }
  if (directives.staleIfError !== undefined) {
    parts.push(`stale-if-error=${formatDeltaSeconds(directives.staleIfError)}`)
  }
  return parts.join(', ')
}
