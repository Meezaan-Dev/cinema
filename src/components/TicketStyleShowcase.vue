<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronRight, Palette, RefreshCw, Ticket } from 'lucide-vue-next'

import {
  TICKET_TEMPLATES,
  type MovieSummary,
  type TicketTemplate,
} from '@/types'
import { fetchDiscoverCollection, getTmdbImageUrl } from '@/lib/tmdb'
import { deriveMovieMood } from '@/lib/movieMood'
import { getTodayIsoDate } from '@/lib/formatDate'
import CollectibleTicket from './tickets/CollectibleTicket.vue'
import ArtworkImage from './ArtworkImage.vue'

const props = withDefaults(
  defineProps<{
    heading?: string
    subheading?: string
    ctaLabel: string
    ctaDisabled?: boolean
  }>(),
  {
    heading: 'Preview the four stubs',
    subheading:
      'Tap a style to see how any real film transforms into a collectible ticket.',
    ctaDisabled: false,
  },
)

const emit = defineEmits<{
  (e: 'cta'): void
}>()

const selectedTemplate = ref<TicketTemplate>('classic_stub')
const movies = ref<MovieSummary[]>([])
const movieIndex = ref(0)
const loading = ref(true)
let cancelled = false

onMounted(() => {
  fetchDiscoverCollection('trending', 1)
    .then((res) => {
      if (cancelled) return
      const withArt = (res.results || [])
        .filter((m) => m.posterPath)
        .slice(0, 6)
      movies.value =
        withArt.length > 0 ? withArt : (res.results || []).slice(0, 6)
    })
    .catch(() => {
      // Keep showcase graceful if TMDB is temporarily unavailable
    })
    .finally(() => {
      if (!cancelled) loading.value = false
    })
})

onBeforeUnmount(() => {
  cancelled = true
})

const activeMovie = computed(() =>
  movies.value.length > 0
    ? movies.value[movieIndex.value % movies.value.length]
    : null,
)
const mood = computed(() => deriveMovieMood(activeMovie.value))
const backdropUrl = computed(() =>
  getTmdbImageUrl(activeMovie.value?.backdropPath, 'w780'),
)
const posterUrl = computed(() =>
  getTmdbImageUrl(activeMovie.value?.posterPath, 'w500'),
)
const todayIso = getTodayIsoDate()
const activeMeta = computed(
  () =>
    TICKET_TEMPLATES.find((t) => t.id === selectedTemplate.value) ||
    TICKET_TEMPLATES[0],
)

function handleCycleMovie() {
  if (movies.value.length <= 1) return
  movieIndex.value = (movieIndex.value + 1) % movies.value.length
}
</script>

