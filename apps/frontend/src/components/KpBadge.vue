<script setup lang="ts">
import { computed } from 'vue'
import AppIcon, { type IconName } from './AppIcon.vue'

export type BadgeTone = 'neutral' | 'positive' | 'attention' | 'critical' | 'brand'

const props = withDefaults(defineProps<{ tone?: BadgeTone; icon?: IconName }>(), {
  tone: 'neutral',
  icon: undefined,
})

// Status is never colour-only: every tone carries its own icon next to the word.
const toneIcon: Record<BadgeTone, IconName> = {
  neutral: 'circle-dot',
  positive: 'circle-check',
  attention: 'clock',
  critical: 'circle-alert',
  brand: 'flag',
}

const iconName = computed(() => props.icon ?? toneIcon[props.tone])
</script>

<template>
  <span class="c-badge" :class="`c-badge--${tone}`">
    <AppIcon :name="iconName" :size="16" />
    <slot />
  </span>
</template>
