<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  Palette,
  Search,
  Star,
  X,
} from 'lucide-vue-next'

import {
  MAX_FAVORITE_THEATRES,
  OCCASIONS,
  TICKET_TEMPLATES,
  VIEWING_FORMATS,
  type CinemaMemory,
  type CinemaMemoryInput,
  type FavoriteTheatre,
  type MovieDetail,
  type MovieSummary,
  type Occasion,
  type TicketTemplate,
  type ViewingFormat,
} from '@/types'
import {
  fetchMovieDetail,
  getReleaseYear,
  getTmdbImageUrl,
  searchMovies,
  seedMovieDetailCache,
  TmdbApiError,
} from '@/lib/tmdb'
import { getTodayIsoDate } from '@/lib/formatDate'
import { deriveMovieMood } from '@/lib/movieMood'
import { getFriendlyFirestoreError } from '@/lib/firebase'
import ArtworkImage from './ArtworkImage.vue'
import TmdbNotice from './TmdbNotice.vue'
import CollectibleTicket from './tickets/CollectibleTicket.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    initialMovie?: MovieDetail | MovieSummary | null
    editingMemory?: CinemaMemory | null
    defaultTemplate?: TicketTemplate
    favoriteTheatres?: FavoriteTheatre[]
    saveFavoriteTheatre?: (
      theatre: FavoriteTheatre,
    ) => Promise<'added' | 'exists' | 'full'>
    close: () => void
    saveCreate: (input: CinemaMemoryInput) => Promise<void>
    saveEdit: (
      memoryId: string,
      updates: Partial<Omit<CinemaMemoryInput, 'tmdbMovieId'>>,
    ) => Promise<void>
  }>(),
  {
    initialMovie: null,
    editingMemory: null,
    defaultTemplate: 'classic_stub',
    favoriteTheatres: () => [],
    saveFavoriteTheatre: undefined,
  },
)

type Step = 'movie' | 'details' | 'ticket'

function getTheatreKey(cinemaName: string, cinemaLocation: string): string {
  return `${cinemaName.trim().toLowerCase()}|${cinemaLocation.trim().toLowerCase()}`
}

const isEditing = computed(() => Boolean(props.editingMemory))

const step = ref<Step>('movie')
const selectedMovie = ref<MovieDetail | MovieSummary | null>(null)

const query = ref('')
const results = ref<MovieSummary[]>([])
const searching = ref(false)
const searchError = ref<{ code: string; message: string } | null>(null)

const cinemaName = ref('')
const cinemaLocation = ref('')
const watchedAt = ref(getTodayIsoDate())
const viewingFormat = ref<ViewingFormat>('')
const occasion = ref<Occasion>('')
const personalNote = ref('')

const ticketTemplate = ref<TicketTemplate>(props.defaultTemplate)

const formError = ref<string | null>(null)
const saving = ref(false)
const savingFav = ref(false)
const favFeedback = ref<{ kind: 'saved' | 'error'; text: string } | null>(
  null,
)

let selectionToken = 0

watch(
  () => [
    props.open,
    props.editingMemory,
    props.initialMovie,
    props.defaultTemplate,
  ] as const,
  ([open, editingMemory, initialMovie, defaultTemplate], _prev, onCleanup) => {
    if (!open) return
    let cancelled = false
    onCleanup(() => {
      cancelled = true
    })
    const token = ++selectionToken

    formError.value = null
    saving.value = false
    savingFav.value = false
    favFeedback.value = null
    query.value = ''
    results.value = []
    searchError.value = null
    searching.value = false

    if (editingMemory) {
      step.value = 'details'
      cinemaName.value = editingMemory.cinemaName
      cinemaLocation.value = editingMemory.cinemaLocation || ''
      watchedAt.value = editingMemory.watchedAt
      viewingFormat.value = editingMemory.viewingFormat || ''
      occasion.value = editingMemory.occasion || ''
      personalNote.value = editingMemory.personalNote || ''
      ticketTemplate.value = editingMemory.ticketTemplate
      selectedMovie.value = initialMovie || null
      if (!initialMovie && editingMemory.tmdbMovieId > 0) {
        fetchMovieDetail(editingMemory.tmdbMovieId)
          .then((d) => {
            if (cancelled || token !== selectionToken) return
            seedMovieDetailCache(d)
            selectedMovie.value = d
          })
          .catch(() => {})
      }
      return
    }

    cinemaName.value = ''
    cinemaLocation.value = ''
    watchedAt.value = getTodayIsoDate()
    viewingFormat.value = ''
    occasion.value = ''
    personalNote.value = ''
    ticketTemplate.value = defaultTemplate

    if (initialMovie) {
      selectedMovie.value = initialMovie
      step.value = 'details'
      if (!('genres' in initialMovie)) {
        fetchMovieDetail(initialMovie.id)
          .then((d) => {
            if (cancelled || token !== selectionToken) return
            seedMovieDetailCache(d)
            selectedMovie.value = d
          })
          .catch(() => {})
      }
    } else {
      selectedMovie.value = null
      step.value = 'movie'
    }
  },
  { immediate: true },
)

