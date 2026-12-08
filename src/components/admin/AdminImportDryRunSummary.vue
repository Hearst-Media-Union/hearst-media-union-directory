<template>
  <section class="space-y-5 rounded-lg border border-(--color-border) bg-white p-5 shadow-sm">
    <div class="space-y-1">
      <p class="font-label text-xs tracking-wide text-(--color-brand-red)">Read-only Dry Run</p>

      <h2 class="font-condensed text-2xl font-semibold text-(--color-brand-navy)">
        {{ result.workbookFile.name }}
      </h2>

      <p class="text-sm text-slate-600">
        Active sheet: {{ result.report.workbook.matchedSheetNames.active }}
        <span v-if="result.report.workbook.matchedSheetNames.leavers">
          · Leavers sheet: {{ result.report.workbook.matchedSheetNames.leavers }}
        </span>
        <span v-if="result.report.workbook.matchedSheetNames.promotions">
          · Promotions sheet: {{ result.report.workbook.matchedSheetNames.promotions }}
        </span>
      </p>
      <p class="text-xs text-slate-500">This report does not apply changes to member records.</p>
    </div>

    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <article class="rounded-md bg-slate-50 p-4">
        <p class="text-xs font-medium text-slate-500">New members</p>
        <p class="mt-1 font-condensed text-2xl font-semibold text-(--color-brand-navy)">
          {{ result.report.memberActionPlan.toCreateCount }}
        </p>
      </article>

      <article class="rounded-md bg-slate-50 p-4">
        <p class="text-xs font-medium text-slate-500">Active rows matched to members</p>
        <p class="mt-1 font-condensed text-2xl font-semibold text-(--color-brand-navy)">
          {{ result.report.memberActionPlan.toUpdateCount }}
        </p>
      </article>

      <article class="rounded-md bg-slate-50 p-4">
        <p class="text-xs font-medium text-slate-500">Planned inactivations</p>
        <p class="mt-1 font-condensed text-2xl font-semibold text-(--color-brand-navy)">
          {{ result.report.memberActionPlan.toInactivateCount }}
        </p>
      </article>

      <article class="rounded-md bg-slate-50 p-4">
        <p class="text-xs font-medium text-slate-500">Planned history rows</p>
        <p class="mt-1 font-condensed text-2xl font-semibold text-(--color-brand-navy)">
          {{ result.report.historyActionPlan.totalHistoryRowCount }}
        </p>
      </article>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <article class="rounded-md border border-(--color-border) p-4">
        <h3 class="font-condensed text-lg font-semibold text-(--color-brand-navy)">
          Workbook rows
        </h3>

        <dl class="mt-3 space-y-2 text-sm">
          <div
            v-for="sheet in validationSheets"
            :key="sheet.key"
            class="flex justify-between gap-4"
          >
            <dt class="text-slate-600">{{ sheet.label }}</dt>
            <dd class="text-right font-medium text-(--color-brand-navy)">
              {{ result.report.counts.raw[sheet.key] }} rows · {{ sheet.validRows }} valid
            </dd>
          </div>

          <div class="flex justify-between gap-4 border-t border-(--color-border) pt-2">
            <dt class="text-slate-600">Existing members found</dt>
            <dd class="font-medium text-(--color-brand-navy)">
              {{ result.report.counts.existingMembers }}
            </dd>
          </div>
        </dl>
      </article>

      <article class="rounded-md border border-(--color-border) p-4">
        <h3 class="font-condensed text-lg font-semibold text-(--color-brand-navy)">
          Planned field changes
        </h3>

        <dl class="mt-3 space-y-2 text-sm">
          <div class="flex justify-between gap-4">
            <dt class="text-slate-600">Member records with core field changes</dt>
            <dd class="font-medium text-(--color-brand-navy)">
              {{ result.report.coreMemberFieldUpdatePlan.toUpdateCount }}
            </dd>
          </div>

          <div class="flex justify-between gap-4">
            <dt class="text-slate-600">Member records with sensitive detail changes</dt>
            <dd class="font-medium text-(--color-brand-navy)">
              {{ result.report.sensitiveDetailPlan.toUpdateCount }}
            </dd>
          </div>

          <div class="flex justify-between gap-4">
            <dt class="text-slate-600">Duplicate employee numbers</dt>
            <dd class="font-medium text-(--color-brand-navy)">{{ duplicateCount }}</dd>
          </div>

          <div class="flex justify-between gap-4">
            <dt class="text-slate-600">Cross-sheet overlaps</dt>
            <dd class="font-medium text-(--color-brand-navy)">{{ overlapCount }}</dd>
          </div>
        </dl>
      </article>
    </div>

    <div class="space-y-3">
      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Validation issues ({{ validationIssueCount }})
        </summary>
        <p class="mt-3 text-sm text-slate-600">
          Rows are checked for a mapped employee number. Rows without one are excluded from the
          import plan.
        </p>
        <ul class="mt-3 space-y-2 text-sm">
          <li v-for="sheet in validationSheets" :key="sheet.key" class="flex justify-between gap-4">
            <span class="text-slate-600">{{ sheet.label }}</span>
            <span class="font-medium text-(--color-brand-navy)">
              {{ sheet.missingEmployeeNumberCount }} missing employee number(s)
            </span>
          </li>
        </ul>
        <p v-if="validationIssueCount === 0" class="mt-3 text-sm text-slate-600">
          No missing employee numbers found.
        </p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Duplicate employee numbers ({{ duplicateCount }})
        </summary>
        <div class="mt-3 space-y-4">
          <section v-for="sheet in duplicateSheets" :key="sheet.key" class="space-y-2">
            <h3 class="text-sm font-semibold text-(--color-brand-navy)">
              {{ sheet.label }} ({{ sheet.duplicateEmployeeNumbers.length }})
            </h3>
            <p v-if="sheet.duplicateEmployeeNumbers.length === 0" class="text-sm text-slate-600">
              None
            </p>
            <ul v-else class="flex flex-wrap gap-2 text-sm">
              <li
                v-for="employeeNumber in sheet.duplicateEmployeeNumbers"
                :key="employeeNumber"
                class="rounded bg-slate-100 px-2 py-1 font-medium text-(--color-brand-navy)"
              >
                {{ employeeNumber }}
              </li>
            </ul>
          </section>
        </div>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Cross-sheet overlaps ({{ overlapCount }})
        </summary>
        <div v-if="hasOverlapDetails" class="mt-3 space-y-4">
          <section v-for="group in overlapGroups" :key="group.label" class="space-y-2">
            <h3 class="text-sm font-semibold text-(--color-brand-navy)">
              {{ group.label }} ({{ group.employeeNumbers.length }})
            </h3>
            <p v-if="group.employeeNumbers.length === 0" class="text-sm text-slate-600">None</p>
            <ul v-else class="flex flex-wrap gap-2 text-sm">
              <li
                v-for="employeeNumber in group.employeeNumbers"
                :key="employeeNumber"
                class="rounded bg-slate-100 px-2 py-1 font-medium text-(--color-brand-navy)"
              >
                {{ employeeNumber }}
              </li>
            </ul>
          </section>
        </div>
        <p v-else class="mt-3 text-sm text-slate-600">
          This dry-run endpoint returned overlap counts without employee-number details.
        </p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Member creates ({{ result.report.memberActionPlan.toCreateCount }})
        </summary>
        <ul
          v-if="memberCreateActions.length > 0"
          class="mt-3 max-h-80 space-y-2 overflow-y-auto text-sm"
        >
          <li
            v-for="action in memberCreateActions"
            :key="action.employeeNumber"
            class="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-(--color-border) pb-2 last:border-0"
          >
            <span class="font-medium text-(--color-brand-navy)">
              {{ action.row.legalFirstName }} {{ action.row.legalLastName }}
            </span>
            <span class="text-slate-600">Employee #{{ action.employeeNumber }}</span>
          </li>
        </ul>
        <p
          v-else-if="result.report.memberActionPlan.toCreateCount === 0"
          class="mt-3 text-sm text-slate-600"
        >
          No member creates planned.
        </p>
        <p v-else class="mt-3 text-sm text-slate-600">
          This dry-run endpoint did not return the planned member-create details.
        </p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Active member matches ({{ result.report.sampleActions.memberUpdates.length }})
        </summary>
        <p class="mt-3 text-sm text-slate-600">
          Field-level changes are listed separately below. A matched row may have no field changes.
        </p>
        <ul
          v-if="result.report.sampleActions.memberUpdates.length > 0"
          class="mt-3 max-h-80 space-y-2 overflow-y-auto text-sm"
        >
          <li
            v-for="action in result.report.sampleActions.memberUpdates"
            :key="action.employeeNumber"
            class="flex justify-between gap-4 border-b border-(--color-border) pb-2 last:border-0"
          >
            <span class="font-medium text-(--color-brand-navy)">
              Employee #{{ action.employeeNumber }}
            </span>
            <span class="text-slate-600">
              {{ action.existingMember.isActive ? 'Currently active' : 'Currently inactive' }}
            </span>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-slate-600">No active member matches.</p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Member inactivations ({{ result.report.sampleActions.memberInactivations.length }})
        </summary>
        <p class="mt-3 text-sm text-slate-600">
          Inactivating a member removes their committee and leadership assignments.
        </p>
        <ul
          v-if="result.report.sampleActions.memberInactivations.length > 0"
          class="mt-3 max-h-80 space-y-2 overflow-y-auto text-sm"
        >
          <li
            v-for="action in result.report.sampleActions.memberInactivations"
            :key="`${action.employeeNumber}-${action.reason}`"
            class="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-(--color-border) pb-2 last:border-0"
          >
            <span class="font-medium text-(--color-brand-navy)">
              Employee #{{ action.employeeNumber }} · {{ action.reason }}
            </span>
            <span class="text-slate-600">{{
              action.row.inactiveAt || 'Effective date not provided'
            }}</span>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-slate-600">No member inactivations planned.</p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Core field changes ({{ result.report.coreMemberFieldUpdatePlan.totalFieldUpdateCount }})
        </summary>
        <ul
          v-if="result.report.sampleActions.coreMemberFieldUpdates.length > 0"
          class="mt-3 max-h-96 space-y-4 overflow-y-auto text-sm"
        >
          <li
            v-for="action in result.report.sampleActions.coreMemberFieldUpdates"
            :key="action.employeeNumber"
            class="border-b border-(--color-border) pb-3 last:border-0"
          >
            <p class="font-medium text-(--color-brand-navy)">
              Employee #{{ action.employeeNumber }}
            </p>
            <ul class="mt-2 space-y-1 text-slate-600">
              <li v-for="change in action.updates" :key="change.field">
                {{ formatFieldName(change.field) }}: {{ displayValue(change.previousValue) }} →
                {{ displayValue(change.newValue) }}
              </li>
            </ul>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-slate-600">No core field changes planned.</p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Sensitive detail changes ({{ result.report.sensitiveDetailPlan.totalFieldUpdateCount }})
        </summary>
        <ul
          v-if="result.report.sampleActions.sensitiveDetailUpdates.length > 0"
          class="mt-3 max-h-96 space-y-4 overflow-y-auto text-sm"
        >
          <li
            v-for="action in result.report.sampleActions.sensitiveDetailUpdates"
            :key="action.employeeNumber"
            class="border-b border-(--color-border) pb-3 last:border-0"
          >
            <p class="font-medium text-(--color-brand-navy)">
              Employee #{{ action.employeeNumber }}
            </p>
            <ul class="mt-2 space-y-1 text-slate-600">
              <li v-for="change in action.updates" :key="change.field">
                {{ formatFieldName(change.field) }}: {{ displayValue(change.newValue) }}
              </li>
            </ul>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-slate-600">No sensitive detail changes planned.</p>
      </details>

      <details class="rounded-md border border-(--color-border) p-4">
        <summary class="cursor-pointer font-medium text-(--color-brand-navy)">
          Planned history rows ({{ result.report.historyActionPlan.totalHistoryRowCount }})
        </summary>
        <ul
          v-if="result.report.sampleActions.historyRows.length > 0"
          class="mt-3 max-h-96 space-y-2 overflow-y-auto text-sm"
        >
          <li
            v-for="(row, index) in result.report.sampleActions.historyRows"
            :key="`${row.employeeNumber}-${row.actionType}-${row.reason}-${index}`"
            class="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-(--color-border) pb-2 last:border-0"
          >
            <span class="font-medium text-(--color-brand-navy)">
              Employee #{{ row.employeeNumber }} · {{ formatFieldName(row.actionType) }}
            </span>
            <span class="text-slate-600">{{ formatFieldName(row.reason) }}</span>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-slate-600">No history rows planned.</p>
      </details>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ImportDryRunResponse } from '@/types/import'

