<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowLeft,
  Check,
  Download,
  Edit3,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-vue-next'

import {
  TICKET_TEMPLATES,
  type CinemaMemory,
  type MovieDetail,
  type TicketTemplate,
} from '@/types'
import { formatWatchedDate } from '@/lib/formatDate'
import { formatRuntime, getReleaseYear } from '@/lib/tmdb'
import type { RewatchInfo } from '@/lib/rewatch'
import CollectibleTicket from './tickets/CollectibleTicket.vue'
import ExportTicketModal from './ExportTicketModal.vue'
import { useLobbyActions } from '@/composables/useLobbyActions'

const props = withDefaults(
  defineProps<{
    memory: CinemaMemory
    movie?: MovieDetail | null
    rewatchInfo?: RewatchInfo | null
  }>(),
  {
    movie: null,
    rewatchInfo: null,
  },
)

const router = useRouter()
const { lobby, openEditMemory, changeTemplate, deleteMemory } =
  useLobbyActions()

const updatingTemplate = ref(false)
const exportOpen = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)

const title = computed(
  () => props.movie?.title || `Film #${props.memory.tmdbMovieId}`,
)
const year = computed(() => getReleaseYear(props.movie?.releaseDate))
const runtime = computed(() =>
  props.movie ? formatRuntime(props.movie.runtime) : '',
)
const metaLine = computed(
  () =>
    [
      year.value,
      runtime.value,
      props.movie?.genres
        ?.slice(0, 2)
        .map((g) => g.name)
        .join(' / '),
    ]
      .filter(Boolean)
      .join(' · ') || 'Saved Memory',
)

function goBack() {
  void router.push('/')
}

async function handleTemplatePick(template: TicketTemplate) {
  if (template === props.memory.ticketTemplate || updatingTemplate.value) return
  updatingTemplate.value = true
  try {
    await changeTemplate(props.memory.id, template)
    lobby.notify('Ticket design updated')
  } catch {
    lobby.notify('Could not update ticket design')
  } finally {
    updatingTemplate.value = false
  }
}

async function handleShare() {
  const shareText = `${title.value} at ${props.memory.cinemaName} (${formatWatchedDate(props.memory.watchedAt, 'long')}) — collected with LOBBY..`
  if (navigator.share) {
    try {
      await navigator.share({
        title: title.value,
        text: shareText,
      })
      return
    } catch {
      // User cancelled share sheet
      return
    }
  }
  try {
    await navigator.clipboard.writeText(shareText)
    lobby.notify('Memory details copied to clipboard')
  } catch {
    lobby.notify('Use Export PNG to save and share this ticket')
  }
}

async function handleConfirmDelete() {
  deleting.value = true
  try {
    await deleteMemory(props.memory.id)
    lobby.notify('Memory deleted')
    goBack()
  } catch {
    lobby.notify('Could not delete this memory')
    deleting.value = false
  }
}
</script>

