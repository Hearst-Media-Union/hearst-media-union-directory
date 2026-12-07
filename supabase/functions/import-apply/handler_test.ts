import { handleImportApply } from './handler.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import XLSX from 'xlsx'
import { applyImportBuffer } from '../_shared/import-engine/execution/applyImport.js'

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function upload(month = '2026-11'): Request {
  const form = new FormData()
  form.append('monthLabel', month)
  form.append('workbook', new File(['synthetic'], 'test.xlsx'))
  return new Request('http://localhost/import-apply', { method: 'POST', body: form })
}

function client(options: { signedIn?: boolean; admin?: boolean; adminError?: boolean } = {}) {
  return {
    auth: {
      getUser: async () => ({
        data: { user: options.signedIn ? { id: 'test-user' } : null },
        error: null,
      }),
    },
    rpc: async () => ({
      data: options.admin ?? false,
      error: options.adminError ? new Error('database error') : null,
    }),
  }
}

Deno.test('unauthenticated and non-admin callers cannot invoke apply', async () => {
  let writes = 0
  const apply = async () => {
    writes++
    return {}
  }
  const unauthenticated = await handleImportApply(upload(), client(), apply)
  const nonAdmin = await handleImportApply(upload(), client({ signedIn: true }), apply)
  const failedCheck = await handleImportApply(
    upload(),
    client({ signedIn: true, adminError: true }),
    apply,
  )
  assert(unauthenticated.status === 401, 'Unauthenticated request should be rejected')
  assert(nonAdmin.status === 403, 'Non-admin request should be rejected')
  assert(failedCheck.status === 500, 'Failed role lookup should fail closed')
  assert(writes === 0, 'Denied requests must not invoke apply')
})

Deno.test('invalid uploads do not invoke apply', async () => {
  let writes = 0
  const admin = client({ signedIn: true, admin: true })
  const apply = async () => {
    writes++
    return {}
  }
  const badMonth = await handleImportApply(upload('2026-13'), admin, apply)
  const badType = await handleImportApply(
    new Request('http://localhost/import-apply', { method: 'POST', body: 'bad' }),
    admin,
    apply,
  )
  assert(badMonth.status === 400, 'Invalid month should be rejected')
  assert(badType.status === 415, 'Non-multipart request should be rejected')
  assert(writes === 0, 'Invalid requests must not invoke apply')
})

Deno.test('admin upload invokes apply and returns the result', async () => {
  let received = ''
  const response = await handleImportApply(
    upload(),
    client({ signedIn: true, admin: true }),
    async (bytes, input) => {
      received = `${new TextDecoder().decode(bytes)}:${input.sourceFilename}:${input.monthLabel}`
      return { importBatchId: 'batch-1', createdCount: 1 }
    },
  )
  assert(response.status === 200, 'Admin request should succeed')
  assert(received === 'synthetic:test.xlsx:2026-11', 'Workbook and month should reach apply')
  assert((await response.json()).importBatchId === 'batch-1', 'Result should be returned')
})

Deno.test('apply errors warn that changes may be partial', async () => {
  const response = await handleImportApply(upload(), client({ signedIn: true, admin: true }), () =>
    Promise.reject(new Error('synthetic failure')),
  )
  assert(response.status === 500, 'Apply failure should return an error')
  assert(
    (await response.json()).error.includes('Some changes may have been applied'),
    'Failure should describe partial writes',
  )
})

Deno.test('admin workbook passes through the endpoint into the importer', async () => {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet([{ Name: 'Synthetic row' }]),
    'Employee Data',
  )
  const bytes = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
  const form = new FormData()
  form.append('monthLabel', '2026-11')
  form.append('workbook', new File([bytes], 'fixture.xlsx'))
  const calls: string[] = []
  const database = createClient('http://127.0.0.1:54321', 'synthetic-key', {
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init)
        const table = new URL(request.url).pathname.split('/').pop()
        calls.push(`${request.method} ${table}`)
        let body: unknown = null
        if (request.method === 'POST' && table === 'import_batches')
          body = { id: 'synthetic-batch' }
        else if (
          !(request.method === 'POST' && table === 'import_snapshots') &&
          !(request.method === 'PATCH' && table === 'import_batches')
        )
          throw new Error(`Unexpected request: ${request.method} ${table}`)
        return Response.json(body)
      },
    },
  })
  const response = await handleImportApply(
    new Request('http://localhost/import-apply', { method: 'POST', body: form }),
    client({ signedIn: true, admin: true }),
    (buffer, input) => applyImportBuffer(buffer, input, database),
  )
  assert(response.status === 200, 'Synthetic import should complete')
  assert((await response.json()).importBatchId === 'synthetic-batch', 'Batch should be returned')
  assert(
    calls.includes('POST import_snapshots') && calls.includes('PATCH import_batches'),
    'Importer should write snapshots and finalize the batch',
  )
})
