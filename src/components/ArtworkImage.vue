<script setup lang="ts">
import { computed, ref } from 'vue'
import { Film } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    src: string | null | undefined
    alt: string
    className?: string
    fallbackTitle?: string
    loading?: 'lazy' | 'eager'
    accentColor?: string
  }>(),
  {
    className: '',
    loading: 'lazy',
    accentColor: '#8B2332',
  },
)

const failedSrc = ref<string | null>(null)
const showFallback = computed(() => !props.src || failedSrc.value === props.src)
const fallbackStyle = computed(() => ({
  backgroundImage: `linear-gradient(145deg, ${props.accentColor}38 0%, #121211 55%, #171717 100%)`,
}))
</script>

<template>
  <div
    v-if="showFallback"
    :class="`relative flex flex-col items-center justify-center overflow-hidden bg-[#1F1E1C] text-[#C2BAB0] p-3 text-center ${className}`"
    :style="fallbackStyle"
    role="img"
    :aria-label="alt"
  >
    <Film class="w-6 h-6 text-[#FD3C15]/75 mb-2 shrink-0" />
    <span
      v-if="fallbackTitle"
      class="font-display font-bold text-sm leading-tight text-[#F8F7F4]/90 line-clamp-2 max-w-[90%]"
    >
      {{ fallbackTitle }}
    </span>
  </div>
  <img
    v-else
    :src="src ?? undefined"
    :alt="alt"
    :loading="loading"
    referrerpolicy="no-referrer"
    :class="className"
    @error="failedSrc = src ?? null"
  />
</template>
