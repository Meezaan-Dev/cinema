import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import {
  createCinemaMemory,
  deleteCinemaMemory,
  subscribeToUserMemories,
  updateCinemaMemory,
} from '@/lib/memoriesService'
import { getFriendlyFirestoreError } from '@/lib/firebase'
import {
  fetchMovieDetail,
  getCachedMovieDetail,
  TmdbApiError,
} from '@/lib/tmdb'
import { getRewatchMap } from '@/lib/rewatch'
import type {
  CinemaMemory,
  CinemaMemoryInput,
  MovieDetail,
  MovieSummary,
  TicketTemplate,
} from '@/types'

let unsubscribeMemories: (() => void) | null = null
let toastTimer: number | null = null
let hydrationKey = ''

export const useLobbyStore = defineStore('lobby', () => {
  const memories = ref<CinemaMemory[]>([])
  const loadingMemories = ref(false)
  const memoriesError = ref<string | null>(null)
  const moviesById = ref<Record<number, MovieDetail>>({})
  const loadingIds = ref<Record<number, boolean>>({})
  const movieErrorCode = ref<string | null>(null)

  const toast = ref<string | null>(null)
  const sheetOpen = ref(false)
  const sheetInitialMovie = ref<MovieDetail | MovieSummary | null>(null)
  const editingMemory = ref<CinemaMemory | null>(null)

  const rewatchMap = computed(() => getRewatchMap(memories.value))

  function notify(message: string) {
    toast.value = message
    if (toastTimer !== null) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      toast.value = null
      toastTimer = null
    }, 3000)
  }

  function stopMemoriesListener() {
    unsubscribeMemories?.()
    unsubscribeMemories = null
  }

  function bindUser(uid: string | null) {
    stopMemoriesListener()
    if (!uid) {
      memories.value = []
      loadingMemories.value = false
      memoriesError.value = null
      return
    }

    loadingMemories.value = true
    memoriesError.value = null
    unsubscribeMemories = subscribeToUserMemories(
      uid,
      (items) => {
        memories.value = items
        loadingMemories.value = false
        void hydrateMovies(items.map((m) => m.tmdbMovieId))
      },
      (err) => {
        memoriesError.value = getFriendlyFirestoreError(
          err,
          'Could not load your saved memories right now.',
        )
        loadingMemories.value = false
      },
    )
  }

  async function hydrateMovies(rawIds: number[]) {
    const ids = Array.from(new Set(rawIds.filter((id) => id > 0))).sort(
      (a, b) => a - b,
    )
    const key = ids.join(',')
    if (!key) {
      hydrationKey = ''
      return
    }

    const nextMovies = { ...moviesById.value }
    let changed = false
    const missing: number[] = []
    for (const id of ids) {
      if (nextMovies[id]) continue
      const cached = getCachedMovieDetail(id)
      if (cached) {
        nextMovies[id] = cached
        changed = true
      } else {
        missing.push(id)
      }
    }
    if (changed) moviesById.value = nextMovies

    if (hydrationKey === key && missing.length === 0) return
    hydrationKey = key
    if (missing.length === 0) return

    const nextLoading = { ...loadingIds.value }
    for (const id of missing) nextLoading[id] = true
    loadingIds.value = nextLoading

    const results = await Promise.allSettled(
      missing.map(async (id) => {
        const detail = await fetchMovieDetail(id)
        return { id, detail }
      }),
    )

    const loaded: Record<number, MovieDetail> = {}
    let firstErrorCode: string | null = null
    for (const r of results) {
      if (r.status === 'fulfilled') {
        loaded[r.value.id] = r.value.detail
      } else if (!firstErrorCode) {
        firstErrorCode =
          r.reason instanceof TmdbApiError ? r.reason.code : 'TMDB_ERROR'
      }
    }
    if (Object.keys(loaded).length > 0) {
      moviesById.value = { ...moviesById.value, ...loaded }
    }
    movieErrorCode.value = firstErrorCode
    const clearedLoading = { ...loadingIds.value }
    for (const id of missing) delete clearedLoading[id]
    loadingIds.value = clearedLoading
  }

  function openAddMemorySheet(movie?: MovieDetail | MovieSummary | null) {
    editingMemory.value = null
    sheetInitialMovie.value = movie || null
    sheetOpen.value = true
  }

  function openEditMemorySheet(memory: CinemaMemory) {
    editingMemory.value = memory
    sheetInitialMovie.value = moviesById.value[memory.tmdbMovieId] || null
    sheetOpen.value = true
  }

  function closeSheet() {
    sheetOpen.value = false
    editingMemory.value = null
    sheetInitialMovie.value = null
  }

  async function createMemory(
    uid: string,
    fallbackDisplayName: string,
    input: CinemaMemoryInput,
  ) {
    const newId = await createCinemaMemory(uid, fallbackDisplayName, input)
    return newId
  }

  async function updateMemory(
    uid: string,
    memoryId: string,
    updates: Partial<Omit<CinemaMemoryInput, 'tmdbMovieId'>>,
  ) {
    await updateCinemaMemory(uid, memoryId, updates)
  }

  async function changeTemplate(
    uid: string,
    memoryId: string,
    ticketTemplate: TicketTemplate,
  ) {
    await updateCinemaMemory(uid, memoryId, { ticketTemplate })
  }

  async function removeMemory(uid: string, memoryId: string) {
    await deleteCinemaMemory(uid, memoryId)
  }

  function reset() {
    stopMemoriesListener()
    memories.value = []
    moviesById.value = {}
    loadingIds.value = {}
    movieErrorCode.value = null
    hydrationKey = ''
  }

  return {
    memories,
    loadingMemories,
    memoriesError,
    moviesById,
    loadingIds,
    movieErrorCode,
    toast,
    sheetOpen,
    sheetInitialMovie,
    editingMemory,
    rewatchMap,
    notify,
    bindUser,
    hydrateMovies,
    openAddMemorySheet,
    openEditMemorySheet,
    closeSheet,
    createMemory,
    updateMemory,
    changeTemplate,
    removeMemory,
    reset,
  }
})
