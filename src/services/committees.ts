import { supabase } from '@/lib/supabaseClient'
import type {
  Committee,
  CommitteeColor,
  CommitteeMember,
  CommitteeMembershipPayload,
  CommitteePayload,
} from '@/types/committee'

type CommitteeMemberProfileRow = {
  id: string
  legal_first_name: string
  legal_last_name: string
  preferred_name: string | null
  work_email: string | null
  brand: string | null
}

type CommitteeMemberRow = {
  id: string
  is_chair: boolean
  members: CommitteeMemberProfileRow | CommitteeMemberProfileRow[] | null
}

type CommitteeRow = {
  id: string
  name: string
  description: string | null
  abbreviation: string | null
  color: CommitteeColor
  display_order: number
  is_archived: boolean
  member_committees: CommitteeMemberRow[]
}

function getDisplayName(member: CommitteeMemberProfileRow) {
  if (member.preferred_name) {
    return member.preferred_name
  }

  return `${member.legal_first_name} ${member.legal_last_name}`
}

function mapCommitteeMemberRow(row: CommitteeMemberRow): CommitteeMember | null {
  const member = Array.isArray(row.members) ? row.members[0] : row.members

  if (!member) {
    return null
  }

  return {
    id: member.id,
    membershipId: row.id,
    name: getDisplayName(member),
    brand: member.brand || '',
    email: member.work_email || '',
    isChair: row.is_chair,
  }
}

function mapCommitteeRow(row: CommitteeRow): Committee {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    abbreviation: row.abbreviation || '',
    color: row.color,
    displayOrder: row.display_order,
    isArchived: row.is_archived,
    members: row.member_committees
      .map(mapCommitteeMemberRow)
      .filter((member): member is CommitteeMember => member !== null)
      .sort((firstMember, secondMember) => firstMember.name.localeCompare(secondMember.name)),
  }
}

export async function fetchCommittees(includeArchived = false) {
  let query = supabase
    .from('committees')
    .select(
      `
        id,
        name,
        description,
        abbreviation,
        color,
        display_order,
        is_archived,
        member_committees (
          id,
          is_chair,
          members (
            id,
            legal_first_name,
            legal_last_name,
            preferred_name,
            work_email,
            brand
          )
        )
      `,
    )
    .order('display_order', { ascending: true })
    .order('name', { ascending: true })

  if (!includeArchived) query = query.eq('is_archived', false)
  const { data, error } = await query

  if (error) {
    throw new Error(error.message)
  }

  const rows = (data ?? []) as CommitteeRow[]

  return rows.map(mapCommitteeRow)
}

export async function createCommitteeMembership(payload: CommitteeMembershipPayload) {
  const { error } = await supabase.from('member_committees').insert({
    member_id: payload.memberId,
    committee_id: payload.committeeId,
  })

  if (error) {
    throw new Error(error.message)
  }
}

export async function deleteCommitteeMembership(membershipId: string) {
  const { error } = await supabase.from('member_committees').delete().eq('id', membershipId)

  if (error) {
    throw new Error(error.message)
  }
}

export async function updateCommitteeChair(membershipId: string, isChair: boolean) {
  const { data, error } = await supabase
    .from('member_committees')
    .update({ is_chair: isChair })
    .eq('id', membershipId)
    .select('id, is_chair')
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) throw new Error('Committee membership was not found or could not be updated.')
  return data.is_chair as boolean
}

export async function createCommittee(payload: CommitteePayload) {
  const { error } = await supabase.from('committees').insert({
    name: payload.name,
    description: payload.description.trim() || null,
    abbreviation: payload.abbreviation.trim() || null,
    color: payload.color,
    display_order: payload.displayOrder,
  })

  if (error) {
    throw new Error(error.message)
  }
}

export async function updateCommittee(id: string, payload: CommitteePayload) {
  const { data, error } = await supabase
    .from('committees')
    .update({
      name: payload.name.trim(),
      description: payload.description.trim() || null,
      abbreviation: payload.abbreviation.trim() || null,
      color: payload.color,
      display_order: payload.displayOrder,
    })
    .eq('id', id)
    .select('id, name, description, abbreviation, color, display_order')
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) throw new Error('Committee was not found or could not be updated.')
  return {
    id: data.id as string,
    name: data.name as string,
    description: (data.description as string | null) ?? '',
    abbreviation: (data.abbreviation as string | null) ?? '',
    color: data.color as CommitteeColor,
    displayOrder: data.display_order as number,
  }
}

export async function updateCommitteeArchived(id: string, isArchived: boolean) {
  const { data, error } = await supabase
    .from('committees')
    .update({ is_archived: isArchived })
    .eq('id', id)
    .select('id, is_archived')
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) throw new Error('Committee was not found or could not be updated.')
  return data.is_archived as boolean
}
