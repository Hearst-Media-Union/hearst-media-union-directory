import { supabase } from '@/lib/supabaseClient'

export type MemberHistoryEntry = {
  id: string
  changed_at: string
  field_name: string
  old_value: string | null
  new_value: string | null
  change_source: string
}

const pageSize = 25

export async function fetchMemberHistory(memberId: string, offset: number) {
  const { data, error } = await supabase
    .from('member_change_history')
    .select('id, changed_at, field_name, old_value, new_value, change_source')
    .eq('member_id', memberId)
    .order('changed_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize)

  if (error) throw new Error(error.message)
  const rows = (data ?? []) as MemberHistoryEntry[]
  return { entries: rows.slice(0, pageSize), hasMore: rows.length > pageSize }
}
