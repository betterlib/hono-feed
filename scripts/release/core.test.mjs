import { describe, expect, it } from 'vitest'
import { assertVersionInput, changelogSection, planRelease } from './core.mjs'

describe('assertVersionInput', () => {
  it.each(['patch', 'minor', 'major', 'prerelease', '1.4.0', '0.2.0', '2.0.0-rc.1'])(
    'accepts %s',
    (input) => {
      expect(() => assertVersionInput(input)).not.toThrow()
    },
  )

  it.each([
    '',
    'v1.4.0',
    '1.4',
    '01.4.0',
    'latest',
    'from-git',
    '--force',
    '1.4.0 --force',
    '1.4.0\npatch',
    '1.4.0"; echo x; "',
    '$(echo 1.4.0)',
  ])('rejects %j', (input) => {
    expect(() => assertVersionInput(input)).toThrow(/invalid version input/)
  })
})

describe('planRelease', () => {
  const release = { version: '1.4.0', head: 'abc' }

  it('publishes and tags a new version', () => {
    expect(planRelease({ ...release, publishedVersion: undefined, isTagged: false })).toEqual({
      publish: true,
      tag: true,
    })
  })

  it('only tags when an earlier run stopped after publishing this commit', () => {
    const publishedVersion = { gitHead: 'abc' }
    expect(planRelease({ ...release, publishedVersion, isTagged: false })).toEqual({
      publish: false,
      tag: true,
    })
  })

  it('neither publishes nor tags again when an earlier run stopped after tagging', () => {
    // After the tag is pushed, a new run starts from the release commit, not from the published one.
    const publishedVersion = { gitHead: 'parent' }
    expect(planRelease({ ...release, publishedVersion, isTagged: true })).toEqual({
      publish: false,
      tag: false,
    })
  })

  it.each([{ gitHead: 'other' }, {}])(
    'refuses to tag a commit other than the published one (%j)',
    (publishedVersion) => {
      expect(() => planRelease({ ...release, publishedVersion, isTagged: false })).toThrow(
        /re-run the failed jobs/,
      )
    },
  )

  it('refuses a version that is tagged but was never published', () => {
    expect(() => planRelease({ ...release, publishedVersion: undefined, isTagged: true })).toThrow(
      /not on npm/,
    )
  })
})

describe('changelogSection', () => {
  const changelog = [
    '# Changelog',
    '',
    '## [1.4.0](https://example.com/v1.4.0) - 2026-12-24',
    '',
    '### Features',
    '',
    '- Add a thing',
    '',
    '## [1.3.2](https://example.com/v1.3.2) - 2026-12-19',
    '',
    'No user-facing changes.',
    '',
    '[1.4.0]: https://example.com/compare/v1.3.2...v1.4.0',
    '',
  ].join('\n')

  it('returns one section without its heading', () => {
    expect(changelogSection(changelog, '1.4.0')).toBe('### Features\n\n- Add a thing')
  })

  it('stops the oldest section before the link definitions', () => {
    expect(changelogSection(changelog, '1.3.2')).toBe('No user-facing changes.')
  })

  it('throws for a version without a section, including one that is only a prefix', () => {
    expect(() => changelogSection(changelog, '1.4.1')).toThrow(/no section for 1\.4\.1/)
    expect(() => changelogSection(changelog, '1.4')).toThrow(/no section/)
  })
})
