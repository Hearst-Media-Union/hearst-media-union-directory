import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

// Mock Supabase responses; no project data is read or changed.
test('archived committees disappear from member listings and return when restored', async () => {
  const server = await createServer({
    configFile: false,
    resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://localhost:54321'),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('test-key'),
    },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
  })
  try {
    const { supabase } = await server.ssrLoadModule('/src/lib/supabaseClient.ts')
    const { fetchCommittees } = await server.ssrLoadModule('/src/services/committees.ts')
    const { fetchMemberDirectory } = await server.ssrLoadModule('/src/services/memberDirectory.ts')
    const chair = {
      id: 'membership',
      is_chair: true,
      members: {
        id: 'member',
        legal_first_name: 'Sample',
        legal_last_name: 'Member',
        preferred_name: null,
        work_email: null,
        brand: null,
      },
    }
    const rows = [
      {
        id: 'one',
        name: 'Active',
        description: null,
        abbreviation: 'A',
        color: 'blue',
        display_order: 0,
        is_archived: false,
        member_committees: [chair],
      },
      {
        id: 'two',
        name: 'Archived',
        description: null,
        abbreviation: 'B',
        color: 'pink',
        display_order: 1,
        is_archived: true,
        member_committees: [chair],
      },
    ]
    const originalFrom = supabase.from
    supabase.from = (table) => {
      let activeOnly = false
      const query = {
        select() {
          return this
        },
        order() {
          return this
        },
        eq(column, value) {
          if (column === 'is_archived' && value === false) activeOnly = true
          return this
        },
        // Supabase query builders are thenable.
        // oxlint-disable-next-line unicorn/no-thenable
        then(resolve, reject) {
          const data =
            table === 'committees'
              ? rows.filter((row) => !activeOnly || !row.is_archived)
              : [
                  {
                    id: 'member',
                    legal_first_name: 'Sample',
                    legal_last_name: 'Member',
                    preferred_name: null,
                    work_email: null,
                    personal_email: null,
                    primary_phone: null,
                    brand: null,
                    assignment_name: null,
                    unit_title: null,
                    location: null,
                    member_committees: rows.map((row) => ({ committees: [row] })),
                  },
                ]
          return Promise.resolve({ data, error: null }).then(resolve, reject)
        },
      }
      return query
    }
    try {
      assert.deepEqual(
        (await fetchCommittees()).map((item) => item.name),
        ['Active'],
      )
      const admin = await fetchCommittees(true)
      assert.deepEqual(
        admin.map((item) => item.name),
        ['Active', 'Archived'],
      )
      assert.equal(admin[1].members[0].isChair, true)
      assert.deepEqual(
        (await fetchMemberDirectory())[0].committees.map((item) => item.name),
        ['Active'],
      )
      rows[1].is_archived = false
      assert.deepEqual(
        (await fetchCommittees()).map((item) => item.name),
        ['Active', 'Archived'],
      )
      assert.deepEqual(
        (await fetchMemberDirectory())[0].committees.map((item) => item.name),
        ['Active', 'Archived'],
      )
      assert.equal((await fetchCommittees(true))[1].members[0].isChair, true)
    } finally {
      supabase.from = originalFrom
    }
  } finally {
    await server.close()
  }
})
