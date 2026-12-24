import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

const source = new URL('./Code.gs', import.meta.url)

// Runs Code.gs against in-memory stand-ins for the Google services it uses.
function store() {
  const files = []
  const props = new Map([['REPORTS_FOLDER_ID', 'folder-1']])
  const folder = {
    createFile(name, content, mime) {
      const file = { id: `file-${files.length}`, name, content, mime }
      files.push(file)
      return { getId: () => file.id }
    },
  }
  const context = vm.createContext({
    console: { error() {} },
    DriveApp: {
      getFolderById: (id) => { assert.equal(id, 'folder-1'); return folder },
      getFileById: (id) => ({ getBlob: () => ({ getDataAsString: () => files.find((f) => f.id === id).content }) }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => props.get(k) ?? null,
        setProperty: (k, v) => { props.set(k, v) },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({ text, setMimeType() { return this } }),
    },
    Utilities: {
      getUuid: () => randomUUID(),
      formatDate: (date, timeZone) => new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(date),
    },
  })
  if (existsSync(source)) vm.runInContext(readFileSync(source, 'utf8'), context)
  return {
    files,
    postRaw: (contents) => JSON.parse(context.doPost({ postData: { contents } }).text),
    post(body) { return this.postRaw(JSON.stringify(body)) },
    getText: (parameter) => context.doGet({ parameter }).text,
    get(parameter) { return JSON.parse(this.getText(parameter)) },
  }
}

const completedAt = Date.UTC(2026, 11, 23, 18, 0) // already 24 December in Vietnam

test('saves one md file and reads back only the share data', () => {
  const s = store()
  const share = { name: 'Lê Thử', completedAt }
  const { code } = s.post({ share, report: '# R\n- Email: a@example.com' })
  assert.match(code, /^[A-Za-z0-9]{8}$/)
  assert.equal(s.files.length, 1)
  assert.equal(s.files[0].name, `2026-12-24 Lê Thử (${code}).md`)
  assert.ok(s.files[0].content.startsWith('# R\n'))
  assert.deepEqual(s.get({ code }), { data: share })
  assert.ok(!s.getText({ code }).includes('a@example.com'))
})

test('odd names save and read back', () => {
  const s = store()
  const share = { name: 'A/B\n--> <x>', completedAt }
  const { code } = s.post({ share, report: '# R' })
  assert.doesNotMatch(s.files[0].name, /[\\/:*?"<>|\n]/)
  assert.equal(s.files[0].content.match(/-->/g).length, 1)
  assert.deepEqual(s.get({ code }), { data: share })
})

test('a note that imitates the share line does not change the link', () => {
  const s = store()
  const share = { name: 'Lê Thử', completedAt }
  const { code } = s.post({ share, report: '# R\n<!-- share:{"name":"fake"} -->' })
  assert.deepEqual(s.get({ code }), { data: share })
})

test('rejects bad posts', () => {
  const s = store()
  const share = { name: 'Lê Thử', completedAt }
  assert.ok(s.postRaw('not json').error)
  assert.ok(s.postRaw('null').error)
  assert.ok(s.post({ share }).error)
  assert.ok(s.post({ share: { completedAt }, report: '# R' }).error)
  assert.ok(s.post({ share: { name: 'x', completedAt: 'soon' }, report: '# R' }).error)
  assert.ok(s.post({ share, report: 'x'.repeat(200001) }).error)
  assert.equal(s.files.length, 0)
})

test('unknown code', () => {
  const s = store()
  for (const parameter of [{ code: 'abcd1234' }, { code: '__proto__' }, {}]) {
    assert.deepEqual(s.get(parameter), { error: 'not found' })
  }
})
