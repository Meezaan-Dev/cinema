<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type CSSProperties,
} from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, Film, Plus } from 'lucide-vue-next'

import type { CinemaMemory, MovieDetail, ViewingFormat } from '@/types'
import { getRewatchMap, type RewatchInfo } from '@/lib/rewatch'
import PouchSleeveContent from './PouchSleeveContent.vue'
import TicketStyleShowcase from './TicketStyleShowcase.vue'
import { useLobbyActions } from '@/composables/useLobbyActions'

const EMPTY_HERO_IMAGE = '/images/empty-hero.jpg'
const DEFAULT_AVATAR = '/images/default-avatar.jpg'
const FLIP_THRESHOLD_PX = 68
const FLIP_DURATION_MS = 280
const DESKTOP_FLIP_DURATION_MS = 460

const router = useRouter()
const { auth, lobby, openAddMemory } = useLobbyActions()

const formatFilter = ref<'ALL' | Exclude<ViewingFormat, ''>>('ALL')
const activeIndex = ref(0)
const dragX = ref(0)
const isDragging = ref(false)
const flipState = ref<'next' | 'prev' | null>(null)

const dragStartRef = ref<{ x: number; y: number; pointerId: number } | null>(
  null,
)
const movedRef = ref(false)
let flipTimerRef: number | null = null

const isAuthenticated = computed(() => Boolean(auth.user))
const displayName = computed(
  () =>
    auth.profile?.displayName ||
    auth.user?.displayName ||
    auth.user?.email?.split('@')[0] ||
    'Cinephile',
)
const effectiveAvatarUrl = computed(
  () => auth.profile?.avatarUrl || auth.user?.photoURL || null,
)
const memories = computed<CinemaMemory[]>(() => lobby.memories)
const moviesById = computed<Record<number, MovieDetail>>(() => lobby.moviesById)

const availableFormats = computed(() => {
  const set = new Set<Exclude<ViewingFormat, ''>>()
  for (const m of memories.value) {
    if (m.viewingFormat) set.add(m.viewingFormat)
  }
  return Array.from(set)
})

const filteredMemories = computed(() => {
  if (formatFilter.value === 'ALL') return memories.value
  return memories.value.filter((m) => m.viewingFormat === formatFilter.value)
})

const totalCount = computed(() => filteredMemories.value.length)

const rewatchMap = computed(() => getRewatchMap(memories.value))

watch(formatFilter, () => {
  activeIndex.value = 0
  dragX.value = 0
  flipState.value = null
})

watch(totalCount, (count) => {
  if (count === 0) {
    activeIndex.value = 0
    return
  }
  if (activeIndex.value >= count) activeIndex.value = 0
})

function triggerFlip(direction: 'next' | 'prev') {
  const count = totalCount.value
  if (count <= 1 || flipState.value !== null) return
  const isDesktopSpread =
    typeof window !== 'undefined' &&
    window.matchMedia('(min-width: 1024px)').matches &&
    count >= 2
  if (isDesktopSpread && count === 2) return
  const duration = isDesktopSpread
    ? DESKTOP_FLIP_DURATION_MS
    : FLIP_DURATION_MS
  flipState.value = direction
  isDragging.value = false
  dragX.value = 0
  flipTimerRef = window.setTimeout(() => {
    activeIndex.value =
      direction === 'next'
        ? (activeIndex.value + 1) % totalCount.value
        : (activeIndex.value - 1 + totalCount.value) % totalCount.value
    flipState.value = null
  }, duration)
}

function handleKey(e: KeyboardEvent) {
  if (!isAuthenticated.value || totalCount.value <= 1) return
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable)
  ) {
    return
  }
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    triggerFlip('prev')
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    triggerFlip('next')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKey)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKey)
  if (flipTimerRef !== null) {
    window.clearTimeout(flipTimerRef)
  }
})

function handlePointerDown(e: PointerEvent) {
  if (flipState.value !== null || totalCount.value === 0) return
  dragStartRef.value = { x: e.clientX, y: e.clientY, pointerId: e.pointerId }
  movedRef.value = false
  isDragging.value = true
  try {
    ;(e.currentTarget as HTMLElement | null)?.setPointerCapture(e.pointerId)
  } catch {
    // ignore if unsupported
  }
}

