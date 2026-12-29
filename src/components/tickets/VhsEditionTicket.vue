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
const posterUrl = computed(() =>
  getTmdbImageUrl(props.movie?.posterPath, 'w500'),
)
const backdropUrl = computed(() =>
  getTmdbImageUrl(props.movie?.backdropPath, 'w780'),
)
const formattedDate = computed(() =>
  formatWatchedDate(props.watchedAt, 'ticket'),
)
const useLobbyDefault = computed(
  () => mood.value.id === 'classic' || mood.value.id === 'scifi',
)
const bandBg = computed(() =>
  useLobbyDefault.value ? '#8B2332' : mood.value.bandColor,
)
const sleeveBg = computed(() =>
  useLobbyDefault.value ? '#171717' : mood.value.surfaceDeep,
)
const titleClass = computed(() =>
  getAdaptiveTicketTitleClass(title.value, 'vhs'),
)
const formatLabel = computed(() => props.viewingFormat || 'VHS')
const yearLabel = computed(() =>
  year.value ? `${year.value} TAPE` : 'COLLECTOR',
)
const stickerLabel = computed(() =>
  props.viewingFormat ? `${props.viewingFormat} Screening` : 'Big Screen',
)
const art = computed(() => posterUrl.value || backdropUrl.value)
</script>

<template>
  <div
    class="relative w-full overflow-hidden rounded-2xl select-none shadow-[0_20px_48px_rgba(0,0,0,0.52)] border-2 border-[#FD3C15]"
    :style="{ backgroundColor: sleeveBg }"
  >
    <div class="flex items-stretch">
      <div
        class="w-8 shrink-0 flex flex-col items-center justify-between py-4 border-r border-[#FFF4E8]/20"
        :style="{ backgroundColor: bandBg }"
      >
        <span
          class="font-mono-archival text-[9px] font-bold tracking-[0.2em] text-[#FFF4E8] whitespace-nowrap"
          :style="{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }"
        >
          {{ formatLabel }}
        </span>
        <span
          class="font-display font-extrabold text-[11px] tracking-[0.14em] text-[#FFF4E8] uppercase whitespace-nowrap max-h-[160px] overflow-hidden"
          :style="{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }"
        >
          {{ yearLabel }}
        </span>
        <div class="w-3.5 h-3.5 rounded-sm bg-[#FD3C15]" aria-hidden="true" />
      </div>

      <div class="flex-1 min-w-0 flex flex-col">
        <div
          class="px-3 sm:px-4 py-2 flex items-center justify-between gap-2"
          :style="{ backgroundColor: '#FD3C15', color: '#171717' }"
        >
          <span
            class="font-extrabold italic text-[12px] sm:text-[13px] tracking-[-0.02em] uppercase leading-none truncate"
          >
            LOBBY. TAPE
          </span>
          <span
            class="font-mono-archival text-[9px] sm:text-[10px] font-bold tracking-[0.06em] whitespace-nowrap shrink-0"
          >
            {{ formattedDate }}
          </span>
        </div>

        <div
          class="relative p-3 sm:p-4 pb-3 flex gap-3 sm:gap-3.5 items-stretch"
        >
          <div
            class="relative w-[86px] sm:w-[116px] shrink-0 aspect-[2/3] rounded-md overflow-hidden ring-2 ring-[#FFF4E8]/75 shadow-lg bg-[#121211]"
          >
            <ArtworkImage
              :src="art"
              :alt="title"
              :fallback-title="title"
              :accent-color="bandBg"
              :loading="forExport ? 'eager' : 'lazy'"
              class="w-full h-full object-cover"
            />
          </div>

          <div
            class="min-w-0 flex-1 flex flex-col justify-between py-0.5"
          >
            <div>
              <div
                class="inline-block px-2 py-0.5 -rotate-1 text-[9px] sm:text-[10px] font-display font-extrabold tracking-[0.08em] uppercase mb-1.5 sm:mb-2"
                :style="{ backgroundColor: '#FFF4E8', color: '#171717' }"
              >
                {{ stickerLabel }}
              </div>

              <h3
                class="font-display font-extrabold uppercase text-[#F8F7F4] break-words"
                :class="titleClass"
              >
                {{ title }}
              </h3>
            </div>

            <div
              v-if="cinemaName || cinemaLocation || occasion"
              class="pt-2 space-y-0.5"
            >
              <p
                v-if="cinemaName"
                class="text-xs font-bold text-[#FD3C15] truncate"
              >
                {{ cinemaName }}
              </p>
              <p
                v-if="cinemaLocation"
                class="text-[11px] text-[#C2BAB0] truncate"
              >
                {{ cinemaLocation }}
              </p>
              <p
                v-if="occasion"
                class="text-[11px] text-[#FFF4E8]/90 font-medium pt-0.5"
              >
                {{ occasion }}
              </p>
            </div>
          </div>
        </div>

        <div
          class="px-4 py-2.5 flex items-center justify-between gap-3 border-t border-[#FFF4E8]/15"
          :style="{ backgroundColor: bandBg }"
        >
          <div class="flex items-center gap-1" aria-hidden="true">
            <span class="w-5 h-1.5 bg-[#FD3C15]" />
            <span class="w-2.5 h-1.5 bg-[#FFF4E8]" />
            <span class="w-1.5 h-1.5 bg-[#FD3C15]/75" />
            <span class="w-4 h-1.5 bg-[#FFF4E8]/45" />
          </div>
          <span
            class="font-mono-archival text-[10px] tracking-[0.14em] text-[#FFF4E8] uppercase"
          >
            Collector Sleeve
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
