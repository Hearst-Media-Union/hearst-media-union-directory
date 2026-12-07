<template>
  <div class="space-y-3">
    <p class="text-xs text-slate-500">
      Only changes recorded in the history are shown; some edits may not appear.
    </p>
    <p v-if="loading && entries.length === 0" role="status" class="text-sm text-slate-600">
      Loading history…
    </p>
    <div
      v-else-if="error && entries.length === 0"
      role="alert"
      class="space-y-2 text-sm text-(--color-brand-red)"
    >
      <p>{{ error }}</p>
      <button type="button" class="underline" @click="loadHistory">Try again</button>
    </div>
    <p v-else-if="entries.length === 0" class="text-sm text-slate-600">
      No recorded changes for this member.
    </p>
    <template v-else>
      <ol class="divide-y divide-(--color-border)">
        <li v-for="entry in entries" :key="entry.id" class="space-y-1 py-3 text-sm">
          <div class="flex flex-wrap justify-between gap-x-4 gap-y-1">
            <span class="font-medium text-(--color-brand-navy)">{{
              formatField(entry.field_name)
            }}</span>
            <time :datetime="entry.changed_at" class="text-xs text-slate-500">{{
              formatDate(entry.changed_at)
            }}</time>
          </div>
          <p class="break-words text-slate-700">
            <span class="text-slate-500">From:</span> {{ displayValue(entry.old_value) }}
            <span class="text-slate-500">→ To:</span> {{ displayValue(entry.new_value) }}
          </p>
          <p class="text-xs text-slate-500">Source: {{ formatField(entry.change_source) }}</p>
        </li>
      </ol>
      <p v-if="error" role="alert" class="text-sm text-(--color-brand-red)">{{ error }}</p>
      <button
        v-if="hasMore"
        type="button"
        class="rounded border border-(--color-border) px-3 py-2 text-sm text-(--color-brand-navy) disabled:opacity-50"
        :disabled="loading"
        @click="loadHistory"
      >
        {{ loading ? 'Loading…' : error ? 'Try again' : 'Load more' }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchMemberHistory, type MemberHistoryEntry } from '@/services/memberHistory'

const props = defineProps<{ memberId: string }>()
const entries = ref<MemberHistoryEntry[]>([])
const loading = ref(true)
const error = ref('')
const hasMore = ref(false)

async function loadHistory() {
  if (loading.value && entries.value.length > 0) return
  loading.value = true
  error.value = ''
  try {
    const result = await fetchMemberHistory(props.memberId, entries.value.length)
    entries.value.push(...result.entries)
    hasMore.value = result.hasMore
  } catch {
    error.value = 'Unable to load member history.'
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
function formatField(value: string) {
  return value.replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toUpperCase())
}
function displayValue(value: string | null) {
  return value === null || value === '' ? 'Not set' : value
}
onMounted(loadHistory)
</script>
