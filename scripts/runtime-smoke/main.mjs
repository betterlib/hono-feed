// Entry point for Bun and Deno.
import { runChecks } from './checks.mjs'

await runChecks()
console.log(`runtime smoke test passed (${navigator.userAgent})`)