const props = defineProps<{
  result: ImportDryRunResponse
}>()

const validationSheets = computed(() => {
  const { validation } = props.result.report

  return [
    { key: 'active' as const, label: 'Active', ...validation.active },
    { key: 'leavers' as const, label: 'Leavers', ...validation.leavers },
    { key: 'promotions' as const, label: 'Promotions', ...validation.promotions },
  ]
})

const duplicateSheets = computed(() => {
  const { duplicates } = props.result.report

  return [
    { key: 'active' as const, label: 'Active', ...duplicates.active },
    { key: 'leavers' as const, label: 'Leavers', ...duplicates.leavers },
    { key: 'promotions' as const, label: 'Promotions', ...duplicates.promotions },
  ]
})

const overlapGroups = computed(() => {
  const { overlaps } = props.result.report

  if (!('summary' in overlaps)) {
    return []
  }

  return [
    { label: 'Active and leavers', employeeNumbers: overlaps.activeAndLeavers },
    { label: 'Active and promotions', employeeNumbers: overlaps.activeAndPromotions },
    { label: 'Leavers and promotions', employeeNumbers: overlaps.leaversAndPromotions },
  ]
})

const hasOverlapDetails = computed(() => 'summary' in props.result.report.overlaps)

const memberCreateActions = computed(() => props.result.report.sampleActions.memberCreates ?? [])

