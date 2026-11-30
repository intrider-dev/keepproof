<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AuthLayout from '../components/AuthLayout.vue'
import DeadlineTicket from '../components/DeadlineTicket.vue'
import { openEntries, deadlineEntries } from '../lib/deadlines'
import { formatDayMonthYear, formatMoney } from '../lib/format'
import { purchaseFixtures } from '../demo/fixtures'
import { appStore } from '../stores/app'

const router = useRouter()
const sample = computed(() => openEntries(deadlineEntries(purchaseFixtures))[0])

const openDemo = async (): Promise<void> => {
  appStore.startDemo()
  await router.push('/app/dashboard')
}
</script>

<template>
  <AuthLayout
    title="Try it with sample receipts"
    description="A demo household with five purchases and their deadlines. Nothing you do here is saved, and you don’t need an account."
  >
    <button class="c-button c-button--primary c-button--block" type="button" @click="openDemo">
      Open the demo
    </button>
    <template #footer>
      Ready for your own?
      <RouterLink class="text-link" to="/register">Create an account</RouterLink>
    </template>
    <template v-if="sample" #aside>
      <div class="sample-ticket" inert>
        <DeadlineTicket :entry="sample" />
      </div>
      <p class="t-body-md t-secondary">
        Sample data: {{ sample.purchase.merchant }},
        {{ formatDayMonthYear(sample.purchase.purchaseDate) }},
        {{ formatMoney(sample.purchase.totalMinor, sample.purchase.currency) }}.
      </p>
    </template>
  </AuthLayout>
</template>
