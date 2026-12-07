import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import XLSX from 'xlsx'
import { createClient } from '@supabase/supabase-js'

const url = process.env.IMPORT_IDEMPOTENCY_TEST_URL
test(
  'reapplying a workbook preserves member state without duplicate change history',
  { skip: !url },
  async () => {
    assert.equal(
      url,
      'http://127.0.0.1:55433',
      'Integration tests only run against the dedicated local test API',
    )
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role: 'postgres' })}`
    const signature = createHmac('sha256', 'local-idempotency-secret-at-least-32-chars')
      .update(unsigned)
      .digest('base64url')
    const key = `${unsigned}.${signature}`
    process.env.SUPABASE_URL = url
    process.env.SUPABASE_SERVICE_ROLE_KEY = key
    const realFetch = globalThis.fetch
    globalThis.fetch = (input, init) => {
      const requestUrl = new URL(typeof input === 'string' ? input : input.url)
      if (requestUrl.origin !== url || !requestUrl.pathname.startsWith('/rest/v1/')) {
        throw new Error('Unexpected non-local API request')
      }
      requestUrl.pathname = requestUrl.pathname.slice('/rest/v1'.length)
      return realFetch(requestUrl, init)
    }
    const db = createClient(url, key)
    const { applyImport } = await import('../dist/execution/applyImport.js')
    const { buildDryRunReport } = await import('../dist/engine/buildDryRunReport.js')
    const { getExistingMembers } = await import('../dist/adapters/getExistingMembers.js')
    const { loadWorkbook } = await import('../dist/workbook/loadWorkbook.js')
    const directory = mkdtempSync(join(tmpdir(), 'hmu-idempotency-'))
    try {
      const seed = await db
        .from('members')
        .insert([
          {
            employee_number: 'test-1',
            member_source: 'hearst_import',
            legal_first_name: 'Alex',
            legal_last_name: 'Example',
            assignment_name: 'Writer',
            is_active: true,
          },
          {
            employee_number: 'test-2',
            member_source: 'hearst_import',
            legal_first_name: 'Sam',
            legal_last_name: 'Example',
            is_active: true,
          },
        ])
        .select('id, employee_number')
      if (seed.error) throw seed.error
      const alex = seed.data.find((row) => row.employee_number === 'test-1')
      const sensitive = await db
        .from('member_sensitive_details')
        .insert({ member_id: alex.id, annual_salary_or_hourly_rate: 50 })
      if (sensitive.error) throw sensitive.error
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet([
          {
            'Employee Number': 'test-1',
            'Legal First Name': 'Alex',
            'Legal Last Name': 'Example',
            'Assignment Name': 'Editor',
            'Annual Salary Hourly Rate': 60,
          },
          {
            'Employee Number': 'test-3',
            'Legal First Name': 'Taylor',
            'Legal Last Name': 'Example',
            'Annual Salary Hourly Rate': 70,
          },
        ]),
        'Employee Data',
      )
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet([
          { 'Employee Number': 'test-2', 'Legal First Name': 'Sam', 'Legal Last Name': 'Example' },
        ]),
        'Leavers',
      )
      const workbookPath = join(directory, 'synthetic.xlsx')
      XLSX.writeFile(workbook, workbookPath)
      const input = { workbookPath, sourceFilename: 'synthetic.xlsx', monthLabel: '2026-01' }
      const first = await applyImport(input)
      const before = await db
        .from('members')
        .select('employee_number,is_active,assignment_name,inactive_reason')
        .order('employee_number')
      const history = await db
        .from('member_change_history')
        .select('member_id,field_name,old_value,new_value,import_batch_id')
      const second = await applyImport(input)
      const after = await db
        .from('members')
        .select('employee_number,is_active,assignment_name,inactive_reason')
        .order('employee_number')
      const historyAfter = await db
        .from('member_change_history')
        .select('member_id,field_name,old_value,new_value,import_batch_id')
      const snapshots = await db.from('import_snapshots').select('import_batch_id')
      const batches = await db.from('import_batches').select('id,status')
      for (const result of [before, history, after, historyAfter, snapshots, batches])
        if (result.error) throw result.error
      assert.deepEqual(after.data, before.data)
      assert.equal(first.createdCount, 1)
      assert.ok(first.historyRowCount > 0)
      assert.equal(second.createdCount, 0)
      assert.equal(second.historyRowCount, 0)
      assert.equal(historyAfter.data.length, history.data.length)
      assert.equal(
        snapshots.data.filter((row) => row.import_batch_id === first.importBatchId).length,
        3,
      )
      assert.equal(
        snapshots.data.filter((row) => row.import_batch_id === second.importBatchId).length,
        3,
      )
      assert.deepEqual(batches.data.map((row) => row.status).sort(), ['completed', 'completed'])
      const parsed = loadWorkbook(workbookPath)
      const report = buildDryRunReport(workbookPath, await getExistingMembers(parsed.rows))
      assert.equal(report.historyActionPlan.totalHistoryRowCount, 0)

      const overlap = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(
        overlap,
        XLSX.utils.json_to_sheet([
          {
            'Employee Number': 'test-4',
            'Legal First Name': 'Morgan',
            'Legal Last Name': 'Example',
          },
        ]),
        'Employee Data',
      )
      XLSX.utils.book_append_sheet(
        overlap,
        XLSX.utils.json_to_sheet([
          {
            'Employee Number': 'test-4',
            'Legal First Name': 'Morgan',
            'Legal Last Name': 'Example',
          },
        ]),
        'Leavers',
      )
      XLSX.utils.book_append_sheet(
        overlap,
        XLSX.utils.json_to_sheet([{ 'Person Number': 'test-4' }]),
        'Out of Unit Promotions',
      )
      const overlapPath = join(directory, 'overlap.xlsx')
      XLSX.writeFile(overlap, overlapPath)
      const overlapInput = { ...input, workbookPath: overlapPath, sourceFilename: 'overlap.xlsx' }
      await applyImport(overlapInput)
      const overlapSecond = await applyImport(overlapInput)
      assert.equal(
        overlapSecond.historyRowCount,
        0,
        'Reapplying an active/leaver overlap should not create duplicate status history',
      )
      const overlapMember = await db
        .from('members')
        .select('is_active,inactive_reason')
        .eq('employee_number', 'test-4')
        .single()
      if (overlapMember.error) throw overlapMember.error
      assert.deepEqual(overlapMember.data, {
        is_active: false,
        inactive_reason: 'promoted_out_of_union',
      })
      const overlapParsed = loadWorkbook(overlapPath)
      const overlapReport = buildDryRunReport(
        overlapPath,
        await getExistingMembers(overlapParsed.rows),
      )
      assert.equal(overlapReport.historyActionPlan.totalHistoryRowCount, 0)
    } finally {
      globalThis.fetch = realFetch
      rmSync(directory, { recursive: true, force: true })
    }
  },
)
