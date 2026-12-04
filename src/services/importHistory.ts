import { supabase } from '@/lib/supabaseClient'

export type ImportBatch = {
  id: string
  month_label: string | null
  source_filename: string | null
  status: string | null
  processed_count: number | null
  created_count: number | null
  updated_count: number | null
  inactive_count: number | null
  created_at: string
}

export const IMPORT_HISTORY_PAGE_SIZE = 25

export async function fetchImportHistory(offset: number) {
  const { data, error } = await supabase
    .from('import_batches')
    .select(
      'id, month_label, source_filename, status, processed_count, created_count, updated_count, inactive_count, created_at',
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + IMPORT_HISTORY_PAGE_SIZE)

  if (error) throw new Error(error.message)

  const rows = (data ?? []) as ImportBatch[]
  return {
    batches: rows.slice(0, IMPORT_HISTORY_PAGE_SIZE),
    hasMore: rows.length > IMPORT_HISTORY_PAGE_SIZE,
  }
}
