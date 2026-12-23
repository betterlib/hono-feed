/** Throw a `TypeError` naming `label` unless `value` is unset or a non-negative integer. */
export function assertNonNegativeInteger(value: number | undefined, label: string): void {
  if (value === undefined) return
  if (!Number.isInteger(value) || value < 0) {
    throw new TypeError(`hono-feed: ${label} must be a non-negative integer`)
  }
}

/** Throw a `TypeError` naming `label` unless `value` is unset or a non-negative finite number. */
export function assertNonNegativeFinite(value: number | undefined, label: string): void {
  if (value === undefined) return
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(`hono-feed: ${label} must be a non-negative finite number`)
  }
}
