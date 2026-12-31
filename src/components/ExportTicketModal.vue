<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Check, Download, Share, X } from 'lucide-vue-next'

import type { CinemaMemory, MovieDetail } from '@/types'
import {
  canShareFiles,
  downloadTicketDataUrl,
  generateTicketPng,
  isLikelyMobileDevice,
  shareTicketImageFile,
  type GeneratedTicketPng,
} from '@/lib/exportTicket'
import CollectibleTicket from './tickets/CollectibleTicket.vue'

const props = defineProps<{
  open: boolean
  memory: CinemaMemory
  movie?: MovieDetail | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'notify', message: string): void
}>()

const exportRef = ref<HTMLDivElement | null>(null)
const includeCinema = ref(true)
const includeBranch = ref(true)
const includeOccasion = ref(true)
const generating = ref(false)
const readyPng = ref<GeneratedTicketPng | null>(null)
const showLongPressHint = ref(false)

const hasBranch = computed(() => Boolean(props.memory.cinemaLocation?.trim()))
const hasOccasion = computed(() => Boolean(props.memory.occasion))
const isMobile = isLikelyMobileDevice()
const title = computed(
  () => props.movie?.title || `Film #${props.memory.tmdbMovieId}`,
)

function handleKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    includeCinema.value = true
    includeBranch.value = true
    includeOccasion.value = true
    showLongPressHint.value = false
    readyPng.value = null
  },
)

watch(
  () => props.open,
  (open, _prev, onCleanup) => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKey)
    onCleanup(() => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    })
  },
)

watch(
  [
    () => props.open,
    includeCinema,
    includeBranch,
    includeOccasion,
    title,
    () => props.memory.watchedAt,
    () => props.memory.ticketTemplate,
  ],
  ([open], _prev, onCleanup) => {
    if (!open) return
    let cancelled = false
    readyPng.value = null
    showLongPressHint.value = false
    generating.value = true

    const timer = window.setTimeout(async () => {
      const node = exportRef.value
      if (!node || cancelled) {
        generating.value = false
        return
      }
      try {
        const result = await generateTicketPng(
          node,
          title.value,
          props.memory.watchedAt,
          '#121211',
        )
        if (!cancelled) {
          readyPng.value = result
        }
      } catch {
        // Fallback will retry on button tap
      } finally {
        if (!cancelled) generating.value = false
      }
    }, 160)

    onCleanup(() => {
      cancelled = true
      window.clearTimeout(timer)
    })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKey)
})

async function ensurePng(): Promise<GeneratedTicketPng | null> {
  if (readyPng.value) return readyPng.value
  const node = exportRef.value
  if (!node) return null
  generating.value = true
  try {
    const result = await generateTicketPng(
      node,
      title.value,
      props.memory.watchedAt,
      '#121211',
    )
    readyPng.value = result
    return result
  } catch {
    emit('notify', 'Could not prepare ticket image')
    return null
  } finally {
    generating.value = false
  }
}

async function handleSaveToPhotos() {
  if (readyPng.value && canShareFiles(readyPng.value.file)) {
    const outcome = await shareTicketImageFile(readyPng.value.file, title.value)
    if (outcome === 'shared') {
      emit('notify', 'Ready to save to Photos')
      return
    }
    if (outcome === 'cancelled') return
    showLongPressHint.value = true
    return
  }

  const generated = await ensurePng()
  if (!generated) return

  if (canShareFiles(generated.file)) {
    const outcome = await shareTicketImageFile(generated.file, title.value)
    if (outcome === 'shared') {
      emit('notify', 'Ready to save to Photos')
      return
    }
    if (outcome === 'cancelled') return
  }

  showLongPressHint.value = true
}

async function handleDownloadFile() {
  const generated = await ensurePng()
  if (!generated) return
  downloadTicketDataUrl(generated.dataUrl, generated.filename)
  emit('notify', 'Ticket image downloaded')
}

