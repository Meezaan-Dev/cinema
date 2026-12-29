<script setup lang="ts">
import { computed } from 'vue'

import { getReleaseYear, getTmdbImageUrl } from '@/lib/tmdb'
import { formatWatchedDate } from '@/lib/formatDate'
import { deriveMovieMood } from '@/lib/movieMood'
import { getAdaptiveTicketTitleClass } from '@/lib/ticketTitle'
import ArtworkImage from '../ArtworkImage.vue'
import type { TicketRenderData } from './types'

const props = withDefaults(defineProps<TicketRenderData>(), {
  notchBg: '#171717',
  forExport: false,
})

const mood = computed(() => deriveMovieMood(props.movie))
const title = computed(
  () =>
    props.movie?.title ||
    (props.fallbackMovieId ? `Film #${props.fallbackMovieId}` : 'Untitled Film'),
)
const year = computed(() => getReleaseYear(props.movie?.releaseDate))
const posterUrl = computed(() =>
  getTmdbImageUrl(props.movie?.posterPath, 'w500'),
)
const formattedDate = computed(() =>
  formatWatchedDate(props.watchedAt, 'ticket'),
)
const genres = computed(() => {
  const movie = props.movie
  if (movie && 'genres' in movie && movie.genres.length > 0) {
    return movie.genres
      .slice(0, 2)
      .map((g) => g.name)
      .join(' / ')
  }
  return ''
})
const metaLine = computed(() => [year.value, genres.value].filter(Boolean).join(' · '))
const titleClass = computed(() =>
  getAdaptiveTicketTitleClass(title.value, 'classic'),
)
</script>

<template>
  <div
    class="relative w-full overflow-hidden rounded-2xl select-none shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
    :style="{ backgroundColor: mood.stubPaper, color: mood.stubInk }"
  >
    <div
      class="flex items-center justify-between px-5 py-2.5 text-[11px] font-mono-archival tracking-[0.14em]"
      :style="{ backgroundColor: mood.surfaceDeep, color: mood.accentText }"
    >
      <span class="font-medium">ADMIT ONE</span>
      <span class="uppercase">{{ viewingFormat || 'CINEMA' }}</span>
    </div>

    <div class="p-4 sm:p-5 flex gap-3.5 sm:gap-4 items-stretch">
      <div
        class="w-[78px] sm:w-[98px] shrink-0 aspect-[2/3] rounded-lg overflow-hidden shadow-md bg-[#171717]"
      >
        <ArtworkImage
          :src="posterUrl"
          :alt="title"
          :fallback-title="title"
          :accent-color="mood.bandColor"
          :loading="forExport ? 'eager' : 'lazy'"
          class="w-full h-full object-cover"
        />
      </div>

      <div
        class="min-w-0 flex-1 flex flex-col justify-between py-0.5"
      >
        <div>
          <p
            v-if="metaLine"
            class="font-mono-archival text-[10px] tracking-[0.1em] uppercase mb-1 truncate"
            :style="{ color: `${mood.stubInk}99` }"
          >
            {{ metaLine }}
          </p>
          <h3
            class="font-display font-extrabold tracking-[-0.01em] uppercase break-words"
            :class="titleClass"
            :style="{ color: mood.stubInk }"
          >
            {{ title }}
          </h3>
        </div>

        <div
          v-if="cinemaName || cinemaLocation"
          class="pt-3 space-y-1"
        >
          <p
            v-if="cinemaName"
            class="text-xs font-bold leading-tight truncate"
          >
            {{ cinemaName }}
          </p>
          <p
            v-if="cinemaLocation"
            class="text-[11px] leading-tight truncate"
            :style="{ color: `${mood.stubInk}B0` }"
          >
            {{ cinemaLocation }}
          </p>
        </div>
      </div>
    </div>

    <div class="relative h-6 flex items-center">
      <span
        class="absolute -left-3 w-6 h-6 rounded-full"
        :style="{ backgroundColor: notchBg }"
        aria-hidden="true"
      />
      <div
        class="w-full mx-5 border-t-2 border-dashed"
        :style="{ borderColor: `${mood.stubInk}33` }"
      />
      <span
        class="absolute -right-3 w-6 h-6 rounded-full"
        :style="{ backgroundColor: notchBg }"
        aria-hidden="true"
      />
    </div>

    <div class="px-5 pt-1 pb-4 flex items-end justify-between gap-4">
      <div class="min-w-0">
        <p
          class="font-mono-archival text-[10px] tracking-[0.12em] uppercase"
          :style="{ color: `${mood.stubInk}88` }"
        >
          DATE WATCHED
        </p>
        <p
          class="font-mono-archival text-xs font-medium tracking-[0.06em] mt-0.5"
        >
          {{ formattedDate }}
        </p>
      </div>

      <div v-if="occasion" class="min-w-0 text-right">
        <p
          class="font-mono-archival text-[10px] tracking-[0.12em] uppercase"
          :style="{ color: `${mood.stubInk}88` }"
        >
          OCCASION
        </p>
        <p class="text-xs font-bold truncate mt-0.5">{{ occasion }}</p>
      </div>
    </div>

    <div
      class="px-5 py-2 border-t flex items-center justify-between text-[10px] font-mono-archival tracking-[0.12em]"
      :style="{
        borderColor: `${mood.stubInk}1A`,
        color: `${mood.stubInk}7A`,
      }"
    >
      <span class="font-extrabold italic tracking-[-0.02em]">
        LOBBY<span :style="{ color: '#FD3C15' }">.</span>
      </span>
      <span class="font-bold" :style="{ color: mood.bandColor }">
        SAW IT? SAVE IT.
      </span>
    </div>
  </div>
</template>
