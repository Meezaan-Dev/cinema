<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Calendar, Clock, Plus, X } from 'lucide-vue-next'

import type { MovieDetail, MovieSummary } from '@/types'
import {
  fetchMovieDetail,
  formatRuntime,
  getReleaseYear,
  getTmdbImageUrl,
  seedMovieDetailCache,
} from '@/lib/tmdb'
import { deriveMovieMood } from '@/lib/movieMood'
import ArtworkImage from './ArtworkImage.vue'

const props = defineProps<{
  movie: MovieSummary | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'log-memory', movie: MovieDetail | MovieSummary): void
}>()

const detail = ref<MovieDetail | null>(null)
const loading = ref(false)

watch(
  () => props.movie,
  (movie, _prev, onCleanup) => {
    if (!movie) {
      detail.value = null
      loading.value = false
      return
    }
    let cancelled = false
    loading.value = true
    onCleanup(() => {
      cancelled = true
    })
    fetchMovieDetail(movie.id)
      .then((d) => {
        if (!cancelled) {
          seedMovieDetailCache(d)
          detail.value = d
        }
      })
      .catch(() => {
        // Fallback gracefully to summary data
      })
      .finally(() => {
        if (!cancelled) loading.value = false
      })
  },
  { immediate: true },
)

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.movie,
  (movie, _prev, onCleanup) => {
    if (!movie) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    onCleanup(() => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
})

const activeMovie = computed(() => detail.value || props.movie)
const mood = computed(() => deriveMovieMood(activeMovie.value))
const backdropUrl = computed(() =>
  getTmdbImageUrl(activeMovie.value?.backdropPath, 'w1280'),
)
const posterUrl = computed(() =>
  getTmdbImageUrl(activeMovie.value?.posterPath, 'w500'),
)
const year = computed(() => getReleaseYear(activeMovie.value?.releaseDate))
const runtime = computed(() =>
  detail.value ? formatRuntime(detail.value.runtime) : '',
)
const genres = computed(
  () =>
    detail.value?.genres
      ?.map((g) => g.name)
      .slice(0, 3)
      .join(' · ') || '',
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="movie && activeMovie"
      class="fixed inset-0 z-50 m-0 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      :aria-label="activeMovie.title"
      @click="emit('close')"
    >
      <div
        class="relative w-full max-w-xl max-h-[90dvh] sm:max-h-[min(88dvh,780px)] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#121211] border border-[#36332F] shadow-2xl animate-sheet-up"
        @click.stop
      >
        <div
          class="sm:hidden absolute top-2 inset-x-0 z-20 flex justify-center pointer-events-none"
        >
          <div class="w-10 h-1 rounded-full bg-[#F8F7F4]/50" />
        </div>

        <button
          type="button"
          class="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-20 w-10 h-10 rounded-full bg-[#171717]/85 border border-[#36332F] flex items-center justify-center text-[#F8F7F4] hover:bg-[#292724] active:scale-95 transition-all cursor-pointer"
          aria-label="Close movie details"
          @click="emit('close')"
        >
          <X class="w-4 h-4" />
        </button>

        <div class="flex-1 min-h-0 overflow-y-auto sheet-scroll">
          <div
            class="relative h-48 sm:h-56 w-full shrink-0 overflow-hidden bg-[#1F1E1C]"
          >
            <ArtworkImage
              :src="backdropUrl || posterUrl"
              :alt="activeMovie.title"
              :fallback-title="activeMovie.title"
              :accent-color="mood.bandColor"
              loading="eager"
              class="w-full h-full object-cover object-center"
            />
            <div
              class="absolute inset-0 bg-gradient-to-t from-[#121211] via-[#121211]/40 to-transparent"
            />
          </div>

          <div class="relative px-5 sm:px-6 pb-6 -mt-14 space-y-4">
            <div class="flex gap-4 items-end">
              <div
                class="w-[88px] sm:w-[112px] shrink-0 aspect-[2/3] rounded-xl overflow-hidden border border-[#36332F] shadow-xl bg-[#1F1E1C]"
              >
                <ArtworkImage
                  :src="posterUrl"
                  :alt="activeMovie.title"
                  :fallback-title="activeMovie.title"
                  :accent-color="mood.bandColor"
                  loading="eager"
                  class="w-full h-full object-cover"
                />
              </div>

              <div class="min-w-0 flex-1 pb-1 space-y-1.5">
                <p
                  v-if="genres"
                  class="text-[11px] font-medium text-[#FD3C15] truncate"
                >
                  {{ genres }}
                </p>
                <h2
                  class="font-display font-extrabold text-[28px] sm:text-4xl leading-[0.94] text-[#F8F7F4]"
                  :style="{ textWrap: 'balance' }"
                >
                  {{ activeMovie.title }}
                </h2>
                <div
                  class="flex flex-wrap items-center gap-3 text-xs text-[#C2BAB0] font-mono-archival"
                >
                  <span v-if="year" class="inline-flex items-center gap-1">
                    <Calendar class="w-3.5 h-3.5" />
                    {{ year }}
                  </span>
                  <span v-if="runtime" class="inline-flex items-center gap-1">
                    <Clock class="w-3.5 h-3.5" />
                    {{ runtime }}
                  </span>
                  <span v-if="loading && !detail">Loading details…</span>
                </div>
              </div>
            </div>

            <p
              v-if="detail?.tagline"
              class="text-sm italic text-[#FD3C15]/90 leading-snug"
            >
              &ldquo;{{ detail.tagline }}&rdquo;
            </p>

            <p
              v-if="activeMovie.overview"
              class="text-sm text-[#C2BAB0] leading-relaxed"
            >
              {{ activeMovie.overview }}
            </p>
          </div>
        </div>

        <div
          class="px-5 sm:px-6 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[#36332F]/80 bg-[#121211] shrink-0"
        >
          <button
            type="button"
            class="w-full min-h-[48px] px-6 py-3 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer"
            @click="emit('log-memory', activeMovie)"
          >
            <Plus class="w-4 h-4 stroke-[2.6]" />
            Saw it? Save it.
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
