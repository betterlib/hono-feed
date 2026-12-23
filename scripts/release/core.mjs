// The release workflow's decisions, kept free of I/O so they can be tested. `cli.mjs` feeds them.

const BUMP_KEYWORDS = new Set(['patch', 'minor', 'major', 'prerelease'])
const EXPLICIT_VERSION =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[\dA-Za-z-]+(?:\.[\dA-Za-z-]+)*)?$/

/** Throw unless `input` is a supported bump keyword or a plain semver version such as `1.4.0`. */
export function assertVersionInput(input) {
  if (BUMP_KEYWORDS.has(input) || EXPLICIT_VERSION.test(input)) return
  throw new Error(
    `invalid version input ${JSON.stringify(input)}: expected patch, minor, major, prerelease or a version like 1.4.0`,
  )
}

/**
 * Decide which steps are still to do for `version`, so a run that failed halfway can be repeated. `publishedVersion` is the npm registry's metadata for the version (undefined when it isn't published). Its `gitHead` is the commit npm published from, which is the parent of the release commit.
 */
export function planRelease({ version, head, publishedVersion, isTagged }) {
  if (isTagged) {
    if (!publishedVersion) {
      throw new Error(`v${version} is tagged but not on npm; release a new version instead`)
    }
    return { publish: false, tag: false }
  }
  if (!publishedVersion) return { publish: true, tag: true }
  // Tagging another commit would make the tag disagree with the code on npm.
  if (publishedVersion.gitHead !== head) {
    throw new Error(
      `${version} was published to npm from ${publishedVersion.gitHead ?? 'an unknown commit'}, not from ${head}; re-run the failed jobs of the original run instead of starting a new one`,
    )
  }
  return { publish: false, tag: true }
}

/** The body of `version`'s section in CHANGELOG.md, without its heading. Throws when there is none. */
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/)
  const start = lines.findIndex((line) => line.startsWith(`## [${version}](`))
  if (start === -1) throw new Error(`CHANGELOG.md has no section for ${version}`)
  // The oldest section is followed by the link definitions rather than by another heading.
  const length = lines.slice(start + 1).findIndex((line) => /^(?:## |\[[^\]]+\]: )/.test(line))
  const end = length === -1 ? lines.length : start + 1 + length
  return lines
    .slice(start + 1, end)
    .join('\n')
    .trim()
}
