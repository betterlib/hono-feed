// Shared by checkbox-and-branch-labels.cjs (single PR, event-triggered) and recheck-labels-on-push.cjs (bulk, triggered by a push to a base branch). Keeps two label categories in sync with the PR's current state:
//  - bug / enhancement / others, from which PULL_REQUEST_TEMPLATE.md checkbox is checked
//  - to main / to others, from the PR's base branch
// Each call reconciles the PR's labels against the desired set below, adding what's missing and removing any of these owned labels that no longer apply. A checkbox label added by someone else, such as a maintainer, is kept. Labels outside this set are untouched.

// Remove fenced code blocks (``` or ~~~) so quoted PR templates aren't treated as live checkboxes.
function stripFencedCodeBlocks(body) {
  const lines = body.replace(/\r\n?/g, '\n').split('\n')
  const kept = []
  let fence = null
  for (const line of lines) {
    const match = line.match(/^[ \t]{0,3}(`{3,}|~{3,})/)
    if (fence) {
      if (
        match &&
        match[1][0] === fence[0] &&
        match[1].length >= fence.length &&
        /^[ \t]*$/.test(line.slice(match[0].length))
      ) {
        fence = null
      }
      continue
    }
    if (match && (match[1][0] === '~' || !line.slice(match[0].length).includes('`'))) {
      fence = match[1]
      continue
    }
    kept.push(line)
  }
  return kept.join('\n')
}

// Matches a standalone task-list line like "- [x] Fix bug(s)" (any case/horizontal whitespace).
function isChecked(body, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^[ \\t]*-[ \\t]+\\[[xX]\\][ \\t]+${escaped}[ \\t]*$`, 'm').test(body)
}

const CHECKBOX_LABELS = ['bug', 'enhancement', 'others']
const BRANCH_LABELS = ['to main', 'to others']

// The account behind the workflow's GITHUB_TOKEN.
const LABELER_LOGIN = 'github-actions[bot]'

async function fetchLabelsLastAddedByLabeler({ github, owner, repo, issue_number }) {
  const events = await github.paginate(github.rest.issues.listEvents, {
    owner,
    repo,
    issue_number,
    per_page: 100,
  })
  const lastAddedBy = new Map()
  // Events come oldest first, so a later addition overwrites an earlier one.
  for (const { event, label, actor } of events) {
    if (event === 'labeled') lastAddedBy.set(label.name, actor?.login)
  }
  return new Set([...lastAddedBy.keys()].filter((name) => lastAddedBy.get(name) === LABELER_LOGIN))
}

async function reconcileCheckboxAndBranchLabels({ github, owner, repo, pr }) {
  const issue_number = pr.number
  const body = stripFencedCodeBlocks(pr.body || '')

  const desired = new Set()
  if (isChecked(body, 'Fix bug(s)')) desired.add('bug')
  if (isChecked(body, 'New feature(s)')) desired.add('enhancement')
  if (isChecked(body, 'Others')) desired.add('others')
  desired.add(pr.base.ref === 'main' ? 'to main' : 'to others')

  const current = await github.paginate(github.rest.issues.listLabelsOnIssue, {
    owner,
    repo,
    issue_number,
    per_page: 100,
  })
  const currentNames = current.map((l) => l.name)

  const toAdd = [...desired].filter((l) => !currentNames.includes(l))
  const isStale = (l) => currentNames.includes(l) && !desired.has(l)
  const staleCheckboxLabels = CHECKBOX_LABELS.filter(isStale)
  const addedByLabeler = staleCheckboxLabels.length
    ? await fetchLabelsLastAddedByLabeler({ github, owner, repo, issue_number })
    : new Set()
  const toRemove = [
    ...staleCheckboxLabels.filter((l) => addedByLabeler.has(l)),
    ...BRANCH_LABELS.filter(isStale),
  ]

  if (toAdd.length) {
    await github.rest.issues.addLabels({ owner, repo, issue_number, labels: toAdd })
  }
  for (const name of toRemove) {
    await github.rest.issues.removeLabel({ owner, repo, issue_number, name }).catch(() => {})
  }
}

module.exports = { reconcileCheckboxAndBranchLabels }
