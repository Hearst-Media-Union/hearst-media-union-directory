import endpoint from './index.ts'

Deno.test('authentication middleware rejects missing and forged bearer tokens', async () => {
  Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:54321')
  Deno.env.set('SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key')
  Deno.env.set('SUPABASE_JWKS', JSON.stringify({ keys: [] }))
  for (const authorization of ['', 'Bearer forged.token.value']) {
    const headers = authorization ? { authorization } : undefined
    const response = await endpoint.fetch(
      new Request('http://localhost/import-apply', { method: 'POST', headers }),
    )
    if (response.status !== 401)
      throw new Error(`Expected 401 for invalid credentials, received ${response.status}`)
  }
})
