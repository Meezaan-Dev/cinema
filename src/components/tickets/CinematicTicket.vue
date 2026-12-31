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
const art = computed(() => backdropUrl.value || posterUrl.value)
const formattedDate = computed(() =>
  formatWatchedDate(props.watchedAt, 'short'),
)
const sprockets = Array.from({ length: 12 }, (_, i) => i)
const titleClass = computed(() =>
  getAdaptiveTicketTitleClass(title.value, 'cinematic'),
)
const footerMeta = computed(() =>
  [props.cinemaLocation, props.occasion].filter(Boolean).join(' · '),
)
</script>

<template>
  <div
    class="relative w-full overflow-hidden rounded-2xl select-none shadow-[0_22px_52px_rgba(0,0,0,0.58)]"
    :style="{ backgroundColor: mood.surfaceDeep }"
  >
    <div
      class="flex items-center justify-between px-4 py-2"
      :style="{ backgroundColor: '#101010' }"
      aria-hidden="true"
    >
      <span
        v-for="idx in sprockets"
        :key="idx"
        class="w-3 h-2 rounded-[2px]"
        :style="{ backgroundColor: 'rgba(255,244,232,0.18)' }"
      />
    </div>

    <div class="relative aspect-[16/10] w-full overflow-hidden">
      <ArtworkImage
        :src="art"
        :alt="title"
        :fallback-title="title"
        :accent-color="mood.bandColor"
        :loading="forExport ? 'eager' : 'lazy'"
        class="absolute inset-0 w-full h-full object-cover object-center"
      />

      <div class="absolute inset-0" :style="{ background: mood.scrimGradient }" />

      <div class="absolute inset-x-0 bottom-0 p-5 flex flex-col justify-end">
        <div
          class="flex items-center gap-2 text-[10px] font-mono-archival tracking-[0.14em] uppercase mb-1"
        >
          <span v-if="viewingFormat" :style="{ color: mood.accentText }">
            {{ viewingFormat }}
          </span>
          <span
            v-if="viewingFormat && year"
            class="text-[#F8F7F4]/40"
            aria-hidden="true"
          >·</span>
          <span v-if="year" class="text-[#F8F7F4]/75">{{ year }}</span>
        </div>
        <h3
          class="font-display font-extrabold tracking-[-0.015em] text-[#F8F7F4] break-words"
          :class="titleClass"
          :style="{ textWrap: 'balance' }"
        >
          {{ title }}
        </h3>
      </div>
    </div>

    <div
      class="px-5 py-3.5 flex items-center justify-between gap-4 border-t"
      :style="{
        backgroundColor: mood.surfaceMid,
        borderColor: `${mood.accent}33`,
      }"
    >
      <div v-if="cinemaName || cinemaLocation || occasion" class="min-w-0">
        <p
          v-if="cinemaName"
          class="text-xs font-bold text-[#F8F7F4] truncate"
        >
          {{ cinemaName }}
        </p>
        <p
          v-if="footerMeta"
          class="text-[11px] text-[#C2BAB0] truncate"
          :class="cinemaName ? 'mt-0.5' : ''"
        >
          {{ footerMeta }}
        </p>
      </div>
      <div v-else />

      <div class="text-right shrink-0">
        <p
          class="font-mono-archival text-[11px] font-medium tracking-[0.06em]"
          :style="{ color: mood.accentText }"
        >
          {{ formattedDate }}
        </p>
      </div>
    </div>

    <div
      class="flex items-center justify-between px-4 py-2"
      :style="{ backgroundColor: '#101010' }"
      aria-hidden="true"
    >
      <span
        v-for="idx in sprockets"
        :key="idx"
        class="w-3 h-2 rounded-[2px]"
        :style="{ backgroundColor: 'rgba(255,244,232,0.18)' }"
      />
    </div>
  </div>
</template>
