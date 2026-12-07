type AuthenticatedClient = {
  auth: { getUser(): PromiseLike<{ data: { user: { id: string } | null }; error: unknown }> }
  rpc(name: string): PromiseLike<{ data: unknown; error: unknown }>
}

type ApplyInput = { sourceFilename: string; monthLabel: string }

export async function handleImportApply(
  request: Request,
  client: AuthenticatedClient,
  apply: (buffer: Uint8Array, input: ApplyInput) => Promise<unknown>,
): Promise<Response> {
  if (request.method !== 'POST')
    return Response.json({ error: 'Method not allowed.' }, { status: 405 })

  const { data: auth, error: authError } = await client.auth.getUser()
  if (authError || !auth.user) return Response.json({ error: 'Sign in required.' }, { status: 401 })

  const { data: isAdmin, error: adminError } = await client.rpc('is_admin')
  if (adminError)
    return Response.json({ error: 'Unable to verify administrator access.' }, { status: 500 })
  if (isAdmin !== true)
    return Response.json({ error: 'Administrator access is required.' }, { status: 403 })

  if (!request.headers.get('content-type')?.includes('multipart/form-data')) {
    return Response.json({ error: 'Expected a workbook upload.' }, { status: 415 })
  }
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: 'Invalid workbook upload.' }, { status: 400 })
  }
  const file = form.get('workbook')
  const month = form.get('monthLabel')
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.xlsx') || file.size === 0) {
    return Response.json({ error: 'Select a nonempty .xlsx workbook.' }, { status: 400 })
  }
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return Response.json({ error: 'Select a valid import month.' }, { status: 400 })
  }
  try {
    const result = await apply(new Uint8Array(await file.arrayBuffer()), {
      sourceFilename: file.name,
      monthLabel: month,
    })
    return Response.json(result)
  } catch (error) {
    console.error('Import apply failed:', error)
    return Response.json(
      {
        error:
          'The import failed. Some changes may have been applied; check import history before retrying.',
      },
      { status: 500 },
    )
  }
}
