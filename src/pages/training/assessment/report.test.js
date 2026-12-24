import test from 'node:test'
import assert from 'node:assert/strict'
import { SKILLS, BEHAVIOURS } from './data.js'
import { buildReportMarkdown, buildSharePayload } from './report.js'

export const sample = (over = {}) => ({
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
