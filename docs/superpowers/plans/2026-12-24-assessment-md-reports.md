# Assessment Markdown Reports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Tóm tắt cho Winnie

- Mỗi khi có người **làm xong** assessment, một file `.md` tự xuất hiện trong Google Drive của bạn, ở `02_Personal/02_Website Notes/Assessment Reports/`. Ví dụ: `2026-12-24 Tam Nguyen (k7Qm2xPa).md`.
- File có đủ: tên, email, điểm từng kỹ năng, hành vi, khoảng cách tới mục tiêu, hướng đi và ghi chú.
- Nếu Drive lưu lỗi, email báo về có tiêu đề **REPORT NOT SAVED** và chứa luôn nội dung report, nên không mất bài như lần này nữa.
- Link chia sẻ report hoạt động lại cho các bài mới. Người mở link không thấy email và ghi chú.
- Việc bạn phải tự làm: bấm cho phép (Authorize) script truy cập Google Drive, một lần.
- Không làm: cứu các bài cũ đã mất, lưu bài đang làm dở, thêm trang quản lý report.

**Goal:** Save every completed self-assessment as a private Markdown file in Winnie's Google Drive, with an email fallback that carries the report when saving fails.

**Architecture:** The browser builds the Markdown from the quiz state and POSTs it, with the share-safe answers, to a new standalone Google Apps Script web app. The script writes one `.md` file to a private Drive folder and returns a short code; GET with that code returns only the share-safe answers. If the save fails, the existing Formspree "completed" email carries the Markdown.

**Tech Stack:** Vite + React 19 (existing), Google Apps Script (V8), Node 24 built-in `node:test`. No new dependencies.

**Spec:** No separate spec. Source is Winnie's request of 2026-12-24: "save the report files, possibly as md, every time someone fills in the self-assessment form", after the old store was found returning HTTP 404 and losing reports.

## Global Constraints

- The GitHub repo (`vannguyen2910/uxlevelup`) feeds a public site: no report, email address of a respondent, or Drive folder ID is ever committed. Test data uses invented people.
- GET responses never contain `email` or `notes`.
- Never use an em dash in new site copy, report text, email subjects or comments.
- Report text is in English, matching the PDF. Names and notes are kept exactly as typed, including Vietnamese.
- Do not touch the existing "Untitled project" in Apps Script: it stores usability test results.
- Existing long `?r=` links (code longer than 20 characters) keep decoding locally.
- Pushing to `main` deploys the live site. Push only after Winnie says yes.
- Node lives in `~/.local/node/bin`; put it on `PATH` first.

## Review Focus

1. Store unreachable or hanging: the email still arrives, within about 20 seconds, with the report inside (Task 3 test).
2. Very long Vietnamese notes: browsers reject `keepalive` requests over 64 KB, which would lose the email. The emailed report is cut at 15,000 characters with a visible marker (Task 3 test).
3. Notes containing Markdown or several lines: they stay inside their quote and cannot create fake headings (Task 1 test).
4. Names with `/`, line breaks or `-->`: the file still saves and the share link still reads back (Task 2 test).
5. Skipped ratings or an empty directions list: the report shows "Not rated" / "None selected", never `undefined` (Task 1 test).

## File Structure

- Create `src/pages/training/assessment/report.js`: pure functions turning quiz state into Markdown, share payload and completion email.
- Create `src/pages/training/assessment/report.test.js`
- Create `tools/assessment-store/Code.gs`: source of truth for the Apps Script.
- Create `tools/assessment-store/Code.test.js`: runs `Code.gs` in `node:vm` with fake Google services.
- Create `tools/assessment-store/README.md`: deploy steps.
- Modify `src/pages/training/assessment/engine.js:46-104` (store calls) and `:419-433` (`finishNewReport`).
- Modify `package.json`: add `"test": "node --test \"{src,tools}/**/*.test.js\""`.

---

### Task 1: Build the Markdown report

**Files:**
- Create: `src/pages/training/assessment/report.js`
- Test: `src/pages/training/assessment/report.test.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: `scoring.js` functions, all taking `state`; `SKILLS`, `BEHAVIOURS`, `DIRECTIONS`, `TARGET_LEVELS`, `LEVEL_NAMES` from `data.js`.
- Produces:
  - `buildReportMarkdown(state) -> string`
  - `buildSharePayload(state) -> { name, experience, target, skills, behaviours, directions, deprioritised, completedAt }`

- [ ] **Step 1: Add the `test` script to `package.json` and write the failing tests**

```js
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
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, `report.js` not found.

- [ ] **Step 3: Implement both functions in `report.js`**

Sections, in order: title; bullet list (Email, Experience, Target, Completed, Archetype, Readiness, AI readiness, Rating calibration); `## Directions`; `## Core skills` table (Skill, Self, Target, Gap; gap is `+x.x`, or `At target`); `## Operating behaviours` table (Behaviour, Level); `## Biggest gap` (`getCriticalGap`, with `getRationale`); `## Deprioritised skills` by name; `## Notes` (`###` per item with a note, every line prefixed `> `). Empty lists print `None selected`; no notes prints `No notes`. Target level name is `LEVEL_NAMES[Math.round(TARGET_LEVELS[target] || 2)]`, as in the PDF. Collapse whitespace in the name to single spaces. Format time with `Intl.DateTimeFormat` in `Asia/Ho_Chi_Minh`.

- [ ] **Step 4: Run `npm test`.** Expected: 4 pass. If the readiness assertion alone fails, recompute by hand from `getReadinessScore` (2/3 × 0.7 + 0.5 × 0.3 = 61.7%, rounded to 62) before changing either side.

- [ ] **Step 5: Commit** `feat: build assessment report as markdown`

---

### Task 2: Apps Script store that writes to Drive

