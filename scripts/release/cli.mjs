// Commands for .github/workflows/release.yml: `check-input <input>`, `plan` and `notes <version>`.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { assertVersionInput, changelogSection, planRelease } from './core.mjs'

function git(...args) {
  const { status, stdout, stderr, error } = spawnSync('git', args, { encoding: 'utf8' })
  if (error) throw error
  if (status !== 0) throw new Error(`git ${args.join(' ')} failed: ${stderr}`)
  return stdout.trim()
}

async function fetchPublishedVersion(name, version) {
  // `write=true` is what npm itself sends to skip the registry's cache, which can miss a version published minutes ago.
  const response = await fetch(`https://registry.npmjs.org/${name}?write=true`)
  if (!response.ok) throw new Error(`npm registry answered ${response.status} for ${name}`)
  const { versions } = await response.json()
  return versions[version]
}

async function plan() {
  const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const { publish, tag } = planRelease({
    version,
    head: git('rev-parse', 'HEAD'),
    publishedVersion: await fetchPublishedVersion(name, version),
    isTagged: git('tag', '--list', `v${version}`) !== '',
  })
  return [`version=${version}`, `publish=${publish}`, `tag=${tag}`].join('\n')
}

const [command, argument] = process.argv.slice(2)
switch (command) {
  case 'check-input':
    assertVersionInput(argument)
    break
  case 'plan':
    console.log(await plan())
    break
  case 'notes':
    console.log(changelogSection(readFileSync(0, 'utf8'), argument))
    break
  default:
    throw new Error(`unknown command: ${command}`)
}
