// Entry point for `workerd test`.
import { runChecks } from './checks.mjs'

export default {
  async test() {
    await runChecks()
    console.log(`runtime smoke test passed (${navigator.userAgent})`)
  },
}
