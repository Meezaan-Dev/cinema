<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ChevronRight, Plus, Search, X } from 'lucide-vue-next'

import type {
  DiscoverCategory,
  MovieDetail,
  MovieSummary,
  TmdbGenre,
} from '@/types'
import {
  fetchDiscoverCollection,
  fetchGenreMovies,
  fetchGenres,
  getReleaseYear,
  getTmdbImageUrl,
  searchMovies,
  TmdbApiError,
} from '@/lib/tmdb'
import ArtworkImage from './ArtworkImage.vue'
import TmdbNotice from './TmdbNotice.vue'
import MovieDetailSheet from './MovieDetailSheet.vue'
import PosterShelfCard from './PosterShelfCard.vue'
import { useLobbyActions } from '@/composables/useLobbyActions'

const VHS_BANNER = '/images/vhs-banner.jpg'
const MARQUEE_BG = '/images/marquee-bg.jpg'

const SHELVES: {
  id: DiscoverCategory
  title: string
  subtitle: string
}[] = [
  {
    id: 'trending',
    title: 'Trending Now',
    subtitle: 'What everyone is talking about this week',
  },
  {
    id: 'popular',
    title: 'Popular Picks',
    subtitle: 'Big-screen crowd favourites',
  },
  {
    id: 'rewind',
    title: 'The Rewind',
    subtitle: '90s video rental store nostalgia',
  },
  {
    id: 'hidden_gems',
    title: 'Top Rated Gems',
    subtitle: 'Quietly acclaimed standouts',
  },
  {
    id: 'upcoming',
    title: 'Coming Soon',
    subtitle: 'Upcoming releases headed to cinemas',
  },
]

const { auth, openAddMemory } = useLobbyActions()
const isAuthenticated = computed(() => Boolean(auth.user))

const searchQuery = ref('')
const searchResults = ref<MovieSummary[]>([])
const searching = ref(false)
const searchError = ref<{ code: string; message: string } | null>(null)

const genres = ref<TmdbGenre[]>([])
const selectedGenreId = ref<number | null>(null)
const genreMovies = ref<MovieSummary[]>([])
const loadingGenre = ref(false)

const shelves = ref<Partial<Record<DiscoverCategory, MovieSummary[]>>>({})
const loadingShelves = ref(false)
const discoverError = ref<{ code: string; message: string } | null>(null)

const detailMovie = ref<MovieSummary | null>(null)
let discoverRequestId = 0

async function loadDiscoverData() {
  if (!auth.user) return
  const requestId = ++discoverRequestId
  loadingShelves.value = true
  discoverError.value = null
  try {
    const [genreList, ...shelfResults] = await Promise.all([
      fetchGenres(),
      ...SHELVES.map((s) => fetchDiscoverCollection(s.id, 1)),
    ])
    if (requestId !== discoverRequestId || !auth.user) return
    genres.value = genreList
    const next: Partial<Record<DiscoverCategory, MovieSummary[]>> = {}
    SHELVES.forEach((s, idx) => {
      next[s.id] = shelfResults[idx]?.results || []
    })
    shelves.value = next
  } catch (error) {
    if (requestId !== discoverRequestId || !auth.user) return
    if (error instanceof TmdbApiError) {
      discoverError.value = { code: error.code, message: error.message }
    } else {
      discoverError.value = {
        code: 'TMDB_ERROR',
        message: 'Could not load Discover shelves right now.',
      }
    }
  } finally {
    if (requestId === discoverRequestId) {
      loadingShelves.value = false
    }
  }
}

let searchTimer: number | null = null
let searchController: AbortController | null = null