let searchTimer: number | null = null
let searchController: AbortController | null = null

watch(
  () => [props.open, step.value, query.value] as const,
  ([open, currentStep, value], _prev, onCleanup) => {
    if (searchTimer !== null) {
      window.clearTimeout(searchTimer)
      searchTimer = null
    }
    searchController?.abort()
    searchController = null

    if (!open || currentStep !== 'movie') return
    const trimmed = value.trim()
    if (trimmed.length < 2) {
      results.value = []
      searchError.value = null
      searching.value = false
      return
    }

    const controller = new AbortController()
    searchController = controller
    searchError.value = null
    searching.value = true
    let cancelled = false
    onCleanup(() => {
      cancelled = true
      controller.abort()
    })
    searchTimer = window.setTimeout(async () => {
      try {
        const res = await searchMovies(trimmed, 1, controller.signal)
        if (controller.signal.aborted || cancelled) return
        results.value = res.results
      } catch (error) {
        if (
          (error as Error).name === 'AbortError' ||
          controller.signal.aborted ||
          cancelled
        ) {
          return
        }
        if (error instanceof TmdbApiError) {
          searchError.value = { code: error.code, message: error.message }
        } else {
          searchError.value = {
            code: 'TMDB_ERROR',
            message: 'Search failed. Please try again.',
          }
        }
      } finally {
        if (!controller.signal.aborted && !cancelled) {
          searching.value = false
        }
      }
    }, 300)
  },
)

onBeforeUnmount(() => {
  if (searchTimer !== null) window.clearTimeout(searchTimer)
  searchController?.abort()
})

const currentTheatreKey = computed(() =>
  getTheatreKey(cinemaName.value, cinemaLocation.value),
)

const isCurrentFavorite = computed(() => {
  if (!cinemaName.value.trim()) return false
  return props.favoriteTheatres.some(
    (t) => getTheatreKey(t.cinemaName, t.cinemaLocation) === currentTheatreKey.value,
  )
})

const matchingSavedBranches = computed(() => {
  const cleanName = cinemaName.value.trim().toLowerCase()
  if (!cleanName) return []
  const currentLoc = cinemaLocation.value.trim().toLowerCase()
  return props.favoriteTheatres.filter(
    (t) =>
      t.cinemaName.trim().toLowerCase() === cleanName &&
      t.cinemaLocation.trim().length > 0 &&
      t.cinemaLocation.trim().toLowerCase() !== currentLoc,
  )
})

const activeMood = computed(() => deriveMovieMood(selectedMovie.value))
const selectedPoster = computed(() =>
  getTmdbImageUrl(selectedMovie.value?.posterPath, 'w342'),
)
const noteRemaining = computed(() => 600 - personalNote.value.length)

function handleChooseMovie(movie: MovieSummary) {
  selectedMovie.value = movie
  step.value = 'details'
  fetchMovieDetail(movie.id)
    .then((detail) => {
      seedMovieDetailCache(detail)
      if (selectedMovie.value?.id === detail.id) {
        selectedMovie.value = detail
      }
    })
    .catch(() => {})
}

function validateDetails(): boolean {
  if (!cinemaName.value.trim()) {
    formError.value = 'Please enter the cinema name.'
    return false
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(watchedAt.value)) {
    formError.value = 'Please pick a valid date watched.'
    return false
  }
  formError.value = null
  return true
}

function handleContinueToTicket() {
  if (validateDetails()) {
    step.value = 'ticket'
  }
}

