<template>
  <div class="grid gap-3 sm:grid-cols-3">
    <label class="block space-y-1 text-sm">
      <span class="font-medium text-(--color-brand-navy)">Abbreviation</span>
      <input
        v-model="abbreviation"
        type="text"
        maxlength="24"
        placeholder="Optional"
        :disabled="disabled"
        class="h-10 w-full rounded border border-(--color-border) bg-white px-3"
      />
      <span class="block text-xs text-slate-500">Leave blank to use the committee name.</span>
    </label>
    <label class="block space-y-1 text-sm">
      <span class="font-medium text-(--color-brand-navy)">Tag color</span>
      <select
        v-model="color"
        :disabled="disabled"
        class="h-10 w-full rounded border border-(--color-border) bg-white px-3"
      >
        <option v-for="option in colors" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
    </label>
    <label class="block space-y-1 text-sm">
      <span class="font-medium text-(--color-brand-navy)">Display order</span>
      <input
        v-model.number="displayOrder"
        type="number"
        min="0"
        max="999999"
        step="1"
        required
        :disabled="disabled"
        class="h-10 w-full rounded border border-(--color-border) bg-white px-3"
      />
      <span class="block text-xs text-slate-500"
        >Lower numbers appear first; ties are alphabetical.</span
      >
    </label>
  </div>
</template>

<script setup lang="ts">
import type { CommitteeColor } from '@/types/committee'
const abbreviation = defineModel<string>('abbreviation', { required: true })
const color = defineModel<CommitteeColor>('color', { required: true })
const displayOrder = defineModel<number>('displayOrder', { required: true })
defineProps<{ disabled?: boolean }>()
const colors: { value: CommitteeColor; label: string }[] = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'yellow', label: 'Yellow' },
  { value: 'blue', label: 'Blue' },
  { value: 'mint', label: 'Mint' },
  { value: 'pink', label: 'Pink' },
  { value: 'orange', label: 'Orange' },
  { value: 'light-blue', label: 'Light blue' },
  { value: 'purple', label: 'Purple' },
  { value: 'teal', label: 'Teal' },
]
</script>
