<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import KpDialog from '../components/KpDialog.vue'
import KpField from '../components/KpField.vue'
import KpMenuButton from '../components/KpMenuButton.vue'
import PageHeader from '../components/PageHeader.vue'
import { ApiProblem } from '../lib/api'
import { firstName } from '../lib/people'
import { appStore } from '../stores/app'
import type { HouseholdMember } from '../types'
import { validateInviteEmail } from '../validation'

const inviteOpen = ref(false)
const inviteEmail = ref('')
const inviteError = ref('')
const inviteBusy = ref(false)
const inviteInput = ref<HTMLInputElement | null>(null)

const householdName = ref(appStore.state.user.householdName)
const nameError = ref('')
const nameBusy = ref(false)

const removing = ref<HouseholdMember | null>(null)
const transferring = ref<HouseholdMember | null>(null)
const transferPassword = ref('')
const dialogError = ref('')
const dialogBusy = ref(false)

const me = computed(() =>
  appStore.state.members.find((member) => member.email === appStore.state.user.email),
)
const isOwner = computed(() => me.value?.role === 'Owner')
const otherNames = computed(() =>
  appStore.state.members
    .filter((member) => member !== me.value)
    .map((member) => firstName(member.name)),
)

const problem = (error: unknown, fallback: string): string =>
  error instanceof ApiProblem ? error.problem.detail : fallback

const openInvite = async (): Promise<void> => {
  inviteOpen.value = true
  await nextTick()
  inviteInput.value?.focus()
}

const invite = async (): Promise<void> => {
  if (inviteBusy.value) return
  inviteError.value = validateInviteEmail(inviteEmail.value) ?? ''
  if (inviteError.value) return
  inviteBusy.value = true
  try {
    await appStore.addMember(inviteEmail.value.trim())
    inviteEmail.value = ''
    inviteOpen.value = false
  } catch (error) {
    inviteError.value = problem(error, 'The invitation could not be sent.')
  } finally {
    inviteBusy.value = false
  }
}

const saveName = async (): Promise<void> => {
  const name = householdName.value.trim()
  nameError.value = name ? '' : 'Give the household a name.'
  if (nameError.value || nameBusy.value || name === appStore.state.user.householdName) return
  nameBusy.value = true
  try {
    await appStore.renameHousehold(name)
  } catch (error) {
    nameError.value = problem(error, 'The name could not be saved.')
  } finally {
    nameBusy.value = false
  }
}

const memberActions = (member: HouseholdMember) => [
  { id: 'transfer', label: 'Make owner', icon: 'users' as const },
  {
    id: 'remove',
    label: `Remove ${firstName(member.name)}`,
    icon: 'trash-2' as const,
    danger: true,
  },
]

const onMemberAction = (member: HouseholdMember, action: string): void => {
  dialogError.value = ''
  transferPassword.value = ''
  if (action === 'remove') removing.value = member
  if (action === 'transfer') transferring.value = member
}

const removeOpen = computed({
  get: () => removing.value !== null,
  set: (value: boolean) => {
    if (!value) removing.value = null
  },
})

const transferOpen = computed({
  get: () => transferring.value !== null,
  set: (value: boolean) => {
    if (!value) transferring.value = null
  },
})

const confirmRemove = async (): Promise<void> => {
  if (!removing.value || dialogBusy.value) return
  dialogBusy.value = true
  try {
    await appStore.removeMember(removing.value.id)
    removing.value = null
  } catch (error) {
    dialogError.value = problem(error, 'The member could not be removed.')
  } finally {
    dialogBusy.value = false
  }
}

const confirmTransfer = async (): Promise<void> => {
  if (!transferring.value || dialogBusy.value) return
  if (!appStore.state.demoMode && !transferPassword.value) {
    dialogError.value = 'Enter your password to confirm.'
    return
  }
  dialogBusy.value = true
  try {
    await appStore.transferOwnership(transferring.value.id, transferPassword.value)
    transferring.value = null
  } catch (error) {
    dialogError.value = problem(error, 'Ownership could not be transferred.')
  } finally {
    dialogBusy.value = false
  }
}
</script>

