<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import MemoryDetailScreen from '@/components/MemoryDetailScreen.vue'
import { useLobbyActions } from '@/composables/useLobbyActions'

const route = useRoute()
const router = useRouter()
const { lobby } = useLobbyActions()

const memory = computed(() => {
  const id = String(route.params.memoryId || '')
  return lobby.memories.find((m) => m.id === id) || null
})

const movie = computed(() =>
  memory.value ? lobby.moviesById[memory.value.tmdbMovieId] || null : null,
)
const rewatchInfo = computed(() =>
  memory.value ? lobby.rewatchMap[memory.value.id] || null : null,
)

function goGallery() {
  void router.push('/')
}
</script>

<template>
  <div v-if="lobby.loadingMemories" class="py-24 flex items-center justify-center">
    <div
      class="w-8 h-8 rounded-full border-2 border-[#FD3C15] border-t-transparent animate-spin"
    />
  </div>

  <MemoryDetailScreen
    v-else-if="memory"
    :memory="memory"
    :movie="movie"
    :rewatch-info="rewatchInfo"
  />

  <div
    v-else
    class="max-w-md mx-auto py-16 flex flex-col items-center text-center space-y-4"
  >
    <p class="font-display font-extrabold text-2xl text-[#F8F7F4]">
      Memory not found
    </p>
    <p class="text-sm text-[#C2BAB0] leading-relaxed">
      This ticket is no longer in your collection or may have been deleted.
    </p>
    <button
      type="button"
      class="min-h-[44px] px-5 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-xs cursor-pointer hover:bg-[#FF5836] transition-colors"
      @click="goGallery"
    >
      Back to Gallery
    </button>
  </div>
</template>
