<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight, Sparkles, Ticket } from 'lucide-vue-next'

import type { CinemaMemory, MovieDetail } from '@/types'
import type { RewatchInfo } from '@/lib/rewatch'
import { formatWatchedDate } from '@/lib/formatDate'
import { getTmdbImageUrl } from '@/lib/tmdb'
import { deriveMovieMood } from '@/lib/movieMood'
import { getAdaptiveTicketTitleClass } from '@/lib/ticketTitle'
import CollectibleTicket from './tickets/CollectibleTicket.vue'
import ArtworkImage from './ArtworkImage.vue'

const props = withDefaults(
  defineProps<{
    memory: CinemaMemory
    movie: MovieDetail | null
    rewatchInfo?: RewatchInfo | null
    slotLabel: string
    totalCount: number
    isTop: boolean
    hintAction?: string
    showSwipeHint?: boolean
  }>(),
  {
    rewatchInfo: null,
    hintAction: 'Tap sleeve to open',
    showSwipeHint: true,
  },
)

const mood = computed(() => deriveMovieMood(props.movie))
const backdropUrl = computed(() =>
  getTmdbImageUrl(props.movie?.backdropPath, 'w780'),
)
const posterUrl = computed(() =>
  getTmdbImageUrl(props.movie?.posterPath, 'w500'),
)
const title = computed(
  () => props.movie?.title || `Film #${props.memory.tmdbMovieId}`,
)
</script>

<template>
  <div class="relative h-full bg-[#1F1E1C] overflow-hidden">
    <div
      v-if="backdropUrl || posterUrl"
      class="absolute inset-0 overflow-hidden pointer-events-none"
    >
      <ArtworkImage
        :src="backdropUrl || posterUrl"
        alt=""
        class="w-full h-full object-cover opacity-20 scale-105"
      />
      <div
        class="absolute inset-0 bg-gradient-to-b from-[#171717]/60 via-[#1F1E1C]/86 to-[#121211]/98"
      />
    </div>

    <div
      aria-hidden="true"
      class="absolute inset-0 pouch-sleeve-sheen pointer-events-none z-20"
    />

    <div
      aria-hidden="true"
      class="absolute inset-2 rounded-[16px] border border-[#FFF4E8]/8 pointer-events-none z-20"
    />

    <div class="relative z-10 h-full p-5 sm:p-6 flex flex-col">
      <div
        class="shrink-0 flex items-center justify-between gap-2 text-[11px] font-mono-archival text-[#C2BAB0] min-h-[18px]"
      >
        <span
          class="inline-flex items-center gap-1.5 text-[#FD3C15] uppercase tracking-[0.12em]"
        >
          <Ticket class="w-3.5 h-3.5" />
          {{ slotLabel }}
        </span>
        <span
          v-if="isTop && showSwipeHint && totalCount > 1"
          class="inline-flex items-center text-[#C2BAB0]/85 animate-swipe-nudge"
          role="img"
          aria-label="Swipe left or right"
        >
          <svg
            width="24"
            height="18"
            viewBox="0 0 24 18"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M5.5 3.5L3 5.5L5.5 7.5M18.5 3.5L21 5.5L18.5 7.5M3.6 5.5H8.5M15.5 5.5H20.4"
              stroke="#FD3C15"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.2 16.5V7.8C10.2 6.8 11 6 12 6C13 6 13.8 6.8 13.8 7.8V11.2L15.8 11.7C16.7 11.9 17.3 12.8 17.1 13.7L16.4 16.5"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.2 12.2L8.7 12.8C8 13.1 7.7 13.9 8.1 14.6L9.1 16.5"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span v-else aria-hidden="true" />
      </div>

      <div class="flex-1 min-h-0 flex items-center justify-center py-3">
        <div
          class="pointer-events-none"
          :class="
            memory.ticketTemplate === 'premiere'
              ? 'w-[240px] sm:w-[272px]'
              : 'w-full'
          "
        >
          <CollectibleTicket
            :template="memory.ticketTemplate"
            :movie="movie"
            :fallback-movie-id="memory.tmdbMovieId"
            :cinema-name="memory.cinemaName"
            :cinema-location="memory.cinemaLocation"
            :watched-at="memory.watchedAt"
            :viewing-format="memory.viewingFormat"
            :occasion="memory.occasion"
            :notch-bg="mood.surfaceDeep"
          />
        </div>
      </div>

      <div
        class="shrink-0 h-[112px] sm:h-[120px] flex flex-col justify-between"
      >
        <div class="space-y-1 min-w-0">
          <h2
            class="font-display font-extrabold text-[#F8F7F4] break-words"
            :class="getAdaptiveTicketTitleClass(title, 'sleeve')"
            :style="{ textWrap: 'balance' }"
          >
            {{ title }}
          </h2>
          <p class="text-xs text-[#C2BAB0] truncate">
            {{
              [memory.cinemaName, memory.cinemaLocation, memory.occasion]
                .filter(Boolean)
                .join(' · ')
            }}
          </p>
          <p
            v-if="rewatchInfo?.isLatestRewatch"
            class="inline-flex items-center gap-1 text-[11px] font-medium italic text-[#FFF4E8]/92 truncate max-w-full"
          >
            <Sparkles class="w-3 h-3 text-[#FD3C15] shrink-0" />
            <span class="truncate">First time was so nice</span>
          </p>
          <p
            v-else-if="memory.personalNote"
            class="text-xs text-[#F8F7F4]/76 italic truncate"
          >
            &ldquo;{{ memory.personalNote }}&rdquo;
          </p>
        </div>

        <div class="pt-1 flex items-center justify-between gap-3">
          <span
            v-if="isTop"
            class="text-[11px] font-semibold text-[#FD3C15] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform whitespace-nowrap"
          >
            {{ hintAction }}
            <ChevronRight class="w-3.5 h-3.5" />
          </span>
          <span v-else aria-hidden="true">&nbsp;</span>
          <span
            class="font-mono-archival text-[12px] sm:text-[13px] font-semibold text-[#FFF4E8] tracking-[0.03em] tabular-nums whitespace-nowrap shrink-0"
          >
            {{ formatWatchedDate(memory.watchedAt, 'short') }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