watch(searchQuery, (value) => {
  if (searchTimer !== null) {
    window.clearTimeout(searchTimer)
    searchTimer = null
  }
  searchController?.abort()
  searchController = null

  const trimmed = value.trim()
  if (!auth.user || trimmed.length < 2) {
    searchResults.value = []
    searchError.value = null
    searching.value = false
    return
  }

  const controller = new AbortController()
  searchController = controller
  searchError.value = null
  searching.value = true
  searchTimer = window.setTimeout(async () => {
    if (!auth.user) {
      searching.value = false
      return
    }
    try {
      const res = await searchMovies(trimmed, 1, controller.signal)
      if (controller.signal.aborted || !auth.user) return
      searchResults.value = res.results
    } catch (error) {
      if (
        (error as Error).name === 'AbortError' ||
        controller.signal.aborted ||
        !auth.user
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
      if (!controller.signal.aborted) {
        searching.value = false
      }
    }
  }, 300)
})

let genreController: AbortController | null = null

watch(selectedGenreId, (genreId) => {
  genreController?.abort()
  genreController = null
  if (!genreId || !auth.user) {
    genreMovies.value = []
    loadingGenre.value = false
    return
  }
  const controller = new AbortController()
  genreController = controller
  loadingGenre.value = true
  fetchGenreMovies(genreId, 1, controller.signal)
    .then((res) => {
      if (!controller.signal.aborted && auth.user) {
        genreMovies.value = res.results
      }
    })
    .catch((error) => {
      if ((error as Error).name === 'AbortError') return
      if (!controller.signal.aborted && auth.user) genreMovies.value = []
    })
    .finally(() => {
      if (!controller.signal.aborted) loadingGenre.value = false
    })
})

function resetDiscoverState() {
  discoverRequestId += 1
  if (searchTimer !== null) {
    window.clearTimeout(searchTimer)
    searchTimer = null
  }
  searchController?.abort()
  searchController = null
  genreController?.abort()
  genreController = null
  searchQuery.value = ''
  searchResults.value = []
  searching.value = false
  searchError.value = null
  genres.value = []
  selectedGenreId.value = null
  genreMovies.value = []
  loadingGenre.value = false
  shelves.value = {}
  loadingShelves.value = false
  discoverError.value = null
  detailMovie.value = null
}

watch(
  () => auth.user?.uid,
  (uid) => {
    if (!uid) {
      resetDiscoverState()
      return
    }
    void loadDiscoverData()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  discoverRequestId += 1
  if (searchTimer !== null) window.clearTimeout(searchTimer)
  searchController?.abort()
  genreController?.abort()
})

const featuredMovie = computed(
  () => shelves.value.trending?.[0] || shelves.value.popular?.[0] || null,
)
const featuredBackdrop = computed(() =>
  getTmdbImageUrl(featuredMovie.value?.backdropPath, 'w1280'),
)
const activeGenreName = computed(
  () => genres.value.find((g) => g.id === selectedGenreId.value)?.name,
)

function handleSelectForMemory(movie: MovieSummary) {
  openAddMemory(movie)
}

function handleDetailLog(movie: MovieSummary | MovieDetail) {
  detailMovie.value = null
  openAddMemory(movie)
}

function clearSearch() {
  searchQuery.value = ''
  searchError.value = null
}

function onSignIn() {
  void auth.signInWithGoogle()
}
</script>

<template>
  <div
    v-if="!isAuthenticated"
    class="py-10 sm:py-14 flex flex-col items-center text-center space-y-6 max-w-lg mx-auto"
  >
    <div
      class="relative w-full overflow-hidden rounded-[26px] border border-[#36332F] min-h-[220px] flex items-end"
    >
      <img
        :src="MARQUEE_BG"
        alt="Glowing cinema marquee at twilight"
        class="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        class="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/70 to-[#171717]/20"
        aria-hidden="true"
      />
      <div class="relative z-10 p-6 text-left space-y-1.5">
        <p
          class="font-mono-archival text-[11px] tracking-[0.16em] uppercase text-[#FD3C15]"
        >
          Saw it? Save it.
        </p>
        <h1
          class="font-display font-extrabold text-[38px] sm:text-[46px] leading-[0.96] text-[#F8F7F4]"
        >
          The Marquee
        </h1>
      </div>
    </div>

    <div class="space-y-2.5">
      <h2 class="font-display font-extrabold text-3xl text-[#F8F7F4]">
        Sign in to explore Discover
      </h2>
      <p class="text-sm text-[#C2BAB0] leading-relaxed">
        Search movies, browse trending shelves, and find your next big-screen
        watch. Sign in with Google to open The Marquee.
      </p>
    </div>

    <p v-if="auth.authError" class="text-sm text-[#FF9E9E] font-medium">
      {{ auth.authError }}
    </p>

    <button
      type="button"
      :disabled="auth.signingIn"
      class="min-h-[48px] px-7 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm hover:bg-[#FF5836] transition-colors cursor-pointer disabled:opacity-60"
      @click="onSignIn"
    >
      {{ auth.signingIn ? 'Signing in…' : 'Sign in with Google' }}
    </button>
  </div>

  <div v-else class="space-y-8 pb-8">
    <div class="space-y-5">
      <div class="flex items-end justify-between gap-4 pt-1">
        <div class="space-y-1.5">
          <p
            class="font-mono-archival text-[11px] tracking-[0.16em] uppercase text-[#FD3C15]"
          >
            Saw it? Save it.
          </p>
          <h1
            class="font-display font-extrabold text-[38px] sm:text-[46px] leading-[0.96] text-[#F8F7F4]"
          >
            The Marquee
          </h1>
        </div>
      </div>

      <div class="relative">
        <Search
          class="w-4 h-4 text-[#8E867D] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          v-model="searchQuery"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          placeholder="Search movies to browse or log…"
          class="w-full min-h-[50px] pl-11 pr-11 rounded-2xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15] transition-colors"
          @input="searchError = null"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[#C2BAB0] hover:text-[#F8F7F4] cursor-pointer"
          aria-label="Clear search"
          @click="clearSearch"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </div>

    <section v-if="searchQuery.trim().length >= 2" class="space-y-4">
      <div class="flex items-center justify-between px-1">
        <h2 class="font-display font-extrabold text-2xl text-[#F8F7F4]">
          Search Results
        </h2>
        <span
          v-if="!searching && !searchError"
          class="font-mono-archival text-xs text-[#8E867D] tabular-nums"
        >
          {{ searchResults.length }} shown
        </span>
      </div>

      <div
        v-if="searching"
        class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 animate-pulse"
      >
        <div
          v-for="i in 5"
          :key="i"
          class="aspect-[2/3] rounded-2xl bg-[#1F1E1C]"
        />
      </div>

      <TmdbNotice
        v-if="!searching && searchError"
        :code="searchError.code"
        :message="searchError.message"
        compact
      />

      <div
        v-if="
          !searching && !searchError && searchResults.length === 0
        "
        class="rounded-3xl bg-[#1F1E1C] border border-[#36332F] p-8 text-center"
      >
        <p class="text-sm font-semibold text-[#F8F7F4]">
          No movies matched &ldquo;{{ searchQuery.trim() }}&rdquo;
        </p>
        <p class="text-xs text-[#C2BAB0] mt-1">
          Try checking the spelling or searching a shorter title.
        </p>
      </div>

      <div
        v-if="
          !searching && !searchError && searchResults.length > 0
        "
        class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4"
      >
        <PosterShelfCard
          v-for="movie in searchResults"
          :key="movie.id"
          :movie="movie"
          @open-detail="detailMovie = movie"
          @quick-add="handleSelectForMemory(movie)"
        />
      </div>
    </section>

    <template v-if="searchQuery.trim().length < 2">
      <div v-if="discoverError && !loadingShelves" class="space-y-5">
        <div
          class="relative overflow-hidden rounded-[28px] border border-[#36332F] h-56 sm:h-64"
        >
          <img
            :src="MARQUEE_BG"
            alt="Glowing cinema marquee at twilight"
            class="w-full h-full object-cover object-center"
          />
          <div
            class="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/60 to-transparent"
          />
          <div class="absolute inset-x-0 bottom-0 p-6">
            <p class="font-display font-extrabold text-3xl text-[#F8F7F4]">
              Now Showing Soon
            </p>
            <p class="text-sm text-[#C2BAB0] mt-1">
              Live cinema shelves activate once TMDB credentials are added.
            </p>
          </div>
        </div>
        <TmdbNotice
          :code="discoverError.code"
          :message="discoverError.message"
          :on-retry="loadDiscoverData"
        />
      </div>

      <div v-if="loadingShelves" class="space-y-8 animate-pulse">
        <div
          class="h-[280px] sm:h-[340px] rounded-[28px] bg-[#1F1E1C]"
        />
        <div class="space-y-3">
          <div class="h-6 w-44 rounded-lg bg-[#1F1E1C]" />
          <div class="flex gap-4 overflow-hidden">
            <div
              v-for="i in 5"
              :key="i"
              class="shrink-0 w-[145px] sm:w-[165px] aspect-[2/3] rounded-2xl bg-[#1F1E1C]"
            />
          </div>
        </div>
      </div>

      <template v-if="!loadingShelves && !discoverError">
        <section
          v-if="featuredMovie"
          class="relative overflow-hidden rounded-[26px] border border-[#36332F] bg-[#121211] min-h-[290px] sm:min-h-0 sm:aspect-[16/9] flex items-end"
        >
          <ArtworkImage
            v-if="featuredBackdrop"
            :src="featuredBackdrop"
            :alt="featuredMovie.title"
            :fallback-title="featuredMovie.title"
            loading="eager"
            class="absolute inset-0 w-full h-full object-cover sm:object-contain object-center"
          />
          <template v-else>
            <ArtworkImage
              :src="getTmdbImageUrl(featuredMovie.posterPath, 'w780')"
              alt=""
              loading="eager"
              class="absolute inset-0 w-full h-full object-cover blur-2xl opacity-35 scale-110"
            />
            <ArtworkImage
              :src="getTmdbImageUrl(featuredMovie.posterPath, 'w780')"
              :alt="featuredMovie.title"
              :fallback-title="featuredMovie.title"
              loading="eager"
              class="absolute inset-y-4 right-6 hidden sm:block h-[calc(100%-2rem)] w-auto object-contain rounded-xl shadow-2xl"
            />
          </template>
          <div
            class="absolute inset-0 bg-[#0D0C0B]/55"
            aria-hidden="true"
          />
          <div
            class="absolute inset-0 bg-gradient-to-t from-[#121211] via-[#121211]/78 to-[#121211]/35"
            aria-hidden="true"
          />
          <div
            class="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#0D0C0B]/95 via-[#0D0C0B]/70 to-transparent"
            aria-hidden="true"
          />

          <div
            class="relative z-10 p-5 sm:p-8 lg:p-10 max-w-xl space-y-2.5 sm:space-y-3"
          >
            <p
              class="font-mono-archival text-[11px] tracking-[0.16em] uppercase text-[#FD3C15]"
            >
              Featured This Week
              {{
                getReleaseYear(featuredMovie.releaseDate)
                  ? ` · ${getReleaseYear(featuredMovie.releaseDate)}`
                  : ''
              }}
            </p>
            <h2
              class="font-display font-extrabold text-[36px] sm:text-[48px] lg:text-[56px] leading-[0.92] text-[#F8F7F4]"
              :style="{ textWrap: 'balance' }"
            >
              {{ featuredMovie.title }}
            </h2>
            <p
              v-if="featuredMovie.overview"
              class="text-sm text-[#E0D9D0] line-clamp-2 leading-relaxed"
            >
              {{ featuredMovie.overview }}
            </p>
            <div class="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                class="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[#FD3C15] text-[#171717] text-sm font-bold hover:bg-[#FF5836] transition-colors cursor-pointer whitespace-nowrap"
                @click="handleSelectForMemory(featuredMovie)"
              >
                <Plus class="w-4 h-4 stroke-[2.5]" />
                Saw it? Save it.
              </button>
              <button
                type="button"
                class="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-full bg-[#1F1E1C]/90 border border-[#36332F] text-[#F8F7F4] text-sm font-semibold hover:bg-[#292724] transition-colors cursor-pointer whitespace-nowrap"
                @click="detailMovie = featuredMovie"
              >
                Details
                <ChevronRight class="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        <div
          v-if="genres.length > 0"
          class="flex items-center gap-2 overflow-x-auto shelf-scroll pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
        >
          <button
            type="button"
            class="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            :class="
              selectedGenreId === null
                ? 'bg-[#FD3C15] text-[#171717]'
                : 'bg-[#1F1E1C] text-[#C2BAB0] border border-[#36332F] hover:text-[#F8F7F4]'
            "
            @click="selectedGenreId = null"
          >
            All shelves
          </button>
          <button
            v-for="genre in genres.slice(0, 12)"
            :key="genre.id"
            type="button"
            class="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            :class="
              selectedGenreId === genre.id
                ? 'bg-[#FD3C15] text-[#171717]'
                : 'bg-[#1F1E1C] text-[#C2BAB0] border border-[#36332F] hover:text-[#F8F7F4]'
            "
            @click="
              selectedGenreId =
                selectedGenreId === genre.id ? null : genre.id
            "
          >
            {{ genre.name }}
          </button>
        </div>

        <section v-if="selectedGenreId !== null" class="space-y-4">
          <div class="flex items-center justify-between px-1">
            <h2
              class="font-display font-extrabold text-2xl sm:text-3xl text-[#F8F7F4]"
            >
              {{ activeGenreName || 'Genre Collection' }}
            </h2>
          </div>

          <div
            v-if="loadingGenre"
            class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 animate-pulse"
          >
            <div
              v-for="i in 5"
              :key="i"
              class="aspect-[2/3] rounded-2xl bg-[#1F1E1C]"
            />
          </div>
          <div
            v-else
            class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4"
          >
            <PosterShelfCard
              v-for="movie in genreMovies"
              :key="movie.id"
              :movie="movie"
              @open-detail="detailMovie = movie"
              @quick-add="handleSelectForMemory(movie)"
            />
          </div>
        </section>

        <template v-if="selectedGenreId === null">
          <template v-for="shelf in SHELVES" :key="shelf.id">
            <section
              v-if="(shelves[shelf.id] || []).length > 0"
              class="space-y-3.5"
            >
              <div
                v-if="shelf.id === 'rewind'"
                class="relative overflow-hidden rounded-2xl border border-[#36332F] h-28 sm:h-32 mb-2"
              >
                <img
                  :src="VHS_BANNER"
                  alt="Retro blue and yellow VHS cassette sleeves on dark shelf"
                  class="w-full h-full object-cover object-center"
                />
                <div
                  class="absolute inset-0 bg-gradient-to-r from-[#171717]/95 via-[#171717]/65 to-transparent"
                />
                <div
                  class="absolute inset-y-0 left-0 px-5 sm:px-7 flex flex-col justify-center"
                >
                  <p
                    class="font-mono-archival text-[10px] tracking-[0.16em] uppercase text-[#FD3C15]"
                  >
                    Be Kind · Collect
                  </p>
                  <h2
                    class="font-display font-extrabold text-3xl text-[#F8F7F4] leading-none mt-1"
                  >
                    The Rewind
                  </h2>
                  <p class="text-xs text-[#C2BAB0] mt-1">
                    {{ shelf.subtitle }}
                  </p>
                </div>
              </div>

              <div v-if="shelf.id !== 'rewind'" class="px-1">
                <h2
                  class="font-display font-extrabold text-2xl sm:text-3xl text-[#F8F7F4] leading-tight"
                >
                  {{ shelf.title }}
                </h2>
                <p class="text-xs text-[#C2BAB0] mt-0.5">
                  {{ shelf.subtitle }}
                </p>
              </div>

              <div
                class="flex gap-3 sm:gap-4 overflow-x-auto shelf-scroll snap-x snap-mandatory scroll-px-4 pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
              >
                <div
                  v-for="movie in shelves[shelf.id] || []"
                  :key="movie.id"
                  class="shrink-0 snap-start w-[134px] sm:w-[162px]"
                >
                  <PosterShelfCard
                    :movie="movie"
                    @open-detail="detailMovie = movie"
                    @quick-add="handleSelectForMemory(movie)"
                  />
                </div>
              </div>
            </section>
          </template>
        </template>
      </template>
    </template>

    <MovieDetailSheet
      :movie="detailMovie"
      @close="detailMovie = null"
      @log-memory="handleDetailLog"
    />
  </div>
</template>