async function handleSave() {
  if (!validateDetails()) {
    step.value = 'details'
    return
  }
  if (!isEditing.value && !selectedMovie.value) {
    step.value = 'movie'
    return
  }

  saving.value = true
  formError.value = null
  try {
    if (isEditing.value && props.editingMemory) {
      await props.saveEdit(props.editingMemory.id, {
        cinemaName: cinemaName.value.trim(),
        cinemaLocation: cinemaLocation.value.trim(),
        watchedAt: watchedAt.value,
        viewingFormat: viewingFormat.value,
        occasion: occasion.value,
        personalNote: personalNote.value.trim(),
        ticketTemplate: ticketTemplate.value,
      })
    } else if (selectedMovie.value) {
      await props.saveCreate({
        tmdbMovieId: selectedMovie.value.id,
        cinemaName: cinemaName.value.trim(),
        cinemaLocation: cinemaLocation.value.trim(),
        watchedAt: watchedAt.value,
        viewingFormat: viewingFormat.value,
        occasion: occasion.value,
        personalNote: personalNote.value.trim(),
        ticketTemplate: ticketTemplate.value,
      })
    }
    props.close()
  } catch (error) {
    formError.value = getFriendlyFirestoreError(
      error,
      'Could not save your memory. Please try again.',
    )
  } finally {
    saving.value = false
  }
}

function handleSelectFavorite(theatre: FavoriteTheatre) {
  cinemaName.value = theatre.cinemaName
  cinemaLocation.value = theatre.cinemaLocation
  formError.value = null
  favFeedback.value = null
}

