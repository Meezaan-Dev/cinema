<script setup lang="ts">
import { computed } from 'vue'
import { Plus } from 'lucide-vue-next'

import type { MovieSummary } from '@/types'
import { getReleaseYear, getTmdbImageUrl } from '@/lib/tmdb'
import ArtworkImage from './ArtworkImage.vue'

const props = defineProps<{
  movie: MovieSummary
}>()

const emit = defineEmits<{
  (e: 'open-detail'): void
  (e: 'quick-add'): void
}>()

const poster = computed(() => getTmdbImageUrl(props.movie.posterPath, 'w342'))
const year = computed(() => getReleaseYear(props.movie.releaseDate))

function handleQuickAdd(e: MouseEvent) {
  e.stopPropagation()
  emit('quick-add')
}
</script>

<template>
  <div class="group space-y-2">
    <div
      class="relative aspect-[2/3] rounded-2xl overflow-hidden border border-[#36332F] bg-[#1F1E1C] shadow-md"
    >
      <button
        type="button"
        class="w-full h-full block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
        :aria-label="`View details for ${movie.title}`"
        @click="emit('open-detail')"
      >
        <ArtworkImage
          :src="poster"
          :alt="movie.title"
          :fallback-title="movie.title"
          class="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
        />
      </button>

      <button
        type="button"
        class="absolute bottom-2 right-2 w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#FD3C15] text-[#171717] flex items-center justify-center shadow-lg opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#FF5836] active:scale-90 transition-all cursor-pointer"
        :aria-label="`Save ${movie.title} — Saw it? Save it.`"
        @click="handleQuickAdd"
      >
        <Plus class="w-4 h-4 stroke-[2.6]" />
      </button>
    </div>

    <button
      type="button"
      class="w-full text-left px-0.5 space-y-0.5 cursor-pointer"
      @click="emit('open-detail')"
    >
      <p class="text-[13px] font-bold text-[#F8F7F4] leading-snug line-clamp-1">
        {{ movie.title }}
      </p>
      <p
        v-if="year"
        class="font-mono-archival text-[11px] text-[#8E867D] tabular-nums"
      >
        {{ year }}
      </p>
    </button>
  </div>
</template>
