import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const { reconcileCheckboxAndBranchLabels } = require('./checkbox-and-branch-labels-core.cjs')
const { checkAndLabelConflict } = require('./conflict-label-core.cjs')
const getPullRequest = require('./get-pull-request.cjs')
const runCheckboxAndBranchLabels = require('./checkbox-and-branch-labels.cjs')
const runConflictLabel = require('./conflict-label.cjs')
const runRecheckOnPush = require('./recheck-labels-on-push.cjs')

const LABELER = 'github-actions[bot]'
const MAINTAINER = 'maintainer'

function labelEvent(name, login, event = 'labeled') {
  return { event, label: { name }, actor: { login } }
}

function createFakeGithub({
  labelsPages = [[]],
  eventsPages = [[]],
  pullsByNumber = {},
  openPrPages = [[]],
  failRemove = false,
} = {}) {
  const added = []
  const removed = []
  const labelRequests = []
  const pullGetRequests = []
  const pullListRequests = []

  const listLabelsOnIssue = vi.fn(async (params) => {
    labelRequests.push(params)
    const pages = Array.isArray(labelsPages) ? labelsPages : [labelsPages]
    const page = (params.page ?? 1) - 1
    return { data: pages[page] ?? [] }
  })

  const listEvents = vi.fn(async (params) => ({ data: eventsPages[(params.page ?? 1) - 1] ?? [] }))

  const pullsGet = vi.fn(async (params) => {
    pullGetRequests.push(params)
    const entry = pullsByNumber[params.pull_number]
    const data = Array.isArray(entry)
      ? (entry[Math.min(pullGetRequests.length - 1, entry.length - 1)] ?? entry.at(-1))
      : entry
    return { data }
  })

  const pullsList = vi.fn(async (params) => {
    pullListRequests.push(params)
    const page = (params.page ?? 1) - 1
    return { data: openPrPages[page] ?? [] }
  })

  const github = {
    rest: {
      issues: {
        listLabelsOnIssue,
        listEvents,
        addLabels: vi.fn(async (params) => {
          added.push(params)
        }),
        removeLabel: vi.fn(async (params) => {
          removed.push(params)
          if (failRemove) throw new Error('Not Found')
        }),
      },
      pulls: {
        get: pullsGet,
        list: pullsList,
      },
    },
    paginate: vi.fn(async (method, params) => {
      const items = []
      let page = 1
      while (true) {
        const res = await method({ ...params, page })
        items.push(...res.data)
        if (res.data.length === 0) break
        page++
      }
      return items
    }),
  }

  return { github, added, removed, labelRequests, pullGetRequests, pullListRequests }
}

