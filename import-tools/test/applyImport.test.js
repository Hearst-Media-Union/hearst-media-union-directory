import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import XLSX from 'xlsx'

// The client captures fetch during initialization. Install the stub before importing the importer.
process.env.SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'isolated-test-key'
let handler
globalThis.fetch = async (input, init) => handler(new Request(input, init))
const { applyImport } = await import('../dist/execution/applyImport.js')

const directory = mkdtempSync(join(tmpdir(), 'import-test-'))
const workbookPath = join(directory, 'fixture.xlsx')
const workbook = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(
  workbook,
  XLSX.utils.json_to_sheet([{ Name: 'Fixture' }]),
  'Employee Data',
)
XLSX.writeFile(workbook, workbookPath)
after(() => rmSync(directory, { recursive: true, force: true }))

const input = { workbookPath, sourceFilename: 'fixture.xlsx', monthLabel: '2026-01' }
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function mockDatabase({ failCreate = false, failSnapshot = false, failMark = false } = {}) {
  const updates = []
  handler = async (request) => {
    const table = new URL(request.url).pathname.split('/').pop()
    if (table === 'import_batches' && request.method === 'POST') {
      return failCreate ? json({ message: 'batch insert failed' }, 500) : json({ id: 'batch-1' })
    }
    if (table === 'import_snapshots' && request.method === 'POST') {
      return failSnapshot ? json({ message: 'snapshot failed' }, 500) : json(null, 201)
    }
    if (table === 'import_batches' && request.method === 'PATCH') {
      const update = await request.json()
      updates.push(update)
      if (update.status === 'failed')
        return failMark ? json({ message: 'status update failed' }, 500) : json({ id: 'batch-1' })
      return json(null)
    }
    throw new Error(`Unexpected request: ${request.method} ${table}`)
  }
  return updates
}

test('successful import finalizes the batch', async () => {
  const updates = mockDatabase()
  const result = await applyImport(input)
  assert.equal(result.importBatchId, 'batch-1')
  assert.deepEqual(
    updates.map((update) => update.status),
    ['completed'],
  )
})

test('a failed write marks the batch failed and preserves the import error', async () => {
  const updates = mockDatabase({ failSnapshot: true })
  await assert.rejects(applyImport(input), /Failed to create import snapshots: snapshot failed/)
  assert.deepEqual(
    updates.map((update) => update.status),
    ['failed'],
  )
})

test('a failed status update is reported without masking the import error', async () => {
  const updates = mockDatabase({ failSnapshot: true, failMark: true })
  const messages = []
  const originalError = console.error
  console.error = (...args) => messages.push(args.join(' '))
  try {
    await assert.rejects(applyImport(input), /Failed to create import snapshots: snapshot failed/)
  } finally {
    console.error = originalError
  }
  assert.deepEqual(
    updates.map((update) => update.status),
    ['failed'],
  )
  assert.ok(messages.some((message) => message.includes('status update failed')))
})

test('batch creation failure does not attempt to update a batch', async () => {
  const updates = mockDatabase({ failCreate: true })
  await assert.rejects(applyImport(input), /Failed to create import batch: batch insert failed/)
  assert.deepEqual(updates, [])
})