function handlePointerMove(e: PointerEvent) {
  const start = dragStartRef.value
  if (!start || start.pointerId !== e.pointerId) return
  const dx = e.clientX - start.x
  const dy = e.clientY - start.y
  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
    movedRef.value = true
  }
  if (totalCount.value > 1) {
    dragX.value = Math.max(-240, Math.min(240, dx))
  } else {
    dragX.value = dx * 0.16
  }
}

function handlePointerEnd(e: PointerEvent, activeMemory: CinemaMemory) {
  const start = dragStartRef.value
  if (!start || start.pointerId !== e.pointerId) return
  const dx = e.clientX - start.x
  dragStartRef.value = null
  isDragging.value = false

  if (!movedRef.value) {
    dragX.value = 0
    onSelectMemory(activeMemory)
    return
  }

  if (totalCount.value > 1 && dx <= -FLIP_THRESHOLD_PX) {
    triggerFlip('next')
  } else if (totalCount.value > 1 && dx >= FLIP_THRESHOLD_PX) {
    triggerFlip('prev')
  } else {
    dragX.value = 0
  }
}

const activeMem = computed<CinemaMemory | null>(() =>
  totalCount.value > 0
    ? filteredMemories.value[activeIndex.value] || null
    : null,
)
const nextMem = computed<CinemaMemory | null>(() =>
  totalCount.value > 1
    ? filteredMemories.value[(activeIndex.value + 1) % totalCount.value] || null
    : null,
)
const afterNextMem = computed<CinemaMemory | null>(() =>
  totalCount.value > 2
    ? filteredMemories.value[(activeIndex.value + 2) % totalCount.value] || null
    : null,
)
const prevMem = computed<CinemaMemory | null>(() =>
  totalCount.value > 1
    ? filteredMemories.value[
        (activeIndex.value - 1 + totalCount.value) % totalCount.value
      ] || null
    : null,
)

const desktopLeftBaseMem = computed(() =>
  flipState.value === 'prev' && prevMem.value ? prevMem.value : activeMem.value,
)
const desktopLeftBaseIndex = computed(() =>
  flipState.value === 'prev' && prevMem.value
    ? (activeIndex.value - 1 + totalCount.value) % totalCount.value
    : activeIndex.value,
)
const desktopRightBaseMem = computed(() =>
  flipState.value === 'next' && afterNextMem.value
    ? afterNextMem.value
    : nextMem.value,
)
const desktopRightBaseIndex = computed(() =>
  flipState.value === 'next' && afterNextMem.value
    ? (activeIndex.value + 2) % totalCount.value
    : (activeIndex.value + 1) % totalCount.value,
)

function handleDesktopPointerDown(e: PointerEvent) {
  if (flipState.value !== null || totalCount.value <= 2) return
  dragStartRef.value = { x: e.clientX, y: e.clientY, pointerId: e.pointerId }
  movedRef.value = false
}

function handleDesktopPointerMove(e: PointerEvent) {
  const start = dragStartRef.value
  if (!start || start.pointerId !== e.pointerId) return
  const dx = e.clientX - start.x
  const dy = e.clientY - start.y
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
    movedRef.value = true
  }
}

function handleDesktopPointerEnd(e: PointerEvent, clickedMemory: CinemaMemory) {
  const start = dragStartRef.value
  if (!start || start.pointerId !== e.pointerId) return
  const dx = e.clientX - start.x
  dragStartRef.value = null

  if (!movedRef.value) {
    onSelectMemory(clickedMemory)
    return
  }

  if (totalCount.value > 2 && dx <= -FLIP_THRESHOLD_PX) {
    triggerFlip('next')
  } else if (totalCount.value > 2 && dx >= FLIP_THRESHOLD_PX) {
    triggerFlip('prev')
  }
}

function handleDesktopKeydown(e: KeyboardEvent, memory: CinemaMemory) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    onSelectMemory(memory)
  }
}

const draggingLeft = computed(() => dragX.value < 0)
const draggingRight = computed(() => dragX.value > 0)
const leftFlipProgress = computed(() =>
  draggingLeft.value ? Math.min(Math.abs(dragX.value) / 180, 1) : 0,
)
const rightFlipProgress = computed(() =>
  draggingRight.value ? Math.min(dragX.value / 180, 1) : 0,
)

