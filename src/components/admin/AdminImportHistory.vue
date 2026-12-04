<template>
  <section class="space-y-4 rounded-lg border border-(--color-border) bg-white p-5 shadow-sm">
    <div>
      <h2 class="font-condensed text-2xl font-semibold text-(--color-brand-navy)">
        Import History
      </h2>
      <p class="mt-1 text-sm text-slate-600">Import batches, newest first.</p>
    </div>

    <BasePageState
      v-if="loading && !batches.length"
      variant="loading"
      message="Loading import history…"
    />
    <div v-else-if="error && !batches.length" class="space-y-2" role="alert">
      <BasePageState variant="error" :message="error" />
      <button
        type="button"
        class="text-sm font-medium text-(--color-brand-red) underline"
        @click="loadHistory"
      >
        Try again
      </button>
    </div>
    <BasePageState v-else-if="!batches.length" variant="empty" message="No import batches found." />
    <template v-else>
      <p class="text-xs text-slate-500">
        Updated counts represent matched active rows and may include records with no field changes.
        Failed batches may have applied some changes before the failure.
      </p>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[720px] text-left text-sm">
          <thead class="border-b border-(--color-border) text-slate-600">
            <tr>
              <th scope="col" class="p-2">Date</th>
              <th scope="col" class="p-2">Month / workbook</th>
              <th scope="col" class="p-2">Status</th>
              <th scope="col" class="p-2">Processed</th>
              <th scope="col" class="p-2">Created</th>
              <th scope="col" class="p-2">Updated</th>
              <th scope="col" class="p-2">Inactivated</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="batch in batches" :key="batch.id" class="border-b border-(--color-border)">
              <td class="p-2 whitespace-nowrap">{{ formatDate(batch.created_at) }}</td>
              <td class="p-2">
                <span class="font-medium text-(--color-brand-navy)">{{
                  batch.month_label || '—'
                }}</span
                ><span class="block text-xs text-slate-600">{{
                  batch.source_filename || 'Filename unavailable'
                }}</span>
              </td>
              <td class="p-2">{{ batch.status || 'Unknown' }}</td>
              <td class="p-2">{{ displayCount(batch.processed_count) }}</td>
              <td class="p-2">{{ displayCount(batch.created_count) }}</td>
              <td class="p-2">{{ displayCount(batch.updated_count) }}</td>
              <td class="p-2">{{ displayCount(batch.inactive_count) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="error" class="text-sm text-(--color-brand-red)" role="alert">{{ error }}</p>
      <button
        v-if="hasMore"
        type="button"
        class="rounded-md border border-(--color-border) px-3 py-2 text-sm font-medium text-(--color-brand-navy) hover:border-(--color-brand-red) disabled:opacity-50"
        :disabled="loading"
        @click="loadHistory"
      >
        {{ loading ? 'Loading…' : error ? 'Try again' : 'Load more' }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import BasePageState from '@/components/ui/BasePageState.vue'
import { fetchImportHistory, type ImportBatch } from '@/services/importHistory'

const batches = ref<ImportBatch[]>([])
const loading = ref(true)
const error = ref('')
const hasMore = ref(false)

async function loadHistory() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchImportHistory(batches.value.length)
    batches.value.push(...result.batches)
    hasMore.value = result.hasMore
  } catch (cause: unknown) {
    error.value =
      cause instanceof Error
        ? `Unable to load import history: ${cause.message}`
        : 'Unable to load import history.'
  } finally {
    loading.value = false
  }
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function displayCount(value: number | null) {
  return value ?? '—'
}

onMounted(loadHistory)
</script>