async function handleSaveAsFavorite() {
  if (!props.saveFavoriteTheatre) return
  const cleanName = cinemaName.value.trim().slice(0, 100)
  const cleanLocation = cinemaLocation.value.trim().slice(0, 100)
  if (!cleanName) return

  savingFav.value = true
  favFeedback.value = null
  try {
    const result = await props.saveFavoriteTheatre({
      cinemaName: cleanName,
      cinemaLocation: cleanLocation,
    })
    if (result === 'added') {
      favFeedback.value = { kind: 'saved', text: 'Saved to favourites' }
    } else if (result === 'full') {
      favFeedback.value = {
        kind: 'error',
        text: `You already have ${MAX_FAVORITE_THEATRES} favourites. Manage them in Profile.`,
      }
    }
  } catch (err) {
    favFeedback.value = {
      kind: 'error',
      text: getFriendlyFirestoreError(err, 'Could not save favourite theatre.'),
    }
  } finally {
    savingFav.value = false
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
    role="dialog"
    aria-modal="true"
    :aria-label="isEditing ? 'Edit saved film' : 'Saw it? Save it.'"
    @click="close"
  >
    <div
      class="relative w-full max-w-2xl h-[92dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#121211] border border-[#36332F] shadow-2xl overflow-hidden animate-sheet-up"
      @click.stop
    >
      <div class="sm:hidden pt-2.5 flex justify-center shrink-0">
        <div class="w-10 h-1 rounded-full bg-[#36332F]" />
      </div>

      <div
        class="px-5 sm:px-6 pt-3 pb-4 border-b border-[#36332F] flex items-center justify-between gap-4 shrink-0"
      >
        <div class="flex items-center gap-3 min-w-0">
          <button
            v-if="
              (step === 'details' && !isEditing && !initialMovie) ||
                step === 'ticket'
            "
            type="button"
            class="w-10 h-10 rounded-full bg-[#1F1E1C] border border-[#36332F] flex items-center justify-center text-[#F8F7F4] hover:bg-[#292724] transition-colors shrink-0 cursor-pointer"
            aria-label="Go back"
            @click="step = step === 'ticket' ? 'details' : 'movie'"
          >
            <ArrowLeft class="w-4 h-4" />
          </button>
          <div class="min-w-0">
            <p
              class="font-mono-archival text-[10px] tracking-[0.14em] uppercase text-[#FD3C15]"
            >
              {{
                isEditing
                  ? step === 'details'
                    ? 'Edit Memory'
                    : 'Ticket Design'
                  : step === 'movie'
                    ? 'Step 1 of 3'
                    : step === 'details'
                      ? 'Step 2 of 3'
                      : 'Step 3 of 3'
              }}
            </p>
            <h2
              class="font-display font-extrabold text-2xl text-[#F8F7F4] leading-tight truncate"
            >
              {{
                step === 'movie'
                  ? 'Pick the movie'
                  : step === 'details'
                    ? 'Add the experience'
                    : 'Design your ticket'
              }}
            </h2>
          </div>
        </div>

        <button
          type="button"
          class="w-10 h-10 rounded-full bg-[#1F1E1C] border border-[#36332F] flex items-center justify-center text-[#C2BAB0] hover:text-[#F8F7F4] hover:bg-[#292724] transition-colors shrink-0 cursor-pointer"
          aria-label="Close"
          @click="close"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div
        v-if="!isEditing"
        class="grid grid-cols-3 gap-1.5 px-5 sm:px-6 pt-2.5 shrink-0"
        aria-hidden="true"
      >
        <div
          v-for="(s, idx) in ['movie', 'details', 'ticket'] as Step[]"
          :key="s"
          class="h-1 rounded-full transition-colors"
          :class="
            idx <= (step === 'movie' ? 0 : step === 'details' ? 1 : 2)
              ? 'bg-[#FD3C15]'
              : 'bg-[#36332F]'
          "
        />
      </div>

      <div
        class="flex-1 overflow-y-auto sheet-scroll p-4 sm:p-6 space-y-5"
      >
        <div v-if="step === 'movie'" class="space-y-4">
          <div class="relative">
            <Search
              class="w-4 h-4 text-[#8E867D] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              v-model="query"
              type="search"
              enterkeyhint="search"
              autocomplete="off"
              autofocus
              placeholder="Search by movie title…"
              class="w-full min-h-[48px] pl-11 pr-11 rounded-2xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15] transition-colors"
            />
            <button
              v-if="query"
              type="button"
              class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#C2BAB0] hover:text-[#F8F7F4] cursor-pointer"
              aria-label="Clear search"
              @click="query = ''"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <TmdbNotice
            v-if="!searching && searchError && query.trim().length >= 2"
            :code="searchError.code"
            :message="searchError.message"
            compact
          />

          <div v-if="searching" class="space-y-2.5 animate-pulse">
            <div
              v-for="i in 4"
              :key="i"
              class="h-20 rounded-2xl bg-[#1F1E1C]"
            />
          </div>

          <div
            v-if="query.trim().length < 2 && !searchError"
            class="rounded-2xl bg-[#1F1E1C]/60 border border-[#36332F] p-7 text-center"
          >
            <Search class="w-6 h-6 text-[#FD3C15] mx-auto mb-2.5" />
            <p class="text-sm font-semibold text-[#F8F7F4]">
              Search for the film you watched
            </p>
            <p class="text-xs text-[#C2BAB0] mt-1">
              Type a title above to pull its poster and details from TMDB.
            </p>
          </div>

          <div
            v-if="
              query.trim().length >= 2 &&
                !searching &&
                !searchError &&
                results.length === 0
            "
            class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-7 text-center"
          >
            <p class="text-sm font-semibold text-[#F8F7F4]">
              No movies found for &ldquo;{{ query.trim() }}&rdquo;
            </p>
            <p class="text-xs text-[#C2BAB0] mt-1">
              Try a different keyword or release title.
            </p>
          </div>

          <div v-if="!searching && results.length > 0" class="space-y-2">
            <button
              v-for="movie in results"
              :key="movie.id"
              type="button"
              class="w-full p-2.5 rounded-2xl bg-[#1F1E1C] border border-[#36332F] hover:border-[#FD3C15] flex items-center gap-3.5 text-left transition-colors cursor-pointer"
              @click="handleChooseMovie(movie)"
            >
              <div
                class="w-12 h-[72px] rounded-lg overflow-hidden shrink-0 bg-[#171717]"
              >
                <ArtworkImage
                  :src="getTmdbImageUrl(movie.posterPath, 'w185')"
                  :alt="movie.title"
                  :fallback-title="movie.title"
                  class="w-full h-full object-cover"
                />
              </div>
              <div class="min-w-0 flex-1">
                <p
                  class="text-sm font-bold text-[#F8F7F4] line-clamp-1"
                >
                  {{ movie.title }}
                </p>
                <p
                  class="font-mono-archival text-xs text-[#C2BAB0] mt-0.5 tabular-nums"
                >
                  {{ getReleaseYear(movie.releaseDate) || 'Release date unknown' }}
                </p>
              </div>
              <ArrowRight class="w-4 h-4 text-[#FD3C15] shrink-0 mr-1" />
            </button>
          </div>
        </div>

        <div v-if="step === 'details'" class="space-y-5">
          <div
            class="flex items-center gap-3.5 p-3 rounded-2xl bg-[#1F1E1C] border border-[#36332F]"
          >
            <div
              class="w-11 h-16 rounded-lg overflow-hidden shrink-0 bg-[#171717]"
            >
              <ArtworkImage
                :src="selectedPoster"
                :alt="selectedMovie?.title || 'Selected movie'"
                :fallback-title="
                  selectedMovie?.title ||
                    `Film #${editingMemory?.tmdbMovieId || ''}`
                "
                :accent-color="activeMood.bandColor"
                class="w-full h-full object-cover"
              />
            </div>
            <div class="min-w-0 flex-1">
              <p
                class="font-display font-extrabold text-xl text-[#F8F7F4] leading-tight truncate"
              >
                {{
                  selectedMovie?.title ||
                    (editingMemory ? `Film #${editingMemory.tmdbMovieId}` : '')
                }}
              </p>
              <p class="text-xs text-[#C2BAB0] mt-0.5">
                {{ getReleaseYear(selectedMovie?.releaseDate) || 'Cinema visit' }}
              </p>
            </div>
            <button
              v-if="!isEditing"
              type="button"
              class="min-h-[38px] px-3.5 rounded-full bg-[#292724] text-xs font-semibold text-[#F8F7F4] hover:bg-[#35322E] transition-colors shrink-0 cursor-pointer"
              @click="step = 'movie'"
            >
              Change
            </button>
          </div>

          <div v-if="favoriteTheatres.length > 0" class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span
                class="text-xs font-semibold text-[#F8F7F4] inline-flex items-center gap-1.5"
              >
                <Star class="w-3.5 h-3.5 text-[#FD3C15] fill-[#FD3C15]" />
                Favourite theatres
              </span>
              <span
                class="font-mono-archival text-[10px] text-[#8E867D] tabular-nums"
              >
                {{ favoriteTheatres.length }}/{{ MAX_FAVORITE_THEATRES }} · Tap to
                fill
              </span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="(fav, idx) in favoriteTheatres"
                :key="`${fav.cinemaName}-${fav.cinemaLocation}-${idx}`"
                type="button"
                class="min-h-[44px] px-3.5 py-1.5 rounded-xl border text-left active:scale-95 transition-all cursor-pointer flex items-center gap-2 max-w-full"
                :class="
                  getTheatreKey(fav.cinemaName, fav.cinemaLocation) ===
                    currentTheatreKey
                    ? 'bg-[#FD3C15] border-[#FD3C15] text-[#171717]'
                    : 'bg-[#1F1E1C] border-[#36332F] text-[#F8F7F4] hover:border-[#FD3C15]/60'
                "
                @click="handleSelectFavorite(fav)"
              >
                <MapPin
                  class="w-3.5 h-3.5 shrink-0"
                  :class="
                    getTheatreKey(fav.cinemaName, fav.cinemaLocation) ===
                      currentTheatreKey
                      ? 'text-[#171717]'
                      : 'text-[#FD3C15]'
                  "
                />
                <span class="min-w-0 leading-tight">
                  <span class="block text-xs font-bold truncate">
                    {{ fav.cinemaName }}
                  </span>
                  <span
                    v-if="fav.cinemaLocation"
                    class="block text-[10px] truncate"
                    :class="
                      getTheatreKey(fav.cinemaName, fav.cinemaLocation) ===
                        currentTheatreKey
                        ? 'text-[#171717]/80'
                        : 'text-[#C2BAB0]'
                    "
                  >
                    {{ fav.cinemaLocation }}
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[#F8F7F4]">
                Cinema name <span class="text-[#FD3C15]">*</span>
              </span>
              <input
                v-model="cinemaName"
                type="text"
                required
                enterkeyhint="next"
                maxlength="100"
                placeholder="e.g. Ster-Kinekor, Alamo, Odeon"
                class="w-full min-h-[46px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15] transition-colors"
                @input="
                  () => {
                    formError = null
                    favFeedback = null
                  }
                "
              />
            </label>
            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[#F8F7F4]">
                Date watched <span class="text-[#FD3C15]">*</span>
              </span>
              <input
                v-model="watchedAt"
                type="date"
                required
                class="w-full min-h-[46px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] font-mono-archival focus:outline-none focus:border-[#FD3C15] transition-colors [color-scheme:dark]"
                @input="formError = null"
              />
            </label>
          </div>

          <div class="space-y-2">
            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[#C2BAB0]">
                Branch or location
                <span class="font-normal text-[#8E867D]">(optional)</span>
              </span>
              <input
                v-model="cinemaLocation"
                type="text"
                enterkeyhint="next"
                maxlength="100"
                placeholder="e.g. V&A Waterfront, Leicester Square"
                class="w-full min-h-[46px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15] transition-colors"
                @input="favFeedback = null"
              />
            </label>

            <div
              v-if="matchingSavedBranches.length > 0"
              class="flex flex-wrap items-center gap-1.5 pt-0.5"
            >
              <span class="text-[11px] text-[#8E867D] mr-0.5">
                Saved branches:
              </span>
              <button
                v-for="(fav, idx) in matchingSavedBranches"
                :key="`${fav.cinemaLocation}-${idx}`"
                type="button"
                class="min-h-[34px] px-3 rounded-lg bg-[#292724] border border-[#36332F] text-[11px] font-semibold text-[#F8F7F4] hover:border-[#FD3C15] active:scale-95 transition-all cursor-pointer"
                @click="
                  () => {
                    cinemaLocation = fav.cinemaLocation
                    favFeedback = null
                  }
                "
              >
                {{ fav.cinemaLocation }}
              </button>
            </div>

            <div
              v-if="cinemaName.trim().length > 0 && saveFavoriteTheatre"
              class="flex flex-wrap items-center justify-between gap-2 pt-0.5"
            >
              <span
                v-if="isCurrentFavorite"
                class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#FD3C15]"
              >
                <Star class="w-3.5 h-3.5 fill-[#FD3C15]" />
                Saved in favourites
              </span>
              <button
                v-else-if="favoriteTheatres.length < MAX_FAVORITE_THEATRES"
                type="button"
                :disabled="savingFav"
                class="min-h-[38px] px-3 rounded-xl bg-[#1F1E1C] border border-[#36332F] hover:border-[#FD3C15]/60 text-[11px] font-semibold text-[#FD3C15] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                @click="handleSaveAsFavorite"
              >
                <Star class="w-3.5 h-3.5" />
                {{ savingFav ? 'Saving…' : 'Save as favourite' }}
              </button>
              <span v-else class="text-[11px] text-[#8E867D]">
                {{ MAX_FAVORITE_THEATRES }}/{{ MAX_FAVORITE_THEATRES }}
                favourites saved · manage in Profile
              </span>
              <span
                v-if="favFeedback"
                class="text-[11px] font-medium"
                :class="
                  favFeedback.kind === 'error'
                    ? 'text-[#FF9E9E]'
                    : 'text-[#FD3C15]'
                "
              >
                {{ favFeedback.text }}
              </span>
            </div>
          </div>

          <div class="space-y-2">
            <span class="text-xs font-semibold text-[#C2BAB0] block">
              Viewing format
              <span class="font-normal text-[#8E867D]">(optional)</span>
            </span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="fmt in VIEWING_FORMATS"
                :key="fmt"
                type="button"
                class="min-h-[42px] px-4 rounded-xl text-xs font-semibold active:scale-95 transition-all cursor-pointer"
                :class="
                  viewingFormat === fmt
                    ? 'bg-[#FD3C15] text-[#171717]'
                    : 'bg-[#1F1E1C] text-[#C2BAB0] border border-[#36332F] hover:text-[#F8F7F4]'
                "
                @click="viewingFormat = viewingFormat === fmt ? '' : fmt"
              >
                {{ fmt }}
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <span class="text-xs font-semibold text-[#C2BAB0] block">
              Occasion
              <span class="font-normal text-[#8E867D]">(optional)</span>
            </span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="occ in OCCASIONS"
                :key="occ"
                type="button"
                class="min-h-[42px] px-4 rounded-xl text-xs font-semibold active:scale-95 transition-all cursor-pointer"
                :class="
                  occasion === occ
                    ? 'bg-[#8B2332] text-[#F8F7F4]'
                    : 'bg-[#1F1E1C] text-[#C2BAB0] border border-[#36332F] hover:text-[#F8F7F4]'
                "
                @click="occasion = occasion === occ ? '' : occ"
              >
                {{ occ }}
              </button>
            </div>
          </div>

          <label class="block space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-[#C2BAB0]">
                Personal note
                <span class="font-normal text-[#8E867D]">(optional)</span>
              </span>
              <span
                class="font-mono-archival text-[11px] text-[#8E867D] tabular-nums"
              >
                {{ noteRemaining }} left
              </span>
            </div>
            <textarea
              v-model="personalNote"
              rows="3"
              maxlength="600"
              placeholder="Who you went with, the best scene, the feeling walking out…"
              class="w-full p-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15] transition-colors resize-none"
            />
          </label>

          <p v-if="formError" class="text-xs font-medium text-[#FF9E9E]">
            {{ formError }}
          </p>
        </div>

        <div v-if="step === 'ticket'" class="space-y-5">
          <div
            class="rounded-3xl bg-[#171717] border border-[#36332F] p-4 sm:p-7 flex flex-col items-center"
          >
            <div class="w-full max-w-[330px] sm:max-w-[390px]">
              <CollectibleTicket
                :template="ticketTemplate"
                :movie="selectedMovie"
                :fallback-movie-id="editingMemory?.tmdbMovieId"
                :cinema-name="cinemaName.trim() || 'Cinema'"
                :cinema-location="cinemaLocation.trim()"
                :watched-at="watchedAt"
                :viewing-format="viewingFormat"
                :occasion="occasion"
                notch-bg="#171717"
              />
            </div>
            <p
              class="mt-4 text-xs text-[#8E867D] flex items-center gap-1.5"
            >
              <Palette class="w-3.5 h-3.5 text-[#FD3C15]" />
              Mood palette:
              <span class="text-[#C2BAB0] font-medium">
                {{ activeMood.label }}
              </span>
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <button
              v-for="tpl in TICKET_TEMPLATES"
              :key="tpl.id"
              type="button"
              class="p-3.5 rounded-2xl border text-left transition-all cursor-pointer"
              :class="
                ticketTemplate === tpl.id
                  ? 'bg-[#292724] border-[#FD3C15]'
                  : 'bg-[#1F1E1C] border-[#36332F] hover:border-[#8E867D]'
              "
              @click="ticketTemplate = tpl.id"
            >
              <div class="flex items-center justify-between gap-2">
                <span
                  class="font-display font-extrabold text-lg text-[#F8F7F4] leading-tight"
                >
                  {{ tpl.name }}
                </span>
                <span
                  v-if="ticketTemplate === tpl.id"
                  class="w-5 h-5 rounded-full bg-[#FD3C15] text-[#171717] flex items-center justify-center shrink-0"
                >
                  <Check class="w-3 h-3 stroke-[3]" />
                </span>
              </div>
              <p class="text-[11px] text-[#C2BAB0] mt-1 leading-snug">
                {{ tpl.tagline }}
              </p>
            </button>
          </div>

          <p v-if="formError" class="text-xs font-medium text-[#FF9E9E]">
            {{ formError }}
          </p>
        </div>
      </div>

      <div
        v-if="step !== 'movie'"
        class="px-4 sm:px-6 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[#36332F] bg-[#121211] shrink-0 flex items-center gap-3"
      >
        <button
          v-if="step === 'details'"
          type="button"
          class="w-full min-h-[48px] px-6 py-3 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer"
          @click="handleContinueToTicket"
        >
          Design ticket
          <ArrowRight class="w-4 h-4" />
        </button>
        <button
          v-else
          type="button"
          :disabled="saving"
          class="w-full min-h-[48px] px-6 py-3 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
          @click="handleSave"
        >
          <Check class="w-4 h-4 stroke-[2.6]" />
          {{
            saving
              ? 'Saving…'
              : isEditing
                ? 'Save changes'
                : 'Save to The Collection'
          }}
        </button>
      </div>
    </div>
  </div>
</template>
