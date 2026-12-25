// Bundles and minifies each entry point in the package.json "exports" map, and fails when one is larger than its limit. An import in the wrong place can pull every format into every entry point; the tests can't see that, but the size shows it. Run it after a build.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

// Minified bytes, without hono. "Bundle size" in CONTRIBUTING.md explains when to raise one.
// Keep the limit of ./rss, ./atom and ./json below its size with another format added, about 2.2 kB more for the smallest one, or the check misses that mistake.
const LIMITS = {
  '.': 65_000,
  './middleware': 54_000,
  './renderer': 54_000,
  './discovery': 3_500,
  './rss': 32_500,
  './atom': 23_000,
  './json': 16_500,
}

const root = new URL('../', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', root)))
const subpaths = Object.keys(pkg.exports).filter((subpath) => subpath !== './package.json')

async function bundledSize(file) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(file, root))],
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    external: ['hono'],
    // Mutes the warnings about chunk imports that "sideEffects": false drops, as intended.
    logLevel: 'error',
  })
  return outputFiles[0].contents.byteLength
}

let failed = false
for (const subpath of subpaths) {
  const size = await bundledSize(pkg.exports[subpath].import.default)
  const limit = LIMITS[subpath]
  // Also false for a missing limit.
  const isWithinLimit = size <= limit
  if (!isWithinLimit) failed = true
  console.log(
    `${isWithinLimit ? '✓' : '✗'} ${pkg.name}${subpath.slice(1)}: ${size} bytes, limit ${limit ?? 'missing'}`,
  )
}

if (failed) {
  console.error('\nsize check failed: see "Bundle size" in CONTRIBUTING.md')
  process.exit(1)
}
console.log(`size check passed (${subpaths.length} entry points)`)
