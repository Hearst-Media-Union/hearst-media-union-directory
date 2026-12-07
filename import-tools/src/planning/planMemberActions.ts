import type {
  ExistingMemberLookup,
  ExistingMemberRecord,
} from '../adapters/buildExistingMemberLookup.js'
import type { ImportPlan } from './buildImportPlan.js'
import type {
  ActiveImportRow,
  LeaverImportRow,
  PromotionImportRow,
} from '../mapping/mapImportRow.js'

export type MemberCreateAction = {
  type: 'create'
  employeeNumber: string
  row: ActiveImportRow
}

export type MemberUpdateAction = {
  type: 'update'
  employeeNumber: string
  existingMember: ExistingMemberRecord
  row: ActiveImportRow
}

export type MemberInactivateAction = {
  type: 'inactivate'
  employeeNumber: string
  existingMember: ExistingMemberRecord | null
  wasActive: boolean
  row: LeaverImportRow | PromotionImportRow
  reason: 'leaver' | 'promotion'
}

export type MemberActionPlan = {
  toCreate: MemberCreateAction[]
  toUpdate: MemberUpdateAction[]
  toInactivate: MemberInactivateAction[]
  summary: {
    toCreateCount: number
    toUpdateCount: number
    toInactivateCount: number
    totalActionCount: number
  }
}

export function planMemberActions(
  importPlan: ImportPlan,
  existingMemberLookup: ExistingMemberLookup,
): MemberActionPlan {
  const toCreate: MemberCreateAction[] = []
  const toUpdate: MemberUpdateAction[] = []
  const toInactivate: MemberInactivateAction[] = []
  const activeState = new Map<string, boolean>()
  for (const [employeeNumber, member] of existingMemberLookup) {
    activeState.set(employeeNumber, member.isActive)
  }

  for (const row of importPlan.activeCandidates) {
    const employeeNumber = row.employeeNumber

    if (!employeeNumber) {
      continue
    }

    const existingMember = existingMemberLookup.get(employeeNumber)

    if (!existingMember) {
      toCreate.push({
        type: 'create',
        employeeNumber,
        row,
      })
      activeState.set(employeeNumber, true)
      continue
    }

    toUpdate.push({
      type: 'update',
      employeeNumber,
      existingMember,
      row,
    })
    activeState.set(employeeNumber, true)
  }

  for (const row of importPlan.leaverCandidates) {
    const employeeNumber = row.employeeNumber

    if (!employeeNumber) {
      continue
    }

    const existingMember = existingMemberLookup.get(employeeNumber)

    if (!activeState.has(employeeNumber)) {
      continue
    }

    toInactivate.push({
      type: 'inactivate',
      employeeNumber,
      existingMember: existingMember ?? null,
      wasActive: activeState.get(employeeNumber) ?? false,
      row,
      reason: 'leaver',
    })
    activeState.set(employeeNumber, false)
  }

  for (const row of importPlan.promotionCandidates) {
    const employeeNumber = row.employeeNumber

    if (!employeeNumber) {
      continue
    }

    const existingMember = existingMemberLookup.get(employeeNumber)

    if (!activeState.has(employeeNumber)) {
      continue
    }

    toInactivate.push({
      type: 'inactivate',
      employeeNumber,
      existingMember: existingMember ?? null,
      wasActive: activeState.get(employeeNumber) ?? false,
      row,
      reason: 'promotion',
    })
    activeState.set(employeeNumber, false)
  }

  return {
    toCreate,
    toUpdate,
    toInactivate,
    summary: {
      toCreateCount: toCreate.length,
      toUpdateCount: toUpdate.length,
      toInactivateCount: toInactivate.length,
      totalActionCount: toCreate.length + toUpdate.length + toInactivate.length,
    },
  }
}