<template>
  <div class="space-y-7 pb-10">
    <div class="flex items-center justify-between gap-3">
      <button
        type="button"
        class="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-[#1F1E1C] border border-[#36332F] text-sm font-semibold text-[#F8F7F4] hover:bg-[#292724] transition-colors cursor-pointer"
        @click="goBack"
      >
        <ArrowLeft class="w-4 h-4" />
        Gallery
      </button>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#1F1E1C] border border-[#36332F] text-sm font-semibold text-[#F8F7F4] hover:bg-[#292724] transition-colors cursor-pointer"
          @click="openEditMemory(memory)"
        >
          <Edit3 class="w-4 h-4" />
          <span class="hidden sm:inline">Edit</span>
        </button>
        <button
          type="button"
          class="min-h-[44px] min-w-[44px] rounded-full bg-[#1F1E1C] border border-[#36332F] flex items-center justify-center text-[#C2BAB0] hover:text-[#FF9E9E] hover:border-[#D94B4B]/60 transition-colors cursor-pointer"
          aria-label="Delete memory"
          @click="confirmDelete = true"
        >
          <Trash2 class="w-4 h-4" />
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div class="lg:col-span-6 space-y-4">
        <div
          class="rounded-[28px] bg-[#121211] border border-[#36332F] p-5 sm:p-8 flex justify-center"
        >
          <div class="w-full max-w-[420px] p-1 bg-transparent">
            <CollectibleTicket
              :template="memory.ticketTemplate"
              :movie="movie"
              :fallback-movie-id="memory.tmdbMovieId"
              :cinema-name="memory.cinemaName"
              :cinema-location="memory.cinemaLocation"
              :watched-at="memory.watchedAt"
              :viewing-format="memory.viewingFormat"
              :occasion="memory.occasion"
              notch-bg="#121211"
              :for-export="true"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <button
            type="button"
            class="min-h-[48px] px-5 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#FF5836] active:scale-[0.98] transition-all cursor-pointer"
            @click="exportOpen = true"
          >
            <Download class="w-4 h-4" />
            Export PNG
          </button>
          <button
            type="button"
            class="min-h-[48px] px-5 rounded-full bg-[#1F1E1C] border border-[#36332F] text-[#F8F7F4] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#292724] transition-colors cursor-pointer"
            @click="handleShare"
          >
            <Share2 class="w-4 h-4" />
            Share
          </button>
        </div>
      </div>

      <div class="lg:col-span-6 space-y-6">
        <div class="space-y-2">
          <p
            class="font-mono-archival text-xs tracking-[0.12em] uppercase text-[#FD3C15]"
          >
            {{ metaLine }}
          </p>
          <h1
            class="font-display font-extrabold text-[40px] sm:text-[52px] leading-[0.94] text-[#F8F7F4]"
            :style="{ textWrap: 'balance' }"
          >
            {{ title }}
          </h1>
          <p
            v-if="rewatchInfo?.isLatestRewatch"
            class="inline-flex items-center gap-1.5 text-sm italic text-[#FFF4E8]/90 pt-1"
          >
            <Sparkles class="w-3.5 h-3.5 text-[#FD3C15] shrink-0" />
            <span>First time was so nice</span>
            <span
              class="font-mono-archival not-italic text-[11px] text-[#8E867D] ml-0.5"
            >
              · Watch #{{ rewatchInfo.watchCount }}
            </span>
          </p>
        </div>

        <div
          class="rounded-3xl bg-[#1F1E1C] border border-[#36332F] divide-y divide-[#36332F]"
        >
          <div class="px-5 py-3.5 flex items-center justify-between gap-4">
            <span class="text-xs text-[#C2BAB0] shrink-0">Cinema</span>
            <span
              class="text-sm font-semibold text-[#F8F7F4] text-right truncate"
            >
              {{ memory.cinemaName }}
            </span>
          </div>
          <div
            v-if="memory.cinemaLocation"
            class="px-5 py-3.5 flex items-center justify-between gap-4"
          >
            <span class="text-xs text-[#C2BAB0] shrink-0">Location</span>
            <span
              class="text-sm font-semibold text-[#F8F7F4] text-right truncate"
            >
              {{ memory.cinemaLocation }}
            </span>
          </div>
          <div class="px-5 py-3.5 flex items-center justify-between gap-4">
            <span class="text-xs text-[#C2BAB0] shrink-0">Date watched</span>
            <span
              class="text-sm font-semibold text-[#F8F7F4] text-right truncate font-mono-archival tabular-nums"
            >
              {{ formatWatchedDate(memory.watchedAt, 'long') }}
            </span>
          </div>
          <div
            v-if="memory.viewingFormat"
            class="px-5 py-3.5 flex items-center justify-between gap-4"
          >
            <span class="text-xs text-[#C2BAB0] shrink-0">Format</span>
            <span
              class="text-sm font-semibold text-[#F8F7F4] text-right truncate"
            >
              {{ memory.viewingFormat }}
            </span>
          </div>
          <div
            v-if="memory.occasion"
            class="px-5 py-3.5 flex items-center justify-between gap-4"
          >
            <span class="text-xs text-[#C2BAB0] shrink-0">Occasion</span>
            <span
              class="text-sm font-semibold text-[#F8F7F4] text-right truncate"
            >
              {{ memory.occasion }}
            </span>
          </div>
        </div>

        <div
          v-if="memory.personalNote"
          class="rounded-3xl bg-[#1F1E1C] border border-[#36332F] p-5 space-y-1.5"
        >
          <p
            class="font-mono-archival text-[10px] tracking-[0.14em] uppercase text-[#8E867D]"
          >
            Personal Note
          </p>
          <p
            class="text-[15px] text-[#F8F7F4] leading-relaxed whitespace-pre-wrap"
          >
            {{ memory.personalNote }}
          </p>
        </div>

        <div class="space-y-3">
          <p class="font-display font-extrabold text-xl text-[#F8F7F4]">
            Ticket Design
          </p>
          <div class="grid grid-cols-2 gap-2.5">
            <button
              v-for="tpl in TICKET_TEMPLATES"
              :key="tpl.id"
              type="button"
              :disabled="updatingTemplate"
              class="p-3.5 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-60"
              :class="
                memory.ticketTemplate === tpl.id
                  ? 'bg-[#292724] border-[#FD3C15]'
                  : 'bg-[#1F1E1C] border-[#36332F] hover:border-[#8E867D]'
              "
              @click="handleTemplatePick(tpl.id)"
            >
              <div class="flex items-center justify-between gap-2">
                <span
                  class="font-display font-extrabold text-base text-[#F8F7F4]"
                >
                  {{ tpl.name }}
                </span>
                <span
                  v-if="memory.ticketTemplate === tpl.id"
                  class="w-5 h-5 rounded-full bg-[#FD3C15] text-[#171717] flex items-center justify-center shrink-0"
                >
                  <Check class="w-3 h-3 stroke-[3]" />
                </span>
              </div>
              <p class="text-[11px] text-[#C2BAB0] mt-0.5 leading-snug">
                {{ tpl.tagline }}
              </p>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="confirmDelete"
      class="fixed inset-0 z-50 m-0 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      @click="confirmDelete = false"
    >
      <div
        class="w-full max-w-sm rounded-3xl bg-[#1F1E1C] border border-[#36332F] p-6 space-y-5 shadow-2xl"
        @click.stop
      >
        <div class="space-y-1.5">
          <h3 class="font-display font-extrabold text-2xl text-[#F8F7F4]">
            Delete this memory?
          </h3>
          <p class="text-sm text-[#C2BAB0] leading-relaxed">
            This will permanently remove your collectible ticket for
            <span class="text-[#F8F7F4] font-semibold">{{ title }}</span>.
          </p>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            :disabled="deleting"
            class="flex-1 min-h-[44px] rounded-full bg-[#292724] border border-[#36332F] text-sm font-semibold text-[#F8F7F4] hover:bg-[#35322E] cursor-pointer"
            @click="confirmDelete = false"
          >
            Cancel
          </button>
          <button
            type="button"
            :disabled="deleting"
            class="flex-1 min-h-[44px] rounded-full bg-[#D94B4B] text-[#F8F7F4] text-sm font-bold hover:bg-[#C63D3D] cursor-pointer disabled:opacity-60"
            @click="handleConfirmDelete"
          >
            {{ deleting ? 'Deleting…' : 'Delete' }}
          </button>
        </div>
      </div>
    </div>

    <ExportTicketModal
      :open="exportOpen"
      :memory="memory"
      :movie="movie"
      @close="exportOpen = false"
      @notify="lobby.notify"
    />
  </div>
</template>