const validationIssueCount = computed(() =>
  validationSheets.value.reduce((total, sheet) => total + sheet.missingEmployeeNumberCount, 0),
)

const duplicateCount = computed(() =>
  duplicateSheets.value.reduce((total, sheet) => total + sheet.duplicateCount, 0),
)

const overlapCount = computed(() => {
  const { overlaps } = props.result.report

  return 'summary' in overlaps ? overlaps.summary.totalOverlapCount : overlaps.totalOverlapCount
})

function displayValue(value: string | number | null): string {
  if (value === null || value === '') {
    return 'blank'
  }

  return String(value)
}

function formatFieldName(value: string): string {
  const knownLabels: Record<string, string> = {
    annualSalaryOrHourlyRate: 'Annual salary or hourly rate',
    core_field_updated: 'Core field updated',
    sensitive_field_updated: 'Sensitive field updated',
    active_import_new_member: 'Active import: new member',
    compensation_changed: 'Compensation changed',
    date_of_birth_changed: 'Date of birth changed',
    ethnicity_changed: 'Ethnicity changed',
    gender_changed: 'Gender changed',
    inactivated: 'Inactivated',
    leaver_import: 'Leaver import',
    legalFirstName: 'Legal first name',
    legalLastName: 'Legal last name',
    location_changed: 'Location changed',
    preferredName: 'Preferred name',
    preferred_name_changed: 'Preferred name changed',
    primaryPhone: 'Primary phone',
    primary_phone_changed: 'Primary phone changed',
    assignmentName: 'Assignment',
    assignment_changed: 'Assignment changed',
    unitTitle: 'Unit title',
    unit_title_changed: 'Unit title changed',
    brand_changed: 'Brand changed',
    unitTier: 'Unit tier',
    unit_tier_changed: 'Unit tier changed',
    workEmail: 'Work email',
    work_email_changed: 'Work email changed',
    promotion_import: 'Promotion import',
  }

  return (
    knownLabels[value] ??
    value
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replaceAll('_', ' ')
      .replace(/^\w/, (letter) => letter.toUpperCase())
  )
}
</script>
