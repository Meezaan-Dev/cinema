<script setup lang="ts">
import { computed } from 'vue'

import { getReleaseYear, getTmdbImageUrl } from '@/lib/tmdb'
import { formatWatchedDate } from '@/lib/formatDate'
import { deriveMovieMood } from '@/lib/movieMood'
import { getAdaptiveTicketTitleClass } from '@/lib/ticketTitle'
import ArtworkImage from '../ArtworkImage.vue'
import type { TicketRenderData } from './types'

const props = withDefaults(defineProps<TicketRenderData>(), {
  forExport: false,
})

const mood = computed(() => deriveMovieMood(props.movie))
const title = computed(
  () =>
    props.movie?.title ||
    (props.fallbackMovieId ? `Film #${props.fallbackMovieId}` : 'Untitled Film'),
)
const year = computed(() => getReleaseYear(props.movie?.releaseDate))
const backdropUrl = computed(() =>
  getTmdbImageUrl(props.movie?.backdropPath, 'w780'),
)
const posterUrl = computed(() =>
  getTmdbImageUrl(props.movie?.posterPath, 'w780'),
)
const heroArt = computed(() => posterUrl.value || backdropUrl.value)
const formattedDate = computed(() =>
  formatWatchedDate(props.watchedAt, 'long'),
)
const genres = computed(() => {
  const movie = props.movie
  if (movie && 'genres' in movie && movie.genres.length > 0) {
    return movie.genres
      .slice(0, 2)
      .map((g) => g.name)
      .join(' · ')
  }
  return ''
})
const topMeta = computed(() =>
  [props.viewingFormat, year.value].filter(Boolean).join(' · '),
)
const titleClass = computed(() =>
  getAdaptiveTicketTitleClass(title.value, 'premiere'),
)
</script>

<template>
  <div
    class="relative w-full aspect-[4/5] overflow-hidden rounded-3xl select-none shadow-[0_22px_50px_rgba(0,0,0,0.55)]"
    :style="{ backgroundColor: mood.surfaceDeep }"
  >
    <ArtworkImage
      :src="heroArt"
      :alt="title"
      :fallback-title="title"
      :accent-color="mood.bandColor"
      :loading="forExport ? 'eager' : 'lazy'"
      class="absolute inset-0 w-full h-full object-cover object-center"
    />

    <div class="absolute inset-0" :style="{ background: mood.scrimGradient }" />

    <div
      class="absolute inset-3 rounded-[18px] pointer-events-none"
      :style="{ border: `1px solid ${mood.accent}48` }"
    />

    <div class="relative h-full p-5 sm:p-6 flex flex-col justify-between">
      <div
        class="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono-archival tracking-[0.16em]"
      >
        <span :style="{ color: mood.accentText }">PREMIERE</span>
        <span class="text-[#F8F7F4]/80 uppercase">{{ topMeta }}</span>
      </div>

      <div class="space-y-3 sm:space-y-3.5">
        <div class="space-y-1">
          <p
            v-if="genres"
            class="text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-[#F8F7F4]/75 font-medium truncate"
          >
            {{ genres }}
          </p>
          <h3
            class="font-display font-extrabold tracking-[-0.01em] text-[#F8F7F4] break-words"
            :class="titleClass"
            :style="{ textWrap: 'balance' }"
          >
            {{ title }}
          </h3>
        </div>

        <div
          class="h-px w-full"
          :style="{ backgroundColor: `${mood.accent}55` }"
        />

        <div class="flex items-end justify-between gap-4">
          <div v-if="cinemaName || cinemaLocation" class="min-w-0">
            <p
              v-if="cinemaName"
              class="text-sm font-semibold text-[#F8F7F4] truncate"
            >
              {{ cinemaName }}
            </p>
            <p
              v-if="cinemaLocation"
              class="text-xs text-[#F8F7F4]/70 truncate mt-0.5"
            >
              {{ cinemaLocation }}
            </p>
          </div>
          <div v-else />

          <div class="text-right shrink-0">
            <p
              class="font-mono-archival text-[11px] text-[#F8F7F4]/90 tracking-[0.04em]"
            >
              {{ formattedDate }}
            </p>
            <p
              v-if="occasion"
              class="text-[11px] font-medium mt-0.5"
              :style="{ color: mood.accentText }"
            >
              {{ occasion }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