const nextSleeveStyle = computed<CSSProperties>(() => ({
  transform: `scale(${0.96 + (flipState.value === 'next' ? 0.04 : leftFlipProgress.value * 0.04)})`,
  opacity:
    flipState.value === 'next' ? 1 : 0.72 + leftFlipProgress.value * 0.28,
  transition: isDragging.value
    ? 'none'
    : `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${FLIP_DURATION_MS}ms ease`,
  zIndex: 10,
}))

const activeSleeveStyle = computed<CSSProperties>(() => ({
  transformOrigin: 'left center',
  transform:
    flipState.value === 'next'
      ? 'rotateY(-108deg) translateZ(16px)'
      : draggingLeft.value
        ? `rotateY(${-leftFlipProgress.value * 78}deg) translateZ(8px)`
        : draggingRight.value && totalCount.value <= 1
          ? `rotateY(${rightFlipProgress.value * 10}deg)`
          : 'rotateY(0deg)',
  opacity:
    flipState.value === 'next' ? 0.15 : 1 - leftFlipProgress.value * 0.25,
  transition: isDragging.value
    ? 'none'
    : `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${FLIP_DURATION_MS}ms ease`,
  backfaceVisibility: 'hidden',
  touchAction: 'pan-y',
  zIndex: 20,
}))

const prevSleeveStyle = computed<CSSProperties>(() => ({
  transformOrigin: 'left center',
  transform:
    flipState.value === 'prev'
      ? 'rotateY(0deg)'
      : `rotateY(${-102 + rightFlipProgress.value * 92}deg) translateZ(12px)`,
  opacity:
    flipState.value === 'prev'
      ? 1
      : 0.35 + rightFlipProgress.value * 0.65,
  transition: isDragging.value
    ? 'none'
    : `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${FLIP_DURATION_MS}ms ease`,
  backfaceVisibility: 'hidden',
  zIndex: 30,
}))

function movieFor(memory: CinemaMemory): MovieDetail | null {
  return moviesById.value[memory.tmdbMovieId] || null
}

function rewatchFor(memory: CinemaMemory): RewatchInfo | null {
  return rewatchMap.value[memory.id] || null
}

function slotLabelFor(index: number): string {
  return index === 0 ? 'Latest' : `Sleeve ${index + 1}`
}

function openProfile() {
  void router.push('/profile')
}

function openDiscover() {
  void router.push('/discover')
}

function onSelectMemory(memory: CinemaMemory) {
  void router.push(`/memory/${memory.id}`)
}

function onSignIn() {
  void auth.signInWithGoogle()
}
</script>

