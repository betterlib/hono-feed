// Runs one example on Node.js: `pnpm example <name>`.
import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'

const name = process.argv[2] ?? ''
const file = new URL(`./${name}.ts`, import.meta.url)
if (!/^[a-z]+$/.test(name) || !existsSync(file)) {
  console.error('Usage: pnpm example <name>, where <name> is a file in examples/ without ".ts"')
  process.exit(1)
}

const { default: app } = await import(file.href)
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) }, ({ port }) => {
  console.log(`${name}: http://localhost:${port}`)
})
