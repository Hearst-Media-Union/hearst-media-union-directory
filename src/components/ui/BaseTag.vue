<template>
  <span
    class="inline-flex items-center rounded-sm px-2 py-1 text-xs font-medium text-(--color-app-text)"
    :class="colorClasses[committee.color] ?? colorClasses.neutral"
    :title="committee.name"
    >{{ committee.abbreviation }}</span
  >
</template>

<script setup lang="ts">
import type { CommitteeColor, CommitteeTag } from '@/types/committee'
defineProps<{ committee: CommitteeTag }>()
const colorClasses: Record<CommitteeColor, string> = {
  neutral: 'bg-(--color-app-muted)',
  yellow: 'bg-(--color-accent-yellow)',
  blue: 'bg-(--color-accent-blue) text-white',
  mint: 'bg-(--color-accent-mint)',
  pink: 'bg-(--color-accent-pink)',
  orange: 'bg-(--color-accent-orange)',
  'light-blue': 'bg-(--color-accent-light-blue)',
  purple: 'bg-(--color-accent-purple)',
  teal: 'bg-(--color-accent-teal) text-white',
}
</script>