**Files:**
- Create: `tools/assessment-store/Code.gs`, `tools/assessment-store/README.md`
- Test: `tools/assessment-store/Code.test.js`

**Interfaces:**
- Produces, over HTTP:
  - `POST` body `{ share: <buildSharePayload result>, report: <markdown string> }` returns `{ code }` or `{ error }`
  - `GET ?code=<code>` returns `{ data: <share> }` or `{ error: 'not found' }`

- [ ] **Step 1: Write failing tests** in `Code.test.js`. Load `Code.gs` with `vm.runInNewContext`, passing in-memory fakes for `DriveApp`, `PropertiesService`, `ContentService` and `Utilities`. Cover:

```js
test('saves one md file and reads back only the share data')
// post({share:{name:'Lê Thử', completedAt}, report:'# R\n- Email: a@example.com'})
// code matches /^[A-Za-z0-9]{8}$/; exactly 1 file, named '2026-12-24 Lê Thử (<code>).md'
// file content includes '# R'; GET deepEquals {data: share}; GET text does not include 'a@example.com'
test('odd names save and read back')      // name 'A/B\n--> <x>' round-trips exactly; filename has no / or newline
test('rejects bad posts')                 // invalid JSON, missing report, missing share.name, body over 200000 chars: {error}, 0 files
test('unknown code')                      // {error:'not found'}; also for code '__proto__' and missing code
```

- [ ] **Step 2: Run `npm test`.** Expected: the new tests FAIL.

- [ ] **Step 3: Implement `doPost(e)` and `doGet(e)` in `Code.gs`**

- Folder: `DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('REPORTS_FOLDER_ID'))`.
- File: `folder.createFile(name, content, 'text/markdown')`. Content is the report followed by a last line `<!-- share:{json} -->`, with `<` and `>` in the JSON written as `\u003c` and `\u003e` so a name cannot close the comment.
- Code: 8 characters taken from `Utilities.getUuid()` with dashes removed. After the file exists, store script property `r_<code>` = file ID. GET accepts only `/^[A-Za-z0-9]{8}$/`, finds the file by that property, and parses the last `<!-- share:` line.
- Filename date from `share.completedAt` with `Utilities.formatDate(date, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd')`; replace `\ / : * ? " < > |` and control characters with a space, cut the name at 60 characters.
- Replies are JSON through `ContentService`. Caught errors reply `{ error: 'server' }` and `console.error` the detail.
- Add this comment: `shortcut: anyone who finds the URL can post files, add a rate limit if spam appears`.

- [ ] **Step 4: Run `npm test`.** Expected: all pass.

- [ ] **Step 5: Write `README.md`** with these deploy steps: create a standalone project named `Assessment Report Store`; paste `Code.gs`; add script property `REPORTS_FOLDER_ID`; Deploy > New deployment > Web app, execute as **Me**, access **Anyone**. For later edits use Manage deployments > Edit > New version, so the URL stays the same. Warn that deleting the project or its deployment breaks saving.

- [ ] **Step 6: Commit** `feat: add Drive-backed assessment report store`

- [ ] **Step 7: Deploy, with Winnie.** Ask before creating anything in the account. Create folder `02_Personal/02_Website Notes/Assessment Reports`, confirm its sharing is Restricted, then follow the README. Winnie clicks Authorize herself; the script asks for Drive access. Record the new `/exec` URL for Task 3.

- [ ] **Step 8: Check the live store.** POST an invented report with `curl -L`, then GET its code. Expected: `{code}`, then `{data}` without the email; the `.md` appears in the folder. Move that test file to the bin.

---

### Task 3: Connect the site, with the email fallback

**Files:**
- Modify: `src/pages/training/assessment/report.js`, `src/pages/training/assessment/engine.js`
- Test: `src/pages/training/assessment/report.test.js`

**Interfaces:**
- Consumes: Task 1 functions; Task 2 HTTP contract and URL.
- Produces: `completionEmail(state, link) -> { subject, fields }`, where `link` is a string, or `null` when the save failed.

- [ ] **Step 1: Write the failing tests**

```js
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
  assert.ok(Buffer.byteLength(fields.report_md) < 60000)
  assert.ok(fields.report_md.endsWith('[Report cut here: too long for email]'))
})
```

- [ ] **Step 2: Run `npm test`.** Expected: 3 new tests FAIL.

- [ ] **Step 3: Implement `completionEmail`.** Keep the current fields `archetype`, `readiness_score`, `directions`, `results_link`. Cut the Markdown at 15,000 characters before adding the marker.

- [ ] **Step 4: Update `engine.js`**
  - Set `REPORT_STORE_URL` to the new URL.
  - `saveReportState(s)` posts `{ share: buildSharePayload(s), report: buildReportMarkdown(s) }` with `signal: AbortSignal.timeout(20000)`, and still returns the code or `null`. Build the body inside the existing `try`.
  - `finishNewReport()` uses `completionEmail` for its `trackEvent` call.
  - Rewrite the comment block at lines 46 to 55: notes and email now go to a private Drive file, and are never returned by the share link.

- [ ] **Step 5: Run `npm test` and `npm run build`.** Expected: all pass, build succeeds.

- [ ] **Step 6: Check in the local preview, using email `test@email.com`** (it skips Formspree)
  - Finish an assessment with one note. Expected: `?r=` with 8 characters in the address bar, a new `.md` with the note, and the link opening the same report in a fresh tab without the note.
  - Block the store URL and finish again. Expected: results still show, with no crash.
  - Move the test files to the bin.

- [ ] **Step 7: Commit** `feat: save each assessment as markdown in Drive, email it if saving fails`

- [ ] **Step 8: Ask Winnie before pushing to `main`.** After the deploy, finish one assessment on the live site and confirm the file and the email both arrive.
