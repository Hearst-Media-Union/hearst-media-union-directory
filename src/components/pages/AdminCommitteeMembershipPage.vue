<template>
  <main class="space-y-6 py-8 md:py-10">
    <section class="space-y-2">
      <p class="font-label text-xs tracking-wide text-(--color-brand-red)">Admin</p>
      <h1 class="font-condensed text-3xl font-semibold text-(--color-brand-navy)">
        Committee Membership
      </h1>
      <p class="max-w-2xl text-sm text-slate-600">
        Assign members to committees and review current committee membership.
      </p>
    </section>
    <AdminCommitteeForm
      :committees="committees"
      :is-submitting-committee="isSubmittingCommittee"
      @create-committee="addCommittee"
    />
    <AdminCommitteeMembershipForm
      :members="members"
      :committees="activeCommittees"
      :is-submitting-membership="isSubmittingMembership"
      @add-membership="addMembership"
    />

    <section v-if="successMessage" class="text-sm text-slate-700">
      {{ successMessage }}
    </section>
    <p v-if="archiveError" role="alert" class="text-sm text-(--color-brand-red)">
      {{ archiveError }}
    </p>
    <p v-if="chairError" role="alert" class="text-sm text-(--color-brand-red)">{{ chairError }}</p>

    <section v-if="isLoading" class="text-sm text-slate-600">Loading committee membership…</section>

    <section v-else-if="errorMessage" class="text-sm text-(--color-brand-red)">
      {{ errorMessage }}
    </section>

    <section v-else-if="committees.length === 0" class="text-sm text-slate-600">
      No committees found.
    </section>

    <template v-else>
      <p class="text-sm text-slate-600">
        Archived committees are hidden from members. Their memberships and chair roles are retained.
      </p>
      <section class="grid gap-4 lg:grid-cols-2">
        <article
          v-for="committee in committees"
          :key="committee.id"
          class="rounded-lg border border-(--color-border) bg-white p-5 shadow-sm"
        >
          <form
            v-if="editingCommitteeId === committee.id"
            class="space-y-3"
            @submit.prevent="saveCommittee"
          >
            <label class="block space-y-1 text-sm">
              <span class="font-medium text-(--color-brand-navy)">Committee name</span>
              <input
                v-model="editingName"
                type="text"
                required
                class="h-10 w-full rounded border border-(--color-border) bg-white px-3"
                :disabled="isSavingCommittee"
              />
            </label>
            <label class="block space-y-1 text-sm">
              <span class="font-medium text-(--color-brand-navy)">Description</span>
              <textarea
                v-model="editingDescription"
                rows="3"
                class="w-full rounded border border-(--color-border) bg-white px-3 py-2"
                :disabled="isSavingCommittee"
              />
            </label>
            <CommitteeMetadataFields
              v-model:abbreviation="editingAbbreviation"
              v-model:color="editingColor"
              v-model:display-order="editingDisplayOrder"
              :disabled="isSavingCommittee"
            />
            <p v-if="duplicateEditingName" class="text-sm text-(--color-brand-red)">
              This committee already exists.
            </p>
            <p v-if="editingError" role="alert" class="text-sm text-(--color-brand-red)">
              {{ editingError }}
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                type="submit"
                class="rounded bg-(--color-brand-red) px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                :disabled="!canSaveCommittee"
              >
                {{ isSavingCommittee ? 'Saving…' : 'Save' }}
              </button>
              <button
                type="button"
                class="rounded border border-(--color-border) px-3 py-2 text-sm text-(--color-brand-navy) disabled:opacity-50"
                :disabled="isSavingCommittee"
                @click="cancelEditing"
              >
                Cancel
              </button>
            </div>
          </form>
          <div v-else class="space-y-1">
            <div class="flex items-start justify-between gap-3">
              <h2 class="font-condensed text-xl font-semibold text-(--color-brand-navy)">
                {{ committee.name }}
              </h2>
              <div class="flex items-center gap-3">
                <span v-if="committee.isArchived" class="text-xs font-semibold text-slate-600"
                  >Archived</span
                >
                <button
                  type="button"
                  class="text-sm font-medium text-(--color-brand-red) hover:underline disabled:opacity-50"
                  :disabled="
                    isSavingCommittee ||
                    editingCommitteeId !== null ||
                    archivingCommitteeId !== null
                  "
                  :aria-label="`Edit ${committee.name}`"
                  @click="startEditing(committee)"
                >
                  Edit
                </button>
                <button
                  type="button"
                  class="text-sm font-medium text-(--color-brand-navy) underline disabled:opacity-50"
                  :disabled="
                    isSavingCommittee ||
                    editingCommitteeId !== null ||
                    archivingCommitteeId !== null
                  "
                  :aria-label="`${committee.isArchived ? 'Restore' : 'Archive'} ${committee.name}`"
                  @click="setArchived(committee)"
                >
                  {{
                    archivingCommitteeId === committee.id
                      ? 'Saving…'
                      : committee.isArchived
                        ? 'Restore'
                        : 'Archive'
                  }}
                </button>
              </div>
            </div>

            <p v-if="committee.description" class="text-sm leading-6 text-slate-600">
              {{ committee.description }}
            </p>

            <p class="text-xs text-slate-500">
              Tag: {{ committee.abbreviation || committee.name }} · {{ committee.color }} · Order:
              {{ committee.displayOrder }}
            </p>
            <p class="text-xs font-medium text-slate-500">{{ committee.members.length }} members</p>
          </div>

          <div v-if="committee.members.length === 0" class="mt-4 text-sm text-slate-500">
            No members assigned.
          </div>

          <ul v-else class="mt-4 divide-y divide-(--color-border)">
            <li
              v-for="member in committee.members"
              :key="member.membershipId"
              class="flex items-start justify-between gap-4 py-3"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-(--color-brand-navy)">
                  {{ member.name }}
                  <span
                    v-if="member.isChair"
                    class="ml-2 text-xs font-semibold text-(--color-brand-red)"
                    >Chair</span
                  >
                </p>

                <p class="truncate text-xs text-slate-500">
                  {{ member.brand || 'No brand listed' }}
                  <template v-if="member.email"> · {{ member.email }}</template>
                </p>
              </div>

              <div class="flex shrink-0 flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  class="text-xs font-medium text-(--color-brand-navy) underline disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="savingChairMembershipId !== null || deletingMembershipId !== null"
                  :aria-label="`${member.isChair ? 'Remove chair role from' : 'Make chair'} ${member.name} in ${committee.name}`"
                  @click="setChair(committee.id, member.membershipId, !member.isChair)"
                >
                  {{
                    savingChairMembershipId === member.membershipId
                      ? 'Saving…'
                      : member.isChair
                        ? 'Remove chair role'
                        : 'Make chair'
                  }}
                </button>
                <button
                  type="button"
                  class="shrink-0 text-xs font-medium text-(--color-brand-red) disabled:cursor-not-allowed disabled:text-slate-400"
                  :disabled="deletingMembershipId !== null || savingChairMembershipId !== null"
                  @click="removeMembership(member.membershipId)"
                >
                  {{ deletingMembershipId === member.membershipId ? 'Removing…' : 'Remove' }}
                </button>
              </div>
            </li>
          </ul>
        </article>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  createCommittee,
  createCommitteeMembership,
  deleteCommitteeMembership,
  fetchCommittees,
  updateCommittee,
  updateCommitteeArchived,
  updateCommitteeChair,
} from '@/services/committees'
import { fetchMemberDirectory } from '@/services/memberDirectory'
import type { Committee, CommitteeColor, CommitteePayload } from '@/types/committee'
import CommitteeMetadataFields from '@/components/admin/CommitteeMetadataFields.vue'
import type { MemberListItem } from '@/types/member'
import { useMemberDirectoryStore } from '@/stores/memberDirectory'
import AdminCommitteeMembershipForm from '@/components/admin/AdminCommitteeMembershipForm.vue'
import AdminCommitteeForm from '@/components/admin/AdminCommitteeForm.vue'

