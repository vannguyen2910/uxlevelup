import test from 'node:test'
import assert from 'node:assert/strict'
import { SKILLS, BEHAVIOURS } from './data.js'
import { buildReportMarkdown, buildSharePayload, completionEmail, saveThenEmail } from './report.js'

const sample = (over = {}) => ({
  name: 'Lê Thử Nghiệm', email: 'someone@example.com', experience: '3–5 years', target: 'Senior',
  skills: Object.fromEntries(SKILLS.map((s) => [s.id, 2])),
  behaviours: Object.fromEntries(BEHAVIOURS.map((b) => [b.id, 'practising'])),
  directions: ['e2e-service'], deprioritised: [], notes: {},
  completedAt: Date.UTC(2026, 11, 24, 2, 35), ...over,
})

test('report has the person, every skill and every behaviour', () => {
  const md = buildReportMarkdown(sample())
  assert.ok(md.startsWith('# Self-assessment: Lê Thử Nghiệm\n'))
  assert.match(md, /- Email: someone@example\.com/)
  assert.match(md, /- Completed: 2026-12-24 09:35 \(Vietnam time\)/)
  assert.match(md, /- Readiness: 62%/)
  for (const x of [...SKILLS, ...BEHAVIOURS]) assert.ok(md.includes(`| ${x.name} |`), x.name)
  assert.match(md, /\| User Research \| Capable \| Strong \| \+1\.0 \|/)
  assert.ok(md.includes('- E2E / Service Designer'))
})

test('notes stay inside their quote', () => {
  const md = buildReportMarkdown(sample({ notes: { 'user-research': 'dòng một\n# not a heading' } }))
  assert.ok(md.includes('> dòng một\n> # not a heading'))
})

test('missing answers read as plain words', () => {
  const md = buildReportMarkdown(sample({ skills: {}, behaviours: {}, directions: [] }))
  assert.match(md, /Not rated/)
  assert.match(md, /None selected/)
  assert.doesNotMatch(md, /undefined|null|NaN/)
})

test('share payload leaves out email and notes', () => {
  const keys = Object.keys(buildSharePayload(sample({ notes: { writing: 'secret' } }))).sort()
  assert.deepEqual(keys, ['behaviours', 'completedAt', 'deprioritised', 'directions', 'experience', 'name', 'skills', 'target'])
})

test('saved: normal email without the report', () => {
  const { subject, fields } = completionEmail(sample(), 'https://x.test/?r=abc12345')
  assert.equal(subject, 'Self-assessment completed')
  assert.equal(fields.results_link, 'https://x.test/?r=abc12345')
  assert.equal(fields.readiness_score, '62%')
  assert.equal('report_md' in fields, false)
})

test('not saved: email says so and carries the report', () => {
  const { subject, fields } = completionEmail(sample(), null)
  assert.equal(subject, 'Self-assessment completed (REPORT NOT SAVED)')
  assert.equal(fields.report_md, buildReportMarkdown(sample()))
})

test('huge Vietnamese notes still fit in a keepalive request', () => {
  const { fields } = completionEmail(sample({ notes: { writing: 'ệ'.repeat(100000) } }), null)
  assert.ok(Buffer.byteLength(fields.report_md) <= 40100)
  assert.ok(fields.report_md.endsWith('[Report cut here: too long for email]'))
})

test('a normal amount of notes reaches the fallback email whole', () => {
  const notes = Object.fromEntries([...SKILLS, ...BEHAVIOURS].map((x) => [x.id, 'n'.repeat(900)]))
  const state = sample({ notes })
  assert.equal(completionEmail(state, null).fields.report_md, buildReportMarkdown(state))
})

// Finishes a report with a save the test controls, and records the emails.
function finishing() {
  const page = new EventTarget()
  const emails = []
  let settle
  const done = saveThenEmail(sample(), {
    save: () => new Promise((resolve) => { settle = resolve }),
    linkTo: (code) => `https://x.test/?r=${code}`,
    email: (subject, fields) => emails.push({ subject, ...fields }),
    page,
  })
  return { page, emails, done, settle: (code) => settle(code) }
}

test('saved: one email with the link, none when the page closes later', async () => {
  const f = finishing()
  f.settle('abc12345')
  assert.equal(await f.done, 'abc12345')
  f.page.dispatchEvent(new Event('pagehide'))
  assert.equal(f.emails.length, 1)
  assert.equal(f.emails[0].results_link, 'https://x.test/?r=abc12345')
})

test('closing the page during the save still emails the report, once', async () => {
  const f = finishing()
  f.page.dispatchEvent(new Event('pagehide'))
  assert.equal(f.emails.length, 1)
  assert.equal(f.emails[0].report_md, buildReportMarkdown(sample()))
  f.settle('abc12345')
  await f.done
  assert.equal(f.emails.length, 1)
})
