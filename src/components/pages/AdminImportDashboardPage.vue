<template>
  <main class="space-y-6 py-8">
    <section class="space-y-2">
      <p class="font-label text-xs tracking-wide text-(--color-brand-red)">Admin</p>
      <h1 class="font-condensed text-3xl font-semibold text-(--color-brand-navy)">
        Import Dashboard
      </h1>
      <p class="max-w-2xl text-sm text-slate-600">
        Validate workbooks, review proposed changes, and view past imports.
      </p>
    </section>

    <nav aria-label="Import dashboard views" class="flex flex-wrap gap-2">
      <button
        v-for="view in views"
        :key="view.id"
        type="button"
        :aria-pressed="activeView === view.id"
        :class="
          activeView === view.id
            ? 'bg-(--color-brand-navy) text-white'
            : 'border border-(--color-border) bg-white text-(--color-brand-navy) hover:border-(--color-brand-red)'
        "
        class="min-h-10 rounded-md px-4 py-2 text-sm font-medium"
        @click="activeView = view.id"
      >
        {{ view.label }}
      </button>
    </nav>

    <div v-show="activeView === 'upload'" class="space-y-6">
      <section class="max-w-2xl">
        <article class="rounded-lg border border-(--color-border) bg-white p-5 shadow-sm">
          <p class="font-condensed text-xl font-semibold text-(--color-brand-navy)">
            Workbook Upload
          </p>
          <p class="mt-2 text-sm leading-6 text-slate-600">
            Upload monthly HR workbooks for validation before applying changes.
          </p>

          <label
            class="mt-4 flex cursor-pointer flex-col gap-2 rounded-md border border-dashed border-(--color-border) bg-slate-50 p-4 text-sm transition-colors hover:border-(--color-brand-red)"
          >
            <span class="font-medium text-(--color-brand-navy)">Select workbook</span>
            <span class="text-xs text-slate-500">Accepted format: .xlsx</span>
            <input
              ref="workbookInput"
              class="sr-only"
              type="file"
              accept=".xlsx"
              :disabled="isRunningDryRun || isApplying"
              @change="handleWorkbookChange"
            />
          </label>

          <div v-if="selectedWorkbook" class="mt-4 space-y-3 rounded-md bg-slate-50 p-4">
            <div class="space-y-1 text-sm">
              <p class="font-medium text-(--color-brand-navy)">{{ selectedWorkbookName }}</p>
              <p class="text-xs text-slate-500">
                {{ selectedWorkbookSize }} · Last modified {{ selectedWorkbookLastModified }}
              </p>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="rounded-md bg-(--color-brand-red) px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300 hover:cursor-pointer"
                :disabled="isRunningDryRun || isApplying"
                @click="runDryRun"
              >
                {{ isRunningDryRun ? 'Running Dry Run…' : 'Run Dry Run' }}
              </button>

              <button
                type="button"
                class="rounded-md border border-(--color-border) px-3 py-2 text-sm font-medium text-(--color-brand-navy) hover:border-(--color-brand-red)"
                :disabled="isRunningDryRun || isApplying"
                @click="clearSelectedWorkbook"
              >
                Clear
              </button>
            </div>
          </div>

          <p v-else class="mt-3 text-xs font-medium text-slate-500">No workbook selected</p>
        </article>
      </section>
      <p
        v-if="dryRunError"
        class="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
      >
        {{ dryRunError }}
      </p>

      <AdminImportDryRunSummary v-if="dryRunResult" :result="dryRunResult" />
      <section
        v-if="dryRunResult"
        class="max-w-2xl space-y-3 rounded-lg border border-(--color-border) bg-white p-5 shadow-sm"
      >
        <h2 class="font-condensed text-xl font-semibold text-(--color-brand-navy)">Apply import</h2>
        <label for="import-month" class="block text-sm font-medium text-(--color-brand-navy)"
          >Import month</label
        >
        <input
          id="import-month"
          v-model="monthLabel"
          type="month"
          class="rounded-md border border-(--color-border) px-3 py-2"
          :disabled="isApplying"
        />
        <p class="text-sm text-slate-600">
          The plan will be recalculated using current member data. A failed import may leave some
          changes applied.
        </p>
        <button
          type="button"
          class="rounded-md bg-(--color-brand-red) px-4 py-2 text-sm font-medium text-white disabled:bg-slate-300"
          :disabled="!validMonth || isApplying"
          @click="showConfirmation = true"
        >
          Review and apply
        </button>
      </section>
      <p
        v-if="applyError"
        role="alert"
        class="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
      >
        {{ applyError }}
      </p>
      <section
        v-if="applyResult"
        role="status"
        class="rounded-md border border-(--color-border) bg-white p-4 text-sm text-(--color-brand-navy)"
      >
        Import completed: {{ applyResult.createdCount }} created,
        {{ applyResult.updatedCount }} active rows matched, and
        {{ applyResult.inactiveCount }} inactivation actions. Batch {{ applyResult.importBatchId }}.
      </section>
    </div>
    <AdminImportHistory v-if="activeView === 'history'" />
    <BaseModal
      :is-open="showConfirmation"
      labelled-by="apply-confirm-title"
      @close="closeConfirmation"
    >
      <template #header
        ><h2
          id="apply-confirm-title"
          class="font-condensed text-xl font-semibold text-(--color-brand-navy)"
        >
          Confirm import
        </h2></template
      >
      <p class="text-sm text-slate-700">
        Apply {{ selectedWorkbookName }} for {{ monthLabel }}? This updates member records using
        current data. A failure can leave partial changes.
      </p>
      <template #footer>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-md bg-(--color-brand-red) px-4 py-2 text-sm font-medium text-white disabled:bg-slate-300"
            :disabled="isApplying"
            @click="applyWorkbook"
          >
            {{ isApplying ? 'Applying…' : 'Confirm apply' }}
          </button>
          <button
            type="button"
            class="rounded-md border border-(--color-border) px-4 py-2 text-sm"
            :disabled="isApplying"
            @click="closeConfirmation"
          >
            Cancel
          </button>
        </div>
      </template>
    </BaseModal>
  </main>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { supabase } from '@/lib/supabaseClient'
