export type ImportSheetCounts = {
  active: number
  leavers: number
  promotions: number
}

export type ImportSheetValidation = {
  totalRows: number
  validRows: number
  missingEmployeeNumberCount: number
}

export type ImportDuplicateEmployeeNumberResult = {
  duplicateEmployeeNumbers: string[]
  duplicateCount: number
}

export type ImportDuplicateResult = {
  active: ImportDuplicateEmployeeNumberResult
  leavers: ImportDuplicateEmployeeNumberResult
  promotions: ImportDuplicateEmployeeNumberResult
}

export type ImportOverlapSummary = {
  activeAndLeaversCount: number
  activeAndPromotionsCount: number
  leaversAndPromotionsCount: number
  totalOverlapCount: number
}

export type ImportOverlapDetails = {
  activeAndLeavers: string[]
  activeAndPromotions: string[]
  leaversAndPromotions: string[]
  summary: ImportOverlapSummary
}

export type ImportCoreFieldChange = {
  field: string
  previousValue: string | null
  newValue: string | null
}

export type ImportSensitiveFieldChange = {
  field: string
  newValue: string | number | null
}

export type ImportDryRunResponse = {
  workbookFile: {
    name: string
    size: number
  }
  report: {
    workbook: {
      allSheetNames: string[]
      matchedSheetNames: {
        active: string
        leavers?: string
        promotions?: string
      }
    }
    counts: {
      raw: ImportSheetCounts
      mapped: ImportSheetCounts
      valid: ImportSheetCounts
      deduped: ImportSheetCounts
      existingMembers: number
      existingMemberLookupEntries: number
    }
    validation: {
      active: ImportSheetValidation
      leavers: ImportSheetValidation
      promotions: ImportSheetValidation
    }
    duplicates: ImportDuplicateResult
    overlaps: ImportOverlapSummary | ImportOverlapDetails
    importPlan: {
      activeCandidateCount: number
      leaverCandidateCount: number
      promotionCandidateCount: number
      totalCandidateCount: number
    }
    memberActionPlan: {
      toCreateCount: number
      toUpdateCount: number
      toInactivateCount: number
      totalActionCount: number
    }
    coreMemberFieldUpdatePlan: {
      toUpdateCount: number
      totalFieldUpdateCount: number
    }
    sensitiveDetailPlan: {
      toUpdateCount: number
      totalFieldUpdateCount: number
    }
    historyActionPlan: {
      createdCount: number
      coreFieldUpdatedCount: number
      sensitiveFieldUpdatedCount: number
      inactivatedCount: number
      totalHistoryRowCount: number
    }
    sampleActions: {
      memberCreates?: {
        employeeNumber: string
        row: {
          legalFirstName: string | null
          legalLastName: string | null
        }
      }[]
      memberUpdates: {
        employeeNumber: string
        existingMember: {
          isActive: boolean
        }
      }[]
      memberInactivations: {
        employeeNumber: string
        reason: 'leaver' | 'promotion'
        row: {
          inactiveAt: string | null
        }
      }[]
      coreMemberFieldUpdates: {
        employeeNumber: string
        updates: ImportCoreFieldChange[]
      }[]
      sensitiveDetailUpdates: {
        employeeNumber: string
        updates: ImportSensitiveFieldChange[]
      }[]
      historyRows: {
        employeeNumber: string
        actionType: string
        reason: string
      }[]
    }
  }
}
