<script setup lang="ts">
import { computed } from 'vue'
import { Film, KeyRound, RefreshCw } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    code?: string | null
    message?: string | null
    compact?: boolean
    onRetry?: () => void
  }>(),
  { compact: false },
)

const isUnconfigured = computed(() => props.code === 'TMDB_NOT_CONFIGURED')
</script>

<template>
  <div
    class="rounded-3xl border border-[#36332F] bg-[#1F1E1C] text-center flex flex-col items-center"
    :class="compact ? 'p-5' : 'p-7 sm:p-9'"
  >
    <div
      class="w-12 h-12 rounded-2xl bg-[#292724] border border-[#36332F] flex items-center justify-center mb-4"
    >
      <KeyRound v-if="isUnconfigured" class="w-5 h-5 text-[#FD3C15]" />
      <Film v-else class="w-5 h-5 text-[#FD3C15]" />
    </div>

    <h3
      class="font-display font-extrabold text-2xl text-[#F8F7F4] tracking-tight mb-2"
    >
      {{
        isUnconfigured
          ? 'Connect The Movie Database'
          : 'Unable to load movies right now'
      }}
    </h3>

    <p class="text-sm text-[#C2BAB0] max-w-md leading-relaxed">
      {{
        isUnconfigured
          ? 'Add your server-side TMDB_API_KEY (or TMDB_READ_ACCESS_TOKEN) in Settings → Secrets to browse live releases, posters, and search films.'
          : message ||
            'There was a problem reaching TMDB. Check your connection and try again.'
      }}
    </p>

    <button
      v-if="onRetry"
      type="button"
      class="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-[#292724] border border-[#36332F] text-[#F8F7F4] text-sm font-semibold hover:bg-[#35322E] transition-colors cursor-pointer"
      @click="onRetry()"
    >
      <RefreshCw class="w-4 h-4 text-[#FD3C15]" />
      Try again
    </button>
  </div>
</template>