import type { ImportDryRunResponse } from '@/types/import'
import AdminImportDryRunSummary from '@/components/admin/AdminImportDryRunSummary.vue'
import AdminImportHistory from '@/components/admin/AdminImportHistory.vue'
import BaseModal from '@/components/ui/BaseModal.vue'

const views = [
  { id: 'upload', label: 'Workbook Upload' },
  { id: 'history', label: 'Import History' },
] as const
const activeView = ref<(typeof views)[number]['id']>('upload')
const selectedWorkbook = ref<File | null>(null)
const workbookInput = ref<HTMLInputElement | null>(null)
const isRunningDryRun = ref(false)
const dryRunError = ref('')
const dryRunResult = ref<ImportDryRunResponse | null>(null)
const monthLabel = ref('')
const showConfirmation = ref(false)
const isApplying = ref(false)
const applyError = ref('')
const applyResult = ref<{
  importBatchId: string
  createdCount: number
  updatedCount: number
  inactiveCount: number
} | null>(null)
const validMonth = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(monthLabel.value))

const selectedWorkbookName = computed(() => selectedWorkbook.value?.name ?? '')

const selectedWorkbookSize = computed(() => {
  if (!selectedWorkbook.value) {
    return ''
  }

  return `${(selectedWorkbook.value.size / 1024 / 1024).toFixed(2)} MB`
})

const selectedWorkbookLastModified = computed(() => {
  if (!selectedWorkbook.value) {
    return ''
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(selectedWorkbook.value.lastModified)
})

function handleWorkbookChange(event: Event) {
  const input = event.target

  if (!(input instanceof HTMLInputElement)) {
    return
  }

  selectedWorkbook.value = input.files?.[0] ?? null
  dryRunError.value = ''
  dryRunResult.value = null
  applyResult.value = null
  applyError.value = ''
}

function clearSelectedWorkbook() {
  selectedWorkbook.value = null
  dryRunError.value = ''
  dryRunResult.value = null
  applyResult.value = null
  applyError.value = ''
  if (workbookInput.value) workbookInput.value.value = ''
}

function closeConfirmation() {
  if (!isApplying.value) showConfirmation.value = false
}

async function applyWorkbook() {
  if (!selectedWorkbook.value || !dryRunResult.value || !validMonth.value || isApplying.value)
    return
  isApplying.value = true
  applyError.value = ''
  const form = new FormData()
  form.append('workbook', selectedWorkbook.value)
  form.append('monthLabel', monthLabel.value)
  try {
    const { data, error } = await supabase.functions.invoke<NonNullable<typeof applyResult.value>>(
      'import-apply',
      { body: form },
    )
    if (error) {
      let message =
        'Unable to confirm the import result. Check import history before retrying; some changes may have been applied.'
      if (error.context instanceof Response) {
        const body = await error.context
          .clone()
          .json()
          .catch(() => null)
        if (typeof body?.error === 'string') message = body.error
      }
      throw new Error(message)
    }
    if (!data?.importBatchId)
      throw new Error('The import result was incomplete. Check import history before retrying.')
    applyResult.value = data
    dryRunResult.value = null
    showConfirmation.value = false
  } catch (error: unknown) {
    applyError.value =
      error instanceof Error
        ? error.message
        : 'Unable to confirm the import result. Check import history before retrying.'
    showConfirmation.value = false
    dryRunResult.value = null
  } finally {
    isApplying.value = false
  }
}

async function runDryRun() {
  if (!selectedWorkbook.value || isRunningDryRun.value) {
    return
  }

  isRunningDryRun.value = true
  dryRunError.value = ''
  dryRunResult.value = null
  applyError.value = ''
  applyResult.value = null

  const formData = new FormData()
  formData.append('workbook', selectedWorkbook.value)

  try {
    const { data, error } = await supabase.functions.invoke<ImportDryRunResponse>(
      'import-dry-run',
      {
        body: formData,
      },
    )

    if (error) {
      throw error
    }

    if (!data) {
      throw new Error('The dry run completed without returning a report.')
    }

    dryRunResult.value = data
  } catch (error: unknown) {
    dryRunError.value = error instanceof Error ? error.message : 'Unable to complete the dry run.'
  } finally {
    isRunningDryRun.value = false
  }
}
</script>