<template>
  <div v-if="!isAuthenticated" class="space-y-8 pb-8">
    <section
      class="relative overflow-hidden rounded-[26px] border border-[#36332F] min-h-[400px] sm:min-h-[470px] lg:min-h-[520px] flex flex-col justify-end"
    >
      <img
        :src="EMPTY_HERO_IMAGE"
        alt="Dimly lit cinema auditorium bathed in warm projector glow"
        class="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        class="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/74 to-[#8B2332]/25"
      />

      <div
        class="relative p-6 sm:p-10 lg:p-14 max-w-2xl space-y-4 sm:space-y-5"
      >
        <p
          class="font-mono-archival text-[11px] sm:text-xs tracking-[0.18em] text-[#FD3C15] uppercase"
        >
          Your personal ticket pouch
        </p>
        <h1
          class="font-display font-extrabold italic text-[46px] sm:text-[72px] leading-[0.9] tracking-[-0.02em] text-[#F8F7F4] uppercase"
          :style="{ textWrap: 'balance' }"
        >
          Saw it? <span class="text-[#FD3C15]">Save it.</span>
        </h1>
        <p
          class="text-[14px] sm:text-base text-[#C2BAB0] leading-relaxed max-w-lg"
        >
          You watched the movie—where&apos;s the proof? Slip every screening
          into your personal ticket pouch and flip through every film like an
          old-school movie binder.
        </p>

        <p v-if="auth.authError" class="text-sm text-[#FF9E9E] font-medium">
          {{ auth.authError }}
        </p>

        <div class="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            :disabled="auth.signingIn"
            class="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
            @click="onSignIn"
          >
            {{ auth.signingIn ? 'Signing in…' : 'Sign in with Google' }}
            <ChevronRight class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full bg-[#1F1E1C]/90 border border-[#36332F] text-[#F8F7F4] font-semibold text-sm hover:bg-[#292724] transition-colors cursor-pointer whitespace-nowrap"
            @click="openDiscover"
          >
            Browse The Marquee
          </button>
        </div>
      </div>
    </section>

    <TicketStyleShowcase
      heading="Four collectible stubs"
      subheading="Every film shapes its ticket with mood-matched artwork, ink, and cream paper—tap any style to preview."
      :cta-label="auth.signingIn ? 'Signing in…' : 'Sign in to save yours'"
      :cta-disabled="auth.signingIn"
      @cta="onSignIn"
    />
  </div>

  <div v-else class="space-y-6 sm:space-y-8 pb-6">
    <div class="flex items-center justify-between gap-5 pt-1">
      <div class="min-w-0 space-y-1.5">
        <p
          class="font-mono-archival text-[11px] tracking-[0.14em] uppercase text-[#C2BAB0]"
        >
          {{
            memories.length === 1
              ? '1 saved film'
              : `${memories.length} saved films`
          }}
        </p>
        <h1
          class="font-display font-extrabold text-[36px] sm:text-[46px] leading-[0.96] text-[#F8F7F4] truncate"
        >
          The Collection
        </h1>
      </div>

      <button
        type="button"
        class="relative w-11 h-11 rounded-full overflow-hidden border border-[#36332F] hover:border-[#FD3C15] transition-colors shrink-0 cursor-pointer"
        aria-label="Open profile"
        @click="openProfile"
      >
        <img
          :src="effectiveAvatarUrl || DEFAULT_AVATAR"
          :alt="displayName"
          referrerpolicy="no-referrer"
          class="w-full h-full object-cover"
        />
      </button>
    </div>

    <div
      v-if="lobby.loadingMemories"
      class="max-w-[440px] mx-auto pt-2 animate-pulse"
    >
      <div class="h-[460px] rounded-[24px] bg-[#1F1E1C]" />
    </div>

    <div
      v-if="lobby.memoriesError && !lobby.loadingMemories"
      class="rounded-3xl bg-[#1F1E1C] border border-[#36332F] p-6 text-center"
    >
      <p class="text-sm text-[#FF9E9E] font-medium">
        {{ lobby.memoriesError }}
      </p>
    </div>

    <div
      v-if="
        !lobby.loadingMemories &&
          !lobby.memoriesError &&
          memories.length === 0
      "
      class="space-y-10"
    >
      <section
        class="relative overflow-hidden rounded-[28px] border border-[#36332F] min-h-[420px] flex flex-col justify-end"
      >
        <img
          :src="EMPTY_HERO_IMAGE"
          alt="Empty cinema auditorium bathed in warm projector beam"
          class="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          class="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/76 to-[#8B2332]/20"
        />

        <div class="relative p-7 sm:p-12 max-w-xl space-y-4">
          <p
            class="font-mono-archival text-[11px] tracking-[0.16em] uppercase text-[#FD3C15]"
          >
            Saw it? Save it.
          </p>
          <h2
            class="font-display font-extrabold text-[40px] sm:text-[52px] leading-[0.95] text-[#F8F7F4]"
            :style="{ textWrap: 'balance' }"
          >
            You watched the movie.
            <span class="text-[#FD3C15]">Do you have proof?</span>
          </h2>
          <p class="text-[15px] text-[#C2BAB0] leading-relaxed">
            Your movie pouch is empty. Save your first film and turn the
            screening into a collectible stub.
          </p>
          <div class="pt-2">
            <button
              type="button"
              class="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              @click="openAddMemory()"
            >
              <Plus class="w-4 h-4 stroke-[2.6]" />
              Saw it? Save it.
            </button>
          </div>
        </div>
      </section>

      <TicketStyleShowcase
        heading="See what your stubs look like"
        subheading="Try all four ticket designs below—your real film will replace this sample once you save it."
        cta-label="Saw it? Save it."
        @cta="openAddMemory()"
      />
    </div>

    <template
      v-if="!lobby.loadingMemories && memories.length > 0"
    >
      <div
        v-if="availableFormats.length >= 2"
        class="flex items-center gap-2 overflow-x-auto shelf-scroll pb-1 -mx-5 px-5 sm:mx-0 sm:px-0"
      >
        <button
          type="button"
          class="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          :class="
            formatFilter === 'ALL'
              ? 'bg-[#FD3C15] text-[#171717]'
              : 'bg-[#1F1E1C] text-[#C2BAB0] border border-[#36332F] hover:text-[#F8F7F4]'
          "
          @click="formatFilter = 'ALL'"
        >
          All films
        </button>
        <button
          v-for="fmt in availableFormats"
          :key="fmt"
          type="button"
          class="min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          :class="
            formatFilter === fmt
              ? 'bg-[#FD3C15] text-[#171717]'
              : 'bg-[#1F1E1C] text-[#C2BAB0] border border-[#36332F] hover:text-[#F8F7F4]'
          "
          @click="formatFilter = fmt"
        >
          {{ fmt }}
        </button>
      </div>

      <div
        v-if="activeMem"
        class="flex flex-col items-center space-y-6 pt-1 overflow-x-clip"
      >
        <div class="lg:hidden relative w-full max-w-[404px] sm:max-w-[444px]">
          <div
            v-if="totalCount > 2"
            aria-hidden="true"
            class="absolute inset-y-4 -right-2.5 left-6 rounded-r-[20px] bg-[#292724] border border-[#36332F] shadow-md pointer-events-none"
          />
          <div
            v-if="totalCount > 1"
            aria-hidden="true"
            class="absolute inset-y-2 -right-1.5 left-5 rounded-r-[22px] bg-[#1F1E1C] border border-[#36332F] shadow-lg pointer-events-none"
          />

          <div
            class="relative flex rounded-[24px] bg-[#121211] border border-[#36332F] shadow-[0_24px_56px_rgba(0,0,0,0.62)] overflow-hidden"
            :style="{ perspective: '1400px' }"
          >
            <div
              aria-hidden="true"
              class="relative w-5 sm:w-6 shrink-0 bg-[#121211] border-r border-[#36332F] flex flex-col items-center justify-between py-10 z-40"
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
              class="relative flex-1 min-w-0 h-[504px] sm:h-[556px] bg-[#171717]"
              :style="{ perspective: '1400px' }"
            >
              <div
                v-if="nextMem"
                aria-hidden="true"
                class="absolute inset-0 pointer-events-none select-none"
                :style="nextSleeveStyle"
              >
                <PouchSleeveContent
                  :memory="nextMem"
                  :movie="movieFor(nextMem)"
                  :rewatch-info="rewatchFor(nextMem)"
                  :slot-label="
                    (activeIndex + 1) % totalCount === 0
                      ? 'Latest'
                      : `Sleeve ${((activeIndex + 1) % totalCount) + 1}`
                  "
                  :total-count="totalCount"
                  :is-top="false"
                />
              </div>

              <div
                class="relative h-full cursor-grab active:cursor-grabbing select-none"
                :style="activeSleeveStyle"
                @pointerdown="handlePointerDown"
                @pointermove="handlePointerMove"
                @pointerup="handlePointerEnd($event, activeMem)"
                @pointercancel="handlePointerEnd($event, activeMem)"
              >
                <PouchSleeveContent
                  :memory="activeMem"
                  :movie="movieFor(activeMem)"
                  :rewatch-info="rewatchFor(activeMem)"
                  :slot-label="slotLabelFor(activeIndex)"
                  :total-count="totalCount"
                  :is-top="true"
                />
              </div>

              <div
                v-if="prevMem && (flipState === 'prev' || draggingRight)"
                aria-hidden="true"
                class="absolute inset-0 pointer-events-none select-none shadow-[16px_0_32px_rgba(0,0,0,0.5)]"
                :style="prevSleeveStyle"
              >
                <PouchSleeveContent
                  :memory="prevMem"
                  :movie="movieFor(prevMem)"
                  :rewatch-info="rewatchFor(prevMem)"
                  :slot-label="
                    slotLabelFor(
                      (activeIndex - 1 + totalCount) % totalCount,
                    )
                  "
                  :total-count="totalCount"
                  :is-top="false"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="hidden lg:block w-full">
          <div
            v-if="totalCount === 1"
            class="relative w-full max-w-[444px] mx-auto"
          >
            <div
              class="relative flex rounded-[24px] bg-[#121211] border border-[#36332F] shadow-[0_24px_56px_rgba(0,0,0,0.62)] overflow-hidden"
            >
              <div
                aria-hidden="true"
                class="relative w-6 shrink-0 bg-[#121211] border-r border-[#36332F] flex flex-col items-center justify-between py-10 z-20"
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
              <button
                type="button"
                class="relative flex-1 min-w-0 h-[556px] bg-[#171717] text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
                :aria-label="`Open ${movieFor(activeMem)?.title || `Film #${activeMem.tmdbMovieId}`}`"
                @click="onSelectMemory(activeMem)"
              >
                <PouchSleeveContent
                  :memory="activeMem"
                  :movie="movieFor(activeMem)"
                  :rewatch-info="rewatchFor(activeMem)"
                  slot-label="Latest"
                  :total-count="1"
                  :is-top="true"
                  hint-action="Click sleeve to open"
                  :show-swipe-hint="false"
                />
              </button>
            </div>
          </div>

          <div v-else class="relative w-full max-w-[920px] mx-auto">
            <template v-if="totalCount > 2">
              <div
                aria-hidden="true"
                class="absolute inset-y-3 -left-2.5 right-6 rounded-l-[22px] bg-[#1F1E1C] border border-[#36332F] shadow-lg pointer-events-none"
              />
              <div
                aria-hidden="true"
                class="absolute inset-y-3 -right-2.5 left-6 rounded-r-[22px] bg-[#1F1E1C] border border-[#36332F] shadow-lg pointer-events-none"
              />
            </template>
            <template v-if="totalCount > 3">
              <div
                aria-hidden="true"
                class="absolute inset-y-5 -left-4 right-10 rounded-l-[20px] bg-[#292724] border border-[#36332F] shadow-md pointer-events-none"
              />
              <div
                aria-hidden="true"
                class="absolute inset-y-5 -right-4 left-10 rounded-r-[20px] bg-[#292724] border border-[#36332F] shadow-md pointer-events-none"
              />
            </template>

            <div
              class="relative rounded-[26px] bg-[#121211] border border-[#36332F] shadow-[0_26px_64px_rgba(0,0,0,0.65)] select-none"
              :style="{ perspective: '2000px' }"
            >
              <div
                class="relative grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] rounded-[25px] overflow-hidden"
              >
                <div
                  v-if="desktopLeftBaseMem"
                  role="button"
                  tabindex="0"
                  class="relative min-w-0 h-[556px] bg-[#171717] text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FD3C15]"
                  :class="
                    totalCount > 2
                      ? 'cursor-grab active:cursor-grabbing'
                      : 'cursor-pointer'
                  "
                  :aria-label="`Open ${movieFor(desktopLeftBaseMem)?.title || `Film #${desktopLeftBaseMem.tmdbMovieId}`}`"
                  @pointerdown="handleDesktopPointerDown"
                  @pointermove="handleDesktopPointerMove"
                  @pointerup="
                    totalCount > 2
                      ? handleDesktopPointerEnd($event, desktopLeftBaseMem)
                      : onSelectMemory(desktopLeftBaseMem)
                  "
                  @pointercancel="dragStartRef = null"
                  @keydown="handleDesktopKeydown($event, desktopLeftBaseMem)"
                >
                  <PouchSleeveContent
                    :memory="desktopLeftBaseMem"
                    :movie="movieFor(desktopLeftBaseMem)"
                    :rewatch-info="rewatchFor(desktopLeftBaseMem)"
                    :slot-label="slotLabelFor(desktopLeftBaseIndex)"
                    :total-count="totalCount"
                    :is-top="true"
                    hint-action="Click sleeve to open"
                    :show-swipe-hint="false"
                  />
                  <div
                    v-if="flipState === 'prev'"
                    aria-hidden="true"
                    class="absolute inset-0 bg-gradient-to-l from-black/65 via-black/20 to-transparent pointer-events-none z-30 animate-page-reveal-shadow"
                  />
                </div>

                <div
                  aria-hidden="true"
                  class="relative w-7 bg-[#121211] border-x border-[#36332F] flex flex-col items-center justify-between py-12 z-20 shadow-[inset_6px_0_12px_rgba(0,0,0,0.45),inset_-6px_0_12px_rgba(0,0,0,0.45)]"
                >
                  <div
                    class="w-2.5 h-2.5 rounded-full bg-[#292724] border border-[#4A4640] shadow-inner"
                  />
                  <div
                    class="absolute inset-y-4 left-1/2 -translate-x-1/2 w-[1.5px] pouch-stitch opacity-80"
                  />
                  <div
                    class="w-2.5 h-2.5 rounded-full bg-[#292724] border border-[#4A4640] shadow-inner"
                  />
                </div>

                <div
                  v-if="desktopRightBaseMem"
                  role="button"
                  tabindex="0"
                  class="relative min-w-0 h-[556px] bg-[#171717] text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FD3C15]"
                  :class="
                    totalCount > 2
                      ? 'cursor-grab active:cursor-grabbing'
                      : 'cursor-pointer'
                  "
                  :aria-label="`Open ${movieFor(desktopRightBaseMem)?.title || `Film #${desktopRightBaseMem.tmdbMovieId}`}`"
                  @pointerdown="handleDesktopPointerDown"
                  @pointermove="handleDesktopPointerMove"
                  @pointerup="
                    totalCount > 2
                      ? handleDesktopPointerEnd($event, desktopRightBaseMem)
                      : onSelectMemory(desktopRightBaseMem)
                  "
                  @pointercancel="dragStartRef = null"
                  @keydown="handleDesktopKeydown($event, desktopRightBaseMem)"
                >
                  <PouchSleeveContent
                    :memory="desktopRightBaseMem"
                    :movie="movieFor(desktopRightBaseMem)"
                    :rewatch-info="rewatchFor(desktopRightBaseMem)"
                    :slot-label="slotLabelFor(desktopRightBaseIndex)"
                    :total-count="totalCount"
                    :is-top="true"
                    hint-action="Click sleeve to open"
                    :show-swipe-hint="totalCount > 2"
                  />
                  <div
                    v-if="flipState === 'next'"
                    aria-hidden="true"
                    class="absolute inset-0 bg-gradient-to-r from-black/65 via-black/20 to-transparent pointer-events-none z-30 animate-page-reveal-shadow"
                  />
                </div>
              </div>

              <div
                v-if="flipState === 'next' && nextMem"
                aria-hidden="true"
                class="absolute inset-0 grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] pointer-events-none z-40"
                :style="{ perspective: '2000px' }"
              >
                <div />
                <div />
                <div class="relative h-[556px] animate-page-flip-next">
                  <div
                    class="absolute inset-0 rounded-r-[25px] overflow-hidden shadow-[-12px_0_32px_rgba(0,0,0,0.55)]"
                    :style="{ backfaceVisibility: 'hidden' }"
                  >
                    <PouchSleeveContent
                      :memory="nextMem"
                      :movie="movieFor(nextMem)"
                      :rewatch-info="rewatchFor(nextMem)"
                      :slot-label="
                        (activeIndex + 1) % totalCount === 0
                          ? 'Latest'
                          : `Sleeve ${((activeIndex + 1) % totalCount) + 1}`
                      "
                      :total-count="totalCount"
                      :is-top="true"
                      hint-action="Click sleeve to open"
                      :show-swipe-hint="false"
                    />
                  </div>
                  <div
                    class="absolute inset-0 rounded-l-[25px] overflow-hidden shadow-[12px_0_32px_rgba(0,0,0,0.55)]"
                    :style="{
                      transform: 'rotateY(180deg)',
                      backfaceVisibility: 'hidden',
                    }"
                  >
                    <PouchSleeveContent
                      :memory="nextMem"
                      :movie="movieFor(nextMem)"
                      :rewatch-info="rewatchFor(nextMem)"
                      :slot-label="
                        (activeIndex + 1) % totalCount === 0
                          ? 'Latest'
                          : `Sleeve ${((activeIndex + 1) % totalCount) + 1}`
                      "
                      :total-count="totalCount"
                      :is-top="true"
                      hint-action="Click sleeve to open"
                      :show-swipe-hint="false"
                    />
                  </div>
                </div>
              </div>

              <div
                v-if="flipState === 'prev' && activeMem"
                aria-hidden="true"
                class="absolute inset-0 grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] pointer-events-none z-40"
                :style="{ perspective: '2000px' }"
              >
                <div class="relative h-[556px] animate-page-flip-prev">
                  <div
                    class="absolute inset-0 rounded-l-[25px] overflow-hidden shadow-[12px_0_32px_rgba(0,0,0,0.55)]"
                    :style="{ backfaceVisibility: 'hidden' }"
                  >
                    <PouchSleeveContent
                      :memory="activeMem"
                      :movie="movieFor(activeMem)"
                      :rewatch-info="rewatchFor(activeMem)"
                      :slot-label="slotLabelFor(activeIndex)"
                      :total-count="totalCount"
                      :is-top="true"
                      hint-action="Click sleeve to open"
                      :show-swipe-hint="false"
                    />
                  </div>
                  <div
                    class="absolute inset-0 rounded-r-[25px] overflow-hidden shadow-[-12px_0_32px_rgba(0,0,0,0.55)]"
                    :style="{
                      transform: 'rotateY(-180deg)',
                      backfaceVisibility: 'hidden',
                    }"
                  >
                    <PouchSleeveContent
                      :memory="activeMem"
                      :movie="movieFor(activeMem)"
                      :rewatch-info="rewatchFor(activeMem)"
                      :slot-label="slotLabelFor(activeIndex)"
                      :total-count="totalCount"
                      :is-top="true"
                      hint-action="Click sleeve to open"
                      :show-swipe-hint="false"
                    />
                  </div>
                </div>
                <div />
                <div />
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-center gap-5">
          <button
            type="button"
            :disabled="totalCount <= 1 || flipState !== null"
            class="w-12 h-12 rounded-full bg-[#1F1E1C] border border-[#36332F] text-[#F8F7F4] flex items-center justify-center hover:border-[#FD3C15] active:scale-90 transition-all cursor-pointer disabled:opacity-35 disabled:cursor-default"
            :class="totalCount === 2 ? 'lg:opacity-35 lg:pointer-events-none' : ''"
            aria-label="Flip to previous sleeve"
            @click="triggerFlip('prev')"
          >
            <ChevronLeft class="w-5 h-5" />
          </button>

          <span
            class="font-mono-archival text-xs text-[#C2BAB0] tabular-nums min-w-[92px] text-center"
          >
            <span class="lg:hidden">{{ activeIndex + 1 }} of {{ totalCount }}</span>
            <span class="hidden lg:inline">
              {{
                totalCount >= 2
                  ? `${activeIndex + 1} & ${((activeIndex + 1) % totalCount) + 1} of ${totalCount}`
                  : `1 of 1`
              }}
            </span>
          </span>

          <button
            type="button"
            :disabled="totalCount <= 1 || flipState !== null"
            class="w-12 h-12 rounded-full bg-[#1F1E1C] border border-[#36332F] text-[#F8F7F4] flex items-center justify-center hover:border-[#FD3C15] active:scale-90 transition-all cursor-pointer disabled:opacity-35 disabled:cursor-default"
            :class="totalCount === 2 ? 'lg:opacity-35 lg:pointer-events-none' : ''"
            aria-label="Flip to next sleeve"
            @click="triggerFlip('next')"
          >
            <ChevronRight class="w-5 h-5" />
          </button>
        </div>

        <div class="w-full max-w-md mx-auto pt-1 text-center space-y-3">
          <p class="text-xs sm:text-sm text-[#C2BAB0] leading-relaxed">
            {{
              totalCount === 1
                ? 'One sleeve filled, plenty more to go. Saw another movie? Add it in seconds.'
                : 'Got another ticket to tuck away? Keep filling your pouch—it’s that easy.'
            }}
          </p>
          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-full bg-[#1F1E1C] border border-[#FD3C15]/55 text-[#F8F7F4] hover:bg-[#FD3C15] hover:text-[#171717] hover:border-[#FD3C15] text-xs font-bold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            @click="openAddMemory()"
          >
            <Plus class="w-3.5 h-3.5 stroke-[2.6]" />
            Saw it? Save it.
          </button>
        </div>
      </div>

      <div
        v-else
        class="rounded-3xl bg-[#1F1E1C] border border-[#36332F] p-8 text-center"
      >
        <Film class="w-6 h-6 text-[#FD3C15] mx-auto mb-3" />
        <p class="text-sm text-[#F8F7F4] font-semibold">
          No {{ formatFilter }} films saved yet
        </p>
        <button
          type="button"
          class="mt-3 text-xs font-semibold text-[#FD3C15] hover:underline cursor-pointer"
          @click="formatFilter = 'ALL'"
        >
          Show all films
        </button>
      </div>
    </template>
  </div>
</template>
