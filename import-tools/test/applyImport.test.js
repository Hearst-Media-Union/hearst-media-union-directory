import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import XLSX from 'xlsx'
import { createClient } from '@supabase/supabase-js'

// The client captures fetch during initialization. Install the stub before importing the importer.
process.env.SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'isolated-test-key'
let handler
globalThis.fetch = async (input, init) => handler(new Request(input, init))
const { applyImport, applyImportBuffer } = await import('../dist/execution/applyImport.js')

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

test('uploaded workbook bytes use the supplied database client', async () => {
  const updates = mockDatabase()
  const client = createClient('http://127.0.0.1:54321', 'isolated-test-key')
  const result = await applyImportBuffer(
    readFileSync(workbookPath),
    {
      sourceFilename: 'fixture.xlsx',
      monthLabel: '2026-01',
    },
    client,
  )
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

test('apply executes the reviewed plan for duplicate and overlapping sheets', async () => {
  const fixturePath = join(directory, 'overlaps.xlsx')
  const fixture = XLSX.utils.book_new()
  const active = [
    { 'Employee Number': '1', 'Legal First Name': 'Old', 'Assignment Name': 'Old' },
    {
      'Employee Number': '1',
      'Legal First Name': 'New',
      'Assignment Name': 'Editor',
      'Annual Salary Hourly Rate': 20,
    },
    { 'Employee Number': '2', 'Legal First Name': 'Created', 'Annual Salary Hourly Rate': 30 },
    { 'Legal First Name': 'Missing number' },
  ]
  const leavers = [
    { 'Employee Number': '1', 'Action Name': 'Left Company' },
    { 'Employee Number': '2' },
  ]
  const promotions = [{ 'Person Number': '1' }]
  XLSX.utils.book_append_sheet(fixture, XLSX.utils.json_to_sheet(active), 'Employee Data')
  XLSX.utils.book_append_sheet(fixture, XLSX.utils.json_to_sheet(leavers), 'Leavers')
  XLSX.utils.book_append_sheet(
    fixture,
    XLSX.utils.json_to_sheet(promotions),
    'Out of Unit Promotions',
  )
  XLSX.writeFile(fixture, fixturePath)
  const existingRow = {
    id: 'member-1',
    employee_number: '1',
    is_active: false,
    legal_first_name: 'Old',
    legal_last_name: null,
    preferred_name: null,
    work_email: null,
    primary_phone: null,
    location: null,
    assignment_name: 'Old',
    unit_title: null,
    brand: null,
    unit_tier: null,
  }
  const sensitive = {
    member_id: 'member-1',
    annual_salary_or_hourly_rate: 10,
    date_of_birth: null,
    gender: null,
    ethnicity: null,
  }
  const requests = []
  handler = async (request) => {
    const table = new URL(request.url).pathname.split('/').pop()
    const body = request.method === 'GET' ? null : await request.json()
    requests.push({ table, method: request.method, body })
    if (request.method === 'GET' && table === 'members') return json([existingRow])
    if (request.method === 'GET' && table === 'member_sensitive_details') return json([sensitive])
    if (request.method === 'POST' && table === 'import_batches') return json({ id: 'batch-2' })
    if (request.method === 'POST' && table === 'members')
      return json(body.map((row) => ({ ...row, id: 'member-2' })))
    if (request.method === 'POST' || request.method === 'PATCH') return json(null, 201)
    throw new Error(`Unexpected request: ${request.method} ${table}`)
  }
  const { getExistingMembers } = await import('../dist/adapters/getExistingMembers.js')
  const { buildDryRunReport } = await import('../dist/engine/buildDryRunReport.js')
  const existing = await getExistingMembers({ active, leavers, promotions })
  const report = buildDryRunReport(fixturePath, existing)
  const result = await applyImport({ ...input, workbookPath: fixturePath })
  assert.equal(result.createdCount, report.memberActionPlan.toCreateCount)
  assert.equal(result.updatedCount, report.memberActionPlan.toUpdateCount)
  assert.equal(result.inactiveCount, report.memberActionPlan.toInactivateCount)
  assert.equal(result.historyRowCount, report.historyActionPlan.totalHistoryRowCount)
  const inserts = requests
    .filter((r) => r.table === 'members' && r.method === 'POST')
    .flatMap((r) => r.body)
  assert.deepEqual(
    inserts.map((r) => r.employee_number),
    ['2'],
  )
  const memberUpdates = requests
    .filter((r) => r.table === 'members' && r.method === 'PATCH')
    .map((r) => r.body)
  assert.deepEqual(
    memberUpdates.map((row) => row.is_active),
    [true, false, false, false],
  )
  assert.equal(memberUpdates[0].legal_first_name, 'New')
  assert.equal(memberUpdates.at(-1).inactive_reason, 'promoted_out_of_union')
  const history = requests.filter((r) => r.table === 'member_change_history').flatMap((r) => r.body)
  assert.deepEqual(
    history.map((row) => [row.field_name, row.old_value, row.new_value]),
    report.sampleActions.historyRows.map((row) => [row.fieldName, row.previousValue, row.newValue]),
  )
  assert.equal(requests.find((r) => r.table === 'import_snapshots').body.length, 7)
})

test('unchanged active member creates no field history or sensitive upsert', async () => {
  const fixturePath = join(directory, 'unchanged.xlsx')
  const fixture = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    fixture,
    XLSX.utils.json_to_sheet([{ 'Employee Number': '1', 'Legal First Name': 'Alex' }]),
    'Employee Data',
  )
  XLSX.writeFile(fixture, fixturePath)
  const existing = {
    id: 'member-1',
    employee_number: '1',
    is_active: true,
    legal_first_name: 'Alex',
    legal_last_name: null,
    preferred_name: null,
    work_email: null,
    primary_phone: null,
    location: null,
    assignment_name: null,
    unit_title: null,
    brand: null,
    unit_tier: null,
  }
  const requests = []
  handler = async (request) => {
    const table = new URL(request.url).pathname.split('/').pop()
    requests.push({ table, method: request.method })
    if (request.method === 'GET' && table === 'members') return json([existing])
    if (request.method === 'GET' && table === 'member_sensitive_details') return json([])
    if (request.method === 'POST' && table === 'import_batches')
      return json({ id: 'batch-unchanged' })
    if (request.method === 'POST' || request.method === 'PATCH') return json(null, 201)
    throw new Error(`Unexpected request: ${request.method} ${table}`)
  }
  const result = await applyImport({ ...input, workbookPath: fixturePath })
  assert.equal(result.historyRowCount, 0)
  assert.equal(result.sensitiveDetailUpdateCount, 0)
  assert.equal(
    requests.some((request) => request.table === 'member_change_history'),
    false,
  )
  assert.equal(
    requests.some(
      (request) => request.table === 'member_sensitive_details' && request.method === 'POST',
    ),
    false,
  )
})