const directoryStore = useMemberDirectoryStore()
const committees = ref<Committee[]>([])
const members = ref<MemberListItem[]>([])
const activeCommittees = computed(() =>
  committees.value.filter((committee) => !committee.isArchived),
)
const archivingCommitteeId = ref<string | null>(null)
const archiveError = ref('')
const isLoading = ref(false)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const isSubmittingMembership = ref(false)
const deletingMembershipId = ref<string | null>(null)
const isSubmittingCommittee = ref(false)
const savingChairMembershipId = ref<string | null>(null)
const chairError = ref('')
const editingCommitteeId = ref<string | null>(null)
const editingName = ref('')
const editingDescription = ref('')
const editingAbbreviation = ref('')
const editingColor = ref<CommitteeColor>('neutral')
const editingDisplayOrder = ref(0)
const editingError = ref('')
const isSavingCommittee = ref(false)
const duplicateEditingName = computed(() => {
  const name = editingName.value.trim().toLowerCase()
  return (
    name.length > 0 &&
    committees.value.some(
      (committee) =>
        committee.id !== editingCommitteeId.value && committee.name.trim().toLowerCase() === name,
    )
  )
})
const canSaveCommittee = computed(
  () =>
    editingCommitteeId.value !== null &&
    editingName.value.trim().length > 0 &&
    !duplicateEditingName.value &&
    Number.isInteger(editingDisplayOrder.value) &&
    editingDisplayOrder.value >= 0 &&
    editingDisplayOrder.value <= 999999 &&
    !isSavingCommittee.value,
)

