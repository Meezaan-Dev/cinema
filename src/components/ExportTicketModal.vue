<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Download, Share, X } from 'lucide-vue-next'

import type { CinemaMemory, MovieDetail } from '@/types'
import {
  canShareFiles,
  downloadTicketDataUrl,
  generateTicketPng,
  isLikelyMobileDevice,
  shareTicketImageFile,
  type GeneratedTicketPng,
} from '@/lib/exportTicket'
import StoryExportCard from './StoryExportCard.vue'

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
const generating = ref(false)
const readyPng = ref<GeneratedTicketPng | null>(null)
const showLongPressHint = ref(false)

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
    title,
    () => props.movie?.backdropPath,
    () => props.movie?.posterPath,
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
    emit('notify', 'Could not prepare image')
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
  emit('notify', 'Image downloaded')
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 m-0 flex items-end sm:items-center justify-center bg-black/78 backdrop-blur-sm p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Export story image"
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
              Share your movie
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
          class="flex-1 min-h-0 overflow-y-auto sheet-scroll p-5 sm:p-6"
        >
          <div
            class="rounded-3xl bg-[#171717] border border-[#36332F] p-5 sm:p-6 flex flex-col items-center gap-4"
          >
            <div
              v-if="showLongPressHint && readyPng"
              class="w-full max-w-[240px] space-y-3 text-center"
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
              class="p-1 bg-[#121211] w-full max-w-[210px] sm:max-w-[240px]"
            >
              <StoryExportCard
                :movie="movie"
                :fallback-movie-id="memory.tmdbMovieId"
              />
            </div>
            <p class="text-xs text-[#C2BAB0] text-center">
              A story-ready 9:16 shot with just the movie and its title.
            </p>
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
