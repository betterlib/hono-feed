import { globSync, readFileSync } from 'node:fs'
import { check } from 'recheck'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/** Every regular expression literal in the published source. One built with `new RegExp(...)` at run time is not seen. */
function regExpLiterals() {
  const literals = new Map()
  for (const file of globSync('src/**/*.ts', { exclude: ['src/**/*.test.ts'] })) {
    const sourceFile = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
    const visit = (node) => {
      if (ts.isRegularExpressionLiteral(node)) {
        const end = node.text.lastIndexOf('/')
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
        literals.set(node.text, {
          source: node.text.slice(1, end),
          flags: node.text.slice(end + 1),
          at: `${file.replaceAll('\\', '/')}:${line + 1}`,
        })
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
  }
  return [...literals.values()]
}

// Feed content, URLs and request headers come from outside the app, so a pattern whose matching time grows faster than its input could be used to stall a server.
describe('regular expressions in src', () => {
  const literals = regExpLiterals()

  it('finds the literals to check', () => {
    expect(literals.length).toBeGreaterThan(20)
  })

  it.each(literals)(
    '$at /$source/$flags runs in linear time',
    async ({ source, flags }) => {
      const { status, complexity } = await check(source, flags, { timeout: 20_000 })
      expect({ status, complexity: complexity?.type }).toMatchObject({ status: 'safe' })
    },
    30_000,
  )
})