describe('reconcileCheckboxAndBranchLabels', () => {
  it('applies checkbox labels and branch target label (to main / to others)', async () => {
    const { github, added, removed } = createFakeGithub()
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: {
        number: 10,
        body: '- [x] Fix bug(s)\r\n- [X] New feature(s)\r\n- [ ] Others\r\n',
        base: { ref: 'main' },
      },
    })

    expect(added).toEqual([
      {
        owner: 'betterlib',
        repo: 'hono-feed',
        issue_number: 10,
        labels: ['bug', 'enhancement', 'to main'],
      },
    ])
    expect(removed).toEqual([])

    const nonMain = createFakeGithub()
    await reconcileCheckboxAndBranchLabels({
      github: nonMain.github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: {
        number: 11,
        body: '  - [x] Others  ',
        base: { ref: 'release/1.x' },
      },
    })
    expect(nonMain.added).toEqual([
      {
        owner: 'betterlib',
        repo: 'hono-feed',
        issue_number: 11,
        labels: ['others', 'to others'],
      },
    ])
  })

  it('removes stale managed labels while keeping unmanaged labels untouched', async () => {
    const { github, added, removed } = createFakeGithub({
      labelsPages: [[{ name: 'bug' }, { name: 'to others' }, { name: 'documentation' }]],
      eventsPages: [[labelEvent('bug', LABELER)]],
    })
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: {
        number: 12,
        body: '- [ ] Fix bug(s)\n- [x] New feature(s)\n',
        base: { ref: 'main' },
      },
    })

    expect(added).toEqual([
      {
        owner: 'betterlib',
        repo: 'hono-feed',
        issue_number: 12,
        labels: ['enhancement', 'to main'],
      },
    ])
    expect(removed).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 12, name: 'bug' },
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 12, name: 'to others' },
    ])
  })

  it('keeps checkbox labels added by a maintainer, but not branch labels', async () => {
    const names = ['bug', 'enhancement', 'others', 'to others']
    const { github, added, removed } = createFakeGithub({
      labelsPages: [names.map((name) => ({ name }))],
      eventsPages: [names.map((name) => labelEvent(name, MAINTAINER))],
    })
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: { number: 16, body: '- [ ] Fix bug(s)\n- [ ] Others\n', base: { ref: 'main' } },
    })

    expect(added).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 16, labels: ['to main'] },
    ])
    expect(removed).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 16, name: 'to others' },
    ])
  })

  it('decides by the most recent addition when a label was added more than once', async () => {
    const { github, removed } = createFakeGithub({
      labelsPages: [[{ name: 'bug' }, { name: 'others' }, { name: 'to main' }]],
      eventsPages: [
        [labelEvent('bug', LABELER), labelEvent('others', MAINTAINER)],
        [labelEvent('bug', LABELER, 'unlabeled'), labelEvent('others', MAINTAINER, 'unlabeled')],
        [labelEvent('bug', MAINTAINER), labelEvent('others', LABELER)],
      ],
    })
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: { number: 17, body: '', base: { ref: 'main' } },
    })

    expect(removed).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 17, name: 'others' },
    ])
  })

  it('requests label events only when a checkbox label may have to go', async () => {
    const { github, removed } = createFakeGithub({
      labelsPages: [[{ name: 'bug' }, { name: 'to others' }]],
    })
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: { number: 18, body: '- [x] Fix bug(s)', base: { ref: 'main' } },
    })

    expect(removed).toHaveLength(1)
    expect(github.rest.issues.listEvents).not.toHaveBeenCalled()
  })

  it('handles paginated label responses across multiple pages', async () => {
    const { github, added, removed } = createFakeGithub({
      labelsPages: [[{ name: 'documentation' }], [{ name: 'enhancement' }, { name: 'to others' }]],
    })
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: {
        number: 13,
        body: '- [x] New feature(s)\n',
        base: { ref: 'main' },
      },
    })

    expect(github.paginate).toHaveBeenCalledWith(github.rest.issues.listLabelsOnIssue, {
      owner: 'betterlib',
      repo: 'hono-feed',
      issue_number: 13,
      per_page: 100,
    })
    expect(added).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 13, labels: ['to main'] },
    ])
    expect(removed).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 13, name: 'to others' },
    ])
  })

  it('does not apply labels for quoted or partial checkbox text', async () => {
    const body = [
      '> - [x] Fix bug(s)',
      'I copied "- [x] New feature(s)" into my notes.',
      'Inline `- [x] Others` example',
      '```markdown',
      '- [x] Fix bug(s)',
      '- [x] New feature(s)',
      '```',
      '~~~',
      '- [x] Others',
      '~~~',
      '- [x] Otherside',
      '- [x] Fix bug(s)s',
      '- [x] New feature(s) extra text',
      '- [x] Fix',
    ].join('\n')

    const { github, added } = createFakeGithub()
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: { number: 14, body, base: { ref: 'main' } },
    })

    expect(added).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 14, labels: ['to main'] },
    ])
  })

  it('ignores removeLabel errors and skips addLabels when already in sync', async () => {
    const { github, added, removed } = createFakeGithub({
      labelsPages: [[{ name: 'bug' }, { name: 'others' }, { name: 'to main' }]],
      eventsPages: [[labelEvent('others', LABELER)]],
      failRemove: true,
    })
    await reconcileCheckboxAndBranchLabels({
      github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pr: { number: 15, body: '- [x] Fix bug(s)', base: { ref: 'main' } },
    })
    expect(added).toEqual([])
    expect(removed).toHaveLength(1)
  })
})