function startEditing(committee: Committee) {
  editingCommitteeId.value = committee.id
  editingName.value = committee.name
  editingDescription.value = committee.description
  editingAbbreviation.value = committee.abbreviation
  editingColor.value = committee.color
  editingDisplayOrder.value = committee.displayOrder
  editingError.value = ''
  successMessage.value = null
}

function cancelEditing() {
  if (isSavingCommittee.value) return
  editingCommitteeId.value = null
  editingError.value = ''
}

async function saveCommittee() {
  const id = editingCommitteeId.value
  if (!id || !canSaveCommittee.value) return
  isSavingCommittee.value = true
  editingError.value = ''
  try {
    const updated = await updateCommittee(id, {
      name: editingName.value,
      description: editingDescription.value,
      abbreviation: editingAbbreviation.value,
      color: editingColor.value,
      displayOrder: editingDisplayOrder.value,
    })
    committees.value = committees.value
      .map((committee) => (committee.id === id ? { ...committee, ...updated } : committee))
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
    editingCommitteeId.value = null
    directoryStore.invalidateMembers()
    successMessage.value = 'Committee updated.'
  } catch {
    editingError.value = 'Unable to update committee. Please try again.'
  } finally {
    isSavingCommittee.value = false
  }
}

async function setArchived(committee: Committee) {
  if (archivingCommitteeId.value !== null) return
  if (
    !committee.isArchived &&
    !window.confirm(
      `Archive ${committee.name}? It will be hidden from members, but its memberships and chair roles will be retained.`,
    )
  )
    return
  archivingCommitteeId.value = committee.id
  archiveError.value = ''
  successMessage.value = null
  try {
    const isArchived = await updateCommitteeArchived(committee.id, !committee.isArchived)
    committees.value = committees.value.map((item) =>
      item.id === committee.id ? { ...item, isArchived } : item,
    )
    directoryStore.invalidateMembers()
    successMessage.value = isArchived ? 'Committee archived.' : 'Committee restored.'
  } catch {
    archiveError.value = 'Unable to update committee archive status. Please try again.'
  } finally {
    archivingCommitteeId.value = null
  }
}

async function addCommittee(payload: CommitteePayload) {
  isSubmittingCommittee.value = true
  errorMessage.value = null
  successMessage.value = null

  try {
    await createCommittee(payload)
    directoryStore.invalidateMembers()
    await loadCommitteeMembershipPage()
    successMessage.value = 'Committee created.'
  } catch {
    errorMessage.value = 'Unable to create committee.'
  } finally {
    isSubmittingCommittee.value = false
  }
}

async function removeMembership(membershipId: string) {
  deletingMembershipId.value = membershipId
  errorMessage.value = null
  successMessage.value = null

  try {
    await deleteCommitteeMembership(membershipId)
    await loadCommitteeMembershipPage()
    successMessage.value = 'Committee membership removed.'
  } catch {
    errorMessage.value = 'Unable to remove committee membership.'
  } finally {
    deletingMembershipId.value = null
  }
}

async function setChair(committeeId: string, membershipId: string, isChair: boolean) {
  if (savingChairMembershipId.value !== null || deletingMembershipId.value !== null) return
  savingChairMembershipId.value = membershipId
  chairError.value = ''
  successMessage.value = null
  try {
    const updated = await updateCommitteeChair(membershipId, isChair)
    committees.value = committees.value.map((committee) =>
      committee.id === committeeId
        ? {
            ...committee,
            members: committee.members.map((member) =>
              member.membershipId === membershipId ? { ...member, isChair: updated } : member,
            ),
          }
        : committee,
    )
    successMessage.value = updated ? 'Committee chair assigned.' : 'Committee chair role removed.'
  } catch {
    chairError.value = 'Unable to update the chair role. Please try again.'
  } finally {
    savingChairMembershipId.value = null
  }
}

async function addMembership(payload: { memberId: string; committeeId: string }) {
  isSubmittingMembership.value = true
  errorMessage.value = null
  successMessage.value = null

  try {
    await createCommitteeMembership(payload)
    await loadCommitteeMembershipPage()
    successMessage.value = 'Committee membership added.'
  } catch {
    errorMessage.value = 'Unable to add committee membership.'
  } finally {
    isSubmittingMembership.value = false
  }
}

async function loadCommitteeMembershipPage() {
  isLoading.value = true
  errorMessage.value = null
  successMessage.value = null

  try {
    const [nextCommittees, nextMembers] = await Promise.all([
      fetchCommittees(true),
      fetchMemberDirectory(),
    ])

    committees.value = nextCommittees
    members.value = nextMembers
  } catch {
    errorMessage.value = 'Unable to load committee membership.'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  void loadCommitteeMembershipPage()
})
</script>