function toggleCinema() {
  includeCinema.value = !includeCinema.value
}
function toggleBranch() {
  includeBranch.value = !includeBranch.value
}
function toggleOccasion() {
  includeOccasion.value = !includeOccasion.value
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 m-0 flex items-end sm:items-center justify-center bg-black/78 backdrop-blur-sm p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Export ticket image"
      @click="emit('close')"
    >
      <div
        class="relative w-full max-w-lg max-h-[92dvh] sm:max-h-[min(90dvh,820px)] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#121211] border border-[#36332F] shadow-2xl animate-sheet-up"
        @click.stop
      >
        <div class="sm:hidden pt-2.5 flex justify-center shrink-0">
          <div class="w-10 h-1 rounded-full bg-[#36332F]" />
        </div>

        <div
          class="px-5 sm:px-6 pt-3 pb-4 border-b border-[#36332F] flex items-center justify-between gap-4 shrink-0"
        >
          <div>
            <p
              class="font-mono-archival text-[10px] tracking-[0.14em] uppercase text-[#FD3C15]"
            >
              Export Image
            </p>
            <h2
              class="font-display font-extrabold text-2xl text-[#F8F7F4] leading-tight"
            >
              Customize your ticket
            </h2>
          </div>
          <button
            type="button"
            class="w-10 h-10 rounded-full bg-[#1F1E1C] border border-[#36332F] flex items-center justify-center text-[#C2BAB0] hover:text-[#F8F7F4] hover:bg-[#292724] transition-colors shrink-0 cursor-pointer"
            aria-label="Close export options"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div
          class="flex-1 min-h-0 overflow-y-auto sheet-scroll p-5 sm:p-6 space-y-5"
        >
          <div
            class="rounded-3xl bg-[#171717] border border-[#36332F] p-4 sm:p-5 flex flex-col items-center"
          >
            <div
              v-if="showLongPressHint && readyPng"
              class="w-full max-w-[360px] space-y-3 text-center"
            >
              <img
                :src="readyPng.dataUrl"
                :alt="title"
                class="w-full h-auto rounded-2xl shadow-xl"
              />
              <p class="text-xs text-[#FFF4E8] font-medium">
                Press and hold the image above, then tap
                <span class="text-[#FD3C15] font-bold">Save to Photos</span>.
              </p>
            </div>
            <div
              v-else
              ref="exportRef"
              class="p-1 bg-[#121211]"
              :class="
                memory.ticketTemplate === 'premiere'
                  ? 'w-full max-w-[280px] sm:max-w-[300px]'
                  : 'w-full max-w-[380px]'
              "
            >
              <CollectibleTicket
                :template="memory.ticketTemplate"
                :movie="movie"
                :fallback-movie-id="memory.tmdbMovieId"
                :cinema-name="includeCinema ? memory.cinemaName : ''"
                :cinema-location="includeBranch ? memory.cinemaLocation : ''"
                :watched-at="memory.watchedAt"
                :viewing-format="memory.viewingFormat"
                :occasion="includeOccasion ? memory.occasion : ''"
                notch-bg="#121211"
                :for-export="true"
              />
            </div>
          </div>

          <div class="space-y-2.5">
            <p class="text-xs font-semibold text-[#C2BAB0]">
              Include on exported image
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                :aria-pressed="includeCinema"
                class="min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border active:scale-95 transition-all cursor-pointer"
                :class="
                  includeCinema
                    ? 'bg-[#FD3C15] border-[#FD3C15] text-[#171717]'
                    : 'bg-[#1F1E1C] border-[#36332F] text-[#C2BAB0] hover:text-[#F8F7F4]'
                "
                @click="toggleCinema"
              >
                <span
                  class="w-4 h-4 rounded-full flex items-center justify-center"
                  :class="
                    includeCinema
                      ? 'bg-[#171717]/20'
                      : 'border border-[#5C564F]'
                  "
                  aria-hidden="true"
                >
                  <Check v-if="includeCinema" class="w-3 h-3 stroke-[3]" />
                </span>
                Cinema
              </button>
              <button
                v-if="hasBranch"
                type="button"
                :aria-pressed="includeBranch"
                class="min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border active:scale-95 transition-all cursor-pointer"
                :class="
                  includeBranch
                    ? 'bg-[#FD3C15] border-[#FD3C15] text-[#171717]'
                    : 'bg-[#1F1E1C] border-[#36332F] text-[#C2BAB0] hover:text-[#F8F7F4]'
                "
                @click="toggleBranch"
              >
                <span
                  class="w-4 h-4 rounded-full flex items-center justify-center"
                  :class="
                    includeBranch
                      ? 'bg-[#171717]/20'
                      : 'border border-[#5C564F]'
                  "
                  aria-hidden="true"
                >
                  <Check v-if="includeBranch" class="w-3 h-3 stroke-[3]" />
                </span>
                Branch
              </button>
              <button
                v-if="hasOccasion"
                type="button"
                :aria-pressed="includeOccasion"
                class="min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border active:scale-95 transition-all cursor-pointer"
                :class="
                  includeOccasion
                    ? 'bg-[#FD3C15] border-[#FD3C15] text-[#171717]'
                    : 'bg-[#1F1E1C] border-[#36332F] text-[#C2BAB0] hover:text-[#F8F7F4]'
                "
                @click="toggleOccasion"
              >
                <span
                  class="w-4 h-4 rounded-full flex items-center justify-center"
                  :class="
                    includeOccasion
                      ? 'bg-[#171717]/20'
                      : 'border border-[#5C564F]'
                  "
                  aria-hidden="true"
                >
                  <Check v-if="includeOccasion" class="w-3 h-3 stroke-[3]" />
                </span>
                Occasion
              </button>
            </div>
          </div>
        </div>

        <div
          class="px-5 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#36332F] bg-[#121211] shrink-0 space-y-2.5"
        >
          <template v-if="isMobile">
            <button
              type="button"
              :disabled="generating"
              class="w-full min-h-[48px] px-6 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
              @click="handleSaveToPhotos()"
            >
              <Share class="w-4 h-4 stroke-[2.4]" />
              {{ generating ? 'Preparing image…' : 'Save to Photos' }}
            </button>
            <button
              type="button"
              :disabled="generating"
              class="w-full min-h-[40px] text-xs font-semibold text-[#C2BAB0] hover:text-[#F8F7F4] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              @click="handleDownloadFile()"
            >
              <Download class="w-3.5 h-3.5" />
              Download PNG file instead
            </button>
          </template>
          <button
            v-else
            type="button"
            :disabled="generating"
            class="w-full min-h-[48px] px-6 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
            @click="handleDownloadFile()"
          >
            <Download class="w-4 h-4 stroke-[2.4]" />
            {{ generating ? 'Preparing image…' : 'Download PNG' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