describe('checkAndLabelConflict', () => {
  it('adds conflict label when mergeable is false and removes it when mergeable is true', async () => {
    const conflict = createFakeGithub({
      pullsByNumber: { 20: { mergeable: false } },
      labelsPages: [[]],
    })
    await checkAndLabelConflict({
      github: conflict.github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pull_number: 20,
      pollIntervalMs: 0,
    })
    expect(conflict.added).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 20, labels: ['conflict'] },
    ])

    const resolved = createFakeGithub({
      pullsByNumber: { 21: { mergeable: true } },
      labelsPages: [[{ name: 'to main' }], [{ name: 'conflict' }]],
    })
    await checkAndLabelConflict({
      github: resolved.github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pull_number: 21,
      pollIntervalMs: 0,
    })
    expect(resolved.added).toEqual([])
    expect(resolved.removed).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 21, name: 'conflict' },
    ])
  })

  it('polls when mergeable is initially null and leaves labels alone if still unresolved', async () => {
    const settles = createFakeGithub({
      pullsByNumber: { 22: [{ mergeable: null }, { mergeable: false }] },
    })
    await checkAndLabelConflict({
      github: settles.github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pull_number: 22,
      maxAttempts: 3,
      pollIntervalMs: 0,
    })
    expect(settles.pullGetRequests).toHaveLength(2)
    expect(settles.added).toHaveLength(1)

    const unresolved = createFakeGithub({
      pullsByNumber: { 23: [{ mergeable: null }, { mergeable: null }] },
      labelsPages: [[{ name: 'conflict' }]],
    })
    await checkAndLabelConflict({
      github: unresolved.github,
      owner: 'betterlib',
      repo: 'hono-feed',
      pull_number: 23,
      maxAttempts: 2,
      pollIntervalMs: 0,
    })
    expect(unresolved.pullGetRequests).toHaveLength(2)
    expect(unresolved.labelRequests).toHaveLength(0)
    expect(unresolved.added).toEqual([])
    expect(unresolved.removed).toEqual([])
  })
})

describe('event wrappers and bulk recheck', () => {
  it('resolves PR from pull_request_target or PR issue_comment and ignores plain issues', async () => {
    const pr = { number: 30, body: '- [x] Fix bug(s)', base: { ref: 'main' } }
    const { github } = createFakeGithub({ pullsByNumber: { 30: pr } })

    expect(
      await getPullRequest({
        github,
        context: { repo: { owner: 'betterlib', repo: 'hono-feed' }, payload: { pull_request: pr } },
      }),
    ).toEqual({ owner: 'betterlib', repo: 'hono-feed', pr })

    expect(
      await getPullRequest({
        github,
        context: {
          repo: { owner: 'betterlib', repo: 'hono-feed' },
          payload: { issue: { number: 30, pull_request: {} } },
        },
      }),
    ).toEqual({ owner: 'betterlib', repo: 'hono-feed', pr })

    expect(
      await getPullRequest({
        github,
        context: {
          repo: { owner: 'betterlib', repo: 'hono-feed' },
          payload: { issue: { number: 99 } },
        },
      }),
    ).toBeNull()
  })

  it('skips single-PR entrypoints when comment is on a plain issue', async () => {
    const { github, added, pullGetRequests } = createFakeGithub()
    const context = {
      repo: { owner: 'betterlib', repo: 'hono-feed' },
      payload: { issue: { number: 99 } },
    }
    await runCheckboxAndBranchLabels({ github, context })
    await runConflictLabel({ github, context })
    expect(added).toEqual([])
    expect(pullGetRequests).toEqual([])
  })

  it('rechecks every paginated open PR targeting the pushed branch', async () => {
    const pr1 = { number: 40, body: '- [x] Fix bug(s)', base: { ref: 'main' } }
    const pr2 = { number: 41, body: '- [x] Others', base: { ref: 'main' } }
    const { github, added, pullListRequests } = createFakeGithub({
      openPrPages: [[pr1], [pr2]],
      pullsByNumber: {
        40: { mergeable: false },
        41: { mergeable: true },
      },
    })

    await runRecheckOnPush({
      github,
      context: {
        repo: { owner: 'betterlib', repo: 'hono-feed' },
        ref: 'refs/heads/main',
      },
    })

    expect(pullListRequests[0]).toMatchObject({
      owner: 'betterlib',
      repo: 'hono-feed',
      state: 'open',
      base: 'main',
      per_page: 100,
    })
    expect(added).toEqual([
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 40, labels: ['bug', 'to main'] },
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 40, labels: ['conflict'] },
      { owner: 'betterlib', repo: 'hono-feed', issue_number: 41, labels: ['others', 'to main'] },
    ])
  })
})
