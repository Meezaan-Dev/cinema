<script setup lang="ts">
withDefaults(
  defineProps<{
    compact?: boolean
  }>(),
  { compact: false },
)
</script>

<template>
  <span class="inline-flex items-center select-none">
    <img
      src="/images/lobby-logo.png"
      alt="LOBBY"
      width="3456"
      height="1152"
      class="w-auto object-contain block"
      :class="compact ? 'h-8' : 'h-10 sm:h-11'"
    />
  </span>
</template>
