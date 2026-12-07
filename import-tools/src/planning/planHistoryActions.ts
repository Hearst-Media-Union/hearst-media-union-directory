import type { CoreMemberFieldUpdatePlan } from './planCoreMemberFieldUpdates.js'
import type { MemberActionPlan } from './planMemberActions.js'
import type { SensitiveDetailActionPlan } from './planSensitiveDetailActions.js'

export type HistoryAction = {
  employeeNumber: string
  actionType: 'core_field_updated' | 'sensitive_field_updated' | 'reactivated' | 'inactivated'
  reason: string
  fieldName: 'assignment_name' | 'unit_title' | 'salary' | 'is_active'
  previousValue: string | null
  newValue: string | null
}

export function planHistoryActions(
  members: MemberActionPlan,
  core: CoreMemberFieldUpdatePlan,
  sensitive: SensitiveDetailActionPlan,
) {
  const rows: HistoryAction[] = []
  const add = (
    employeeNumber: string,
    actionType: HistoryAction['actionType'],
    reason: string,
    fieldName: HistoryAction['fieldName'],
    previousValue: string | null,
    newValue: string | null,
  ) => {
    rows.push({ employeeNumber, actionType, reason, fieldName, previousValue, newValue })
  }
  for (const action of core.toUpdate) {
    for (const change of action.updates) {
      if (change.field === 'assignmentName' || change.field === 'unitTitle') {
        const field = change.field === 'assignmentName' ? 'assignment_name' : 'unit_title'
        add(
          action.employeeNumber,
          'core_field_updated',
          `${field}_changed`,
          field,
          change.previousValue,
          change.newValue,
        )
      }
    }
  }
  // Record the net status change, not transient changes between sheets.
  const statusChanges = new Map<string, { initial: boolean; final: boolean; reason: string }>()
  for (const action of members.toUpdate) {
    statusChanges.set(action.employeeNumber, {
      initial: action.existingMember.isActive,
      final: true,
      reason: 'active_import',
    })
  }
  for (const action of members.toCreate) {
    statusChanges.set(action.employeeNumber, {
      initial: true,
      final: true,
      reason: 'active_import',
    })
  }
  for (const action of members.toInactivate) {
    const status = statusChanges.get(action.employeeNumber) ?? {
      initial: action.existingMember?.isActive ?? true,
      final: action.existingMember?.isActive ?? true,
      reason: '',
    }
    status.final = false
    status.reason = `${action.reason}_import`
    statusChanges.set(action.employeeNumber, status)
  }
  for (const [employeeNumber, status] of statusChanges) {
    if (status.initial !== status.final) {
      add(
        employeeNumber,
        status.final ? 'reactivated' : 'inactivated',
        status.reason,
        'is_active',
        String(status.initial),
        String(status.final),
      )
    }
  }
  for (const action of members.toCreate) {
    const salary = action.row.annualSalaryOrHourlyRate
    if (salary !== null)
      add(
        action.employeeNumber,
        'sensitive_field_updated',
        'compensation_changed',
        'salary',
        null,
        String(salary),
      )
  }
  for (const action of sensitive.toUpdate) {
    const change = action.updates.find((entry) => entry.field === 'annualSalaryOrHourlyRate')
    if (!change) continue
    const member = members.toUpdate.find((entry) => entry.employeeNumber === action.employeeNumber)
    if (!member) throw new Error(`Missing member for history planning: ${action.employeeNumber}`)
    const oldSalary = member.existingMember.annualSalaryOrHourlyRate
    add(
      action.employeeNumber,
      'sensitive_field_updated',
      'compensation_changed',
      'salary',
      oldSalary === null ? null : String(oldSalary),
      change.newValue === null ? null : String(change.newValue),
    )
  }
  return {
    rows,
    summary: {
      createdCount: 0,
      coreFieldUpdatedCount: rows.filter(
        (row) => row.actionType === 'core_field_updated' || row.actionType === 'reactivated',
      ).length,
      sensitiveFieldUpdatedCount: rows.filter((row) => row.actionType === 'sensitive_field_updated')
        .length,
      inactivatedCount: rows.filter((row) => row.actionType === 'inactivated').length,
      totalHistoryRowCount: rows.length,
    },
  }
}
