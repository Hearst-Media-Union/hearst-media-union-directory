import { withSupabase } from 'npm:@supabase/server'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { applyImportBuffer } from '../_shared/import-engine/execution/applyImport.js'
import { handleImportApply } from './handler.ts'

export default {
  fetch: withSupabase({ auth: 'user' }, (request, context) =>
    handleImportApply(request, context.supabase, (buffer, input) => {
      const url = Deno.env.get('SUPABASE_URL')
      const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
      if (!url || !key) throw new Error('Missing server database configuration')
      const serviceClient = createClient(url, key, { auth: { persistSession: false } })
      return applyImportBuffer(buffer, input, serviceClient)
    }),
  ),
}