<template>
  <div class="settings-page">
    <PageHeader
      title="Household"
      summary="Everyone here sees the same purchases. Reminders follow each person’s own settings."
    />

    <div class="l-workspace">
      <div class="settings-page__main">
        <section class="c-section" aria-labelledby="members-title">
          <div class="c-section__header">
            <h2 id="members-title" class="c-section__title c-section__titles">Members</h2>
            <button
              v-if="isOwner && !inviteOpen"
              class="c-button c-button--secondary c-button--has-icon"
              type="button"
              @click="openInvite"
            >
              <AppIcon name="plus" /> Invite
            </button>
          </div>

          <form v-if="inviteOpen" class="invite-form" novalidate @submit.prevent="invite">
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Email address"
              hint="They get an email with a link that works for 3 days."
              :error="inviteError"
            >
              <input
                :id="id"
                ref="inviteInput"
                v-model="inviteEmail"
                class="c-input"
                type="email"
                autocomplete="email"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <div class="form-actions">
              <button
                class="c-button c-button--secondary"
                type="submit"
                :disabled="inviteBusy"
                :aria-busy="inviteBusy"
              >
                {{ inviteBusy ? 'Sending…' : 'Send invite' }}
              </button>
              <button class="c-button c-button--ghost" type="button" @click="inviteOpen = false">
                Cancel
              </button>
            </div>
          </form>

          <ul class="member-list">
            <li v-for="member in appStore.state.members" :key="member.id" class="member-row">
              <span class="c-avatar" aria-hidden="true">{{ member.initials }}</span>
              <span class="member-row__text">
                <span class="t-body-md-strong"
                  >{{ member.name }}{{ member === me ? ' (you)' : '' }}</span
                >
                <span class="t-caption-md t-secondary member-row__email">{{ member.email }}</span>
              </span>
              <span class="t-body-md t-secondary">{{ member.role }}</span>
              <KpMenuButton
                v-if="isOwner && member !== me"
                :label="`Actions for ${member.name}`"
                :actions="memberActions(member)"
                @select="onMemberAction(member, $event)"
              />
              <span v-else class="member-row__spacer" aria-hidden="true"></span>
            </li>
          </ul>
        </section>

        <section class="c-section" aria-labelledby="household-name-title">
          <div class="c-section__header">
            <h2 id="household-name-title" class="c-section__title c-section__titles">
              Household name
            </h2>
          </div>
          <form class="settings-inline-form" novalidate @submit.prevent="saveName">
            <KpField
              v-slot="{ id, describedBy, invalid }"
              label="Name"
              :hint="isOwner ? undefined : 'Only the owner can rename the household.'"
              :error="nameError"
            >
              <input
                :id="id"
                v-model="householdName"
                class="c-input"
                maxlength="120"
                :disabled="!isOwner"
                :aria-describedby="describedBy"
                :aria-invalid="invalid"
              />
            </KpField>
            <button
              v-if="isOwner"
              class="c-button c-button--secondary"
              type="submit"
              :disabled="nameBusy || householdName.trim() === appStore.state.user.householdName"
              :aria-busy="nameBusy"
            >
              {{ nameBusy ? 'Saving…' : 'Save name' }}
            </button>
          </form>
        </section>
      </div>

      <aside class="c-note-stack">
        <div class="c-note">
          <h2>Owner and members</h2>
          <p>
            Members add and edit purchases. Only the owner invites people, changes household
            settings and deletes the household.
          </p>
        </div>
        <div class="c-note">
          <h2>Leaving</h2>
          <p>
            If you leave, your purchases stay with the household{{
              otherNames.length
                ? ` and ${otherNames.join(', ')} keep${otherNames.length === 1 ? 's' : ''} access`
                : ''
            }}. An owner hands the household to someone else before deleting their account.
          </p>
        </div>
      </aside>
    </div>

    <KpDialog v-model="removeOpen" :title="`Remove ${removing?.name ?? 'member'}?`">
      They lose access to every purchase and receipt in this household straight away. You can invite
      them again later.
      <p
        v-if="dialogError"
        class="c-field__helper c-field__helper--error dialog-error"
        role="alert"
      >
        {{ dialogError }}
      </p>
      <template #actions="{ close }">
        <button class="c-button c-button--secondary" type="button" data-autofocus @click="close">
          Keep member
        </button>
        <button
          class="c-button c-button--danger"
          type="button"
          :disabled="dialogBusy"
          @click="confirmRemove"
        >
          Remove
        </button>
      </template>
    </KpDialog>

    <KpDialog
      v-model="transferOpen"
      :title="`Make ${transferring?.name ?? 'this member'} the owner?`"
    >
      You stay in the household as a member. Only the new owner can invite people or hand ownership
      back.
      <form v-if="!appStore.state.demoMode" class="dialog-form" @submit.prevent="confirmTransfer">
        <KpField v-slot="{ id, describedBy, invalid }" label="Your password" :error="dialogError">
          <input
            :id="id"
            v-model="transferPassword"
            class="c-input"
            type="password"
            autocomplete="current-password"
            :aria-describedby="describedBy"
            :aria-invalid="invalid"
          />
        </KpField>
      </form>
      <p
        v-else-if="dialogError"
        class="c-field__helper c-field__helper--error dialog-error"
        role="alert"
      >
        {{ dialogError }}
      </p>
      <template #actions="{ close }">
        <button class="c-button c-button--secondary" type="button" data-autofocus @click="close">
          Cancel
        </button>
        <button
          class="c-button c-button--primary"
          type="button"
          :disabled="dialogBusy"
          @click="confirmTransfer"
        >
          Make owner
        </button>
      </template>
    </KpDialog>
  </div>
</template>