<template>
  <section class="space-y-5">
    <div
      class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 px-1"
    >
      <div>
        <p
          class="font-mono-archival text-[11px] tracking-[0.16em] uppercase text-[#FD3C15]"
        >
          Live Preview
        </p>
        <h2
          class="font-display font-extrabold text-3xl sm:text-4xl text-[#F8F7F4] leading-tight mt-0.5"
        >
          {{ props.heading }}
        </h2>
        <p class="text-sm text-[#C2BAB0] mt-1">{{ props.subheading }}</p>
      </div>

      <button
        v-if="movies.length > 1"
        type="button"
        class="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#1F1E1C] border border-[#36332F] hover:border-[#FD3C15] text-xs font-semibold text-[#F8F7F4] transition-colors cursor-pointer whitespace-nowrap w-fit shrink-0"
        @click="handleCycleMovie"
      >
        <RefreshCw class="w-3.5 h-3.5 text-[#FD3C15]" />
        Try another film
      </button>
    </div>

    <div
      class="grid grid-cols-1 lg:grid-cols-[minmax(0,440px)_1fr] gap-5 lg:gap-7 items-center"
    >
      <div class="relative w-full max-w-[420px] lg:max-w-[440px] mx-auto">
        <div
          class="relative flex rounded-[24px] bg-[#121211] border border-[#36332F] shadow-[0_22px_54px_rgba(0,0,0,0.58)] overflow-hidden"
        >
          <div
            aria-hidden="true"
            class="relative w-5 sm:w-6 shrink-0 bg-[#121211] border-r border-[#36332F] flex flex-col items-center justify-between py-9 z-20"
          >
            <div
              class="w-2.5 h-2.5 rounded-full bg-[#292724] border border-[#4A4640] shadow-inner"
            />
            <div
              class="absolute inset-y-3 left-1/2 -translate-x-1/2 w-[1.5px] pouch-stitch opacity-80"
            />
            <div
              class="w-2.5 h-2.5 rounded-full bg-[#292724] border border-[#4A4640] shadow-inner"
            />
          </div>

          <div
            class="relative flex-1 min-w-0 h-[440px] sm:h-[472px] bg-[#1F1E1C] overflow-hidden"
          >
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

            <div class="relative z-10 h-full p-4 sm:p-5 flex flex-col">
              <div
                class="shrink-0 flex items-center justify-between gap-2 text-[11px] font-mono-archival text-[#C2BAB0]"
              >
                <span
                  class="inline-flex items-center gap-1.5 text-[#FD3C15] uppercase tracking-[0.12em]"
                >
                  <Ticket class="w-3.5 h-3.5" />
                  {{ activeMeta.name }}
                </span>
                <span class="inline-flex items-center gap-1 text-[#C2BAB0]">
                  <Palette class="w-3 h-3 text-[#FD3C15]" />
                  {{ mood.label }}
                </span>
              </div>

              <div
                class="flex-1 min-h-0 flex items-center justify-center py-2"
              >
                <div
                  v-if="loading"
                  class="w-full h-[270px] rounded-2xl bg-[#292724] animate-pulse"
                />
                <div
                  v-else
                  :class="
                    selectedTemplate === 'premiere'
                      ? 'w-[228px] sm:w-[254px] transition-all duration-200'
                      : 'w-full transition-all duration-200'
                  "
                >
                  <CollectibleTicket
                    :template="selectedTemplate"
                    :movie="activeMovie"
                    cinema-name="Your Local Cinema"
                    cinema-location="Screen 4"
                    :watched-at="todayIso"
                    viewing-format="IMAX"
                    occasion="Solo"
                    :notch-bg="mood.surfaceDeep"
                  />
                </div>
              </div>

              <p
                class="shrink-0 text-[11px] text-[#8E867D] text-center truncate"
              >
                {{
                  activeMovie
                    ? `Sample stub using “${activeMovie.title}”`
                    : 'Sample stub preview'
                }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            v-for="tpl in TICKET_TEMPLATES"
            :key="tpl.id"
            type="button"
            class="rounded-2xl border p-4 sm:p-5 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[104px] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
            :class="
              selectedTemplate === tpl.id
                ? 'bg-[#292724] border-[#FD3C15] shadow-[0_8px_24px_rgba(253,60,21,0.12)]'
                : 'bg-[#1F1E1C] border-[#36332F] hover:border-[#8E867D]'
            "
            @click="selectedTemplate = tpl.id"
          >
            <div class="flex items-center justify-between gap-2">
              <p
                class="font-display font-extrabold text-xl text-[#F8F7F4]"
              >
                {{ tpl.name }}
              </p>
              <span
                class="w-2.5 h-2.5 rounded-full shrink-0 transition-colors"
                :class="
                  selectedTemplate === tpl.id
                    ? 'bg-[#FD3C15]'
                    : 'bg-[#36332F]'
                "
                aria-hidden="true"
              />
            </div>
            <p class="text-xs text-[#C2BAB0] leading-relaxed mt-2">
              {{ tpl.tagline }}
            </p>
          </button>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-3 pt-1 px-1"
        >
          <p class="text-xs text-[#C2BAB0] leading-relaxed">
            Pick your style on every screening, and switch it anytime after
            saving.
          </p>
          <button
            type="button"
            :disabled="props.ctaDisabled"
            class="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-xs hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
            @click="emit('cta')"
          >
            {{ props.ctaLabel }}
            <ChevronRight class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
