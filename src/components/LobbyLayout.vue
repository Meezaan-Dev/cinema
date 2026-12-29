<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  watch,
} from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { Compass, LayoutGrid, Plus, User } from 'lucide-vue-next'

import type {
  AppTab,
  CinemaMemoryInput,
} from '@/types'
import BrandMark from '@/components/BrandMark.vue'
import TmdbAttribution from '@/components/TmdbAttribution.vue'
import AddMemorySheet from '@/components/AddMemorySheet.vue'
import { useLobbyAuthStore } from '@/stores/auth'
import { useLobbyStore } from '@/stores/lobby'
import { useLobbyActions } from '@/composables/useLobbyActions'

const route = useRoute()
const router = useRouter()
const auth = useLobbyAuthStore()
const lobby = useLobbyStore()
const { openAddMemory } = useLobbyActions()

const activeTab = computed<Exclude<AppTab, 'legal'> | null>(() => {
  const path = route.path.replace(/\/+$/, '') || '/'
  if (path === '/') return 'gallery'
  if (path.startsWith('/discover')) return 'discover'
  if (path.startsWith('/profile')) return 'profile'
  return null
})

const previousLobbyPath = ref('/')
provide('lobbyLegalBack', previousLobbyPath)

watch(
  () => route.path,
  (path) => {
    if (activeTab.value) {
      previousLobbyPath.value = path
    }
  },
  { immediate: true },
)

watch(
  () => lobby.sheetOpen,
  (open, _prev, onCleanup) => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    onCleanup(() => {
      document.body.style.overflow = prev
    })
  },
)

watch(
  () => [auth.authReady, auth.user?.uid] as const,
  ([ready, uid]) => {
    if (!ready) return
    lobby.bindUser(uid || null)
  },
  { immediate: true },
)

onMounted(() => {
  auth.init()
})

onBeforeUnmount(() => {
  lobby.reset()
  auth.dispose()
})

function navigateTab(tab: Exclude<AppTab, 'legal'>) {
  const target =
    tab === 'gallery'
      ? '/'
      : tab === 'discover'
        ? '/discover'
        : '/profile'
  void router.push(target)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function openLegal() {
  void router.push('/legal')
}

async function handleSaveCreate(input: CinemaMemoryInput) {
  if (!auth.user) throw new Error('Please sign in first.')
  const newId = await lobby.createMemory(
    auth.user.uid,
    auth.profile?.displayName || auth.user.displayName || 'Cinephile',
    input,
  )
  lobby.notify('Saved to The Collection')
  lobby.closeSheet()
  void router.push(`/memory/${newId}`)
}

async function handleSaveEdit(
  memoryId: string,
  updates: Partial<Omit<CinemaMemoryInput, 'tmdbMovieId'>>,
) {
  if (!auth.user) throw new Error('Please sign in first.')
  await lobby.updateMemory(auth.user.uid, memoryId, updates)
  lobby.notify('Memory updated')
}

const capsuleIndex = computed(() => {
  if (activeTab.value === 'discover') return 1
  if (activeTab.value === 'profile') return 2
  return 0
})

const showCapsule = computed(() => activeTab.value !== null)
</script>

<template>
  <div
    class="lobby-root min-h-[100dvh] bg-[#171717] text-[#F8F7F4] flex flex-col"
  >
    <header
      class="sticky top-0 z-30 bg-[#171717]/88 backdrop-blur-xl border-b border-[#36332F]/60 pt-safe"
    >
      <div
        class="max-w-6xl mx-auto px-5 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-6 sm:gap-10"
      >
        <button
          type="button"
          class="whitespace-nowrap shrink-0 py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15] rounded-lg active:opacity-80 transition-opacity"
          aria-label="LOBBY. home"
          @click="navigateTab('gallery')"
        >
          <BrandMark />
        </button>

        <nav
          class="hidden md:flex items-center gap-9 text-sm font-semibold"
          aria-label="Primary navigation"
        >
          <button
            v-for="item in [
              { id: 'gallery' as const, label: 'Gallery' },
              { id: 'discover' as const, label: 'Discover' },
              { id: 'profile' as const, label: 'Profile' },
            ]"
            :key="item.id"
            type="button"
            class="py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2"
            :class="
              activeTab === item.id
                ? 'text-[#FD3C15] border-[#FD3C15]'
                : 'text-[#C2BAB0] border-transparent hover:text-[#F8F7F4]'
            "
            @click="navigateTab(item.id)"
          >
            {{ item.label }}
          </button>
        </nav>

        <div class="flex items-center shrink-0">
          <button
            type="button"
            class="md:hidden w-11 h-11 rounded-full bg-[#FD3C15] text-[#171717] flex items-center justify-center shadow-[0_4px_14px_rgba(253,60,21,0.3)] hover:bg-[#FF5836] active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15] focus-visible:ring-offset-2 focus-visible:ring-offset-[#171717]"
            aria-label="Saw it? Save it."
            @click="openAddMemory()"
          >
            <Plus class="w-5 h-5 stroke-[2.6]" />
          </button>
          <button
            type="button"
            class="hidden md:inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-xs hover:bg-[#FF5836] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            @click="openAddMemory()"
          >
            <Plus class="w-4 h-4 stroke-[2.6]" />
            Saw it? Save it.
          </button>
        </div>
      </div>
    </header>

    <main
      class="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-10 pb-8 md:pb-10"
    >
      <div
        v-if="!auth.authReady"
        class="py-24 flex items-center justify-center"
      >
        <div
          class="w-8 h-8 rounded-full border-2 border-[#FD3C15] border-t-transparent animate-spin"
        />
      </div>
      <RouterView v-else />
    </main>

    <TmdbAttribution variant="footer" @open-legal="openLegal" />

    <nav
      class="md:hidden fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] inset-x-4 z-40 flex justify-center pointer-events-none"
      aria-label="Mobile navigation"
    >
      <div
        class="pointer-events-auto relative w-full max-w-[336px] rounded-full bg-[#121211]/82 backdrop-blur-2xl border border-white/12 shadow-[0_14px_38px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)] p-1.5"
      >
        <div class="relative grid grid-cols-3">
          <div
            aria-hidden="true"
            class="absolute inset-y-0 left-0 w-1/3 rounded-full bg-[#292724]/95 border border-[#FD3C15]/30 shadow-[0_2px_12px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
            :class="
              showCapsule ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
            "
            :style="{ transform: `translateX(${capsuleIndex * 100}%)` }"
          />

          <button
            type="button"
            class="relative z-10 flex flex-col items-center justify-center gap-1 min-h-[50px] py-1.5 rounded-full transition-colors duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
            :class="
              activeTab === 'gallery'
                ? 'text-[#FD3C15]'
                : 'text-[#C2BAB0] hover:text-[#F8F7F4]'
            "
            @click="navigateTab('gallery')"
          >
            <span
              class="transition-transform duration-200"
              :class="activeTab === 'gallery' ? 'scale-105' : ''"
            >
              <LayoutGrid class="w-[19px] h-[19px]" />
            </span>
            <span class="text-[10px] font-semibold tracking-tight leading-none">
              Gallery
            </span>
          </button>
          <button
            type="button"
            class="relative z-10 flex flex-col items-center justify-center gap-1 min-h-[50px] py-1.5 rounded-full transition-colors duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
            :class="
              activeTab === 'discover'
                ? 'text-[#FD3C15]'
                : 'text-[#C2BAB0] hover:text-[#F8F7F4]'
            "
            @click="navigateTab('discover')"
          >
            <span
              class="transition-transform duration-200"
              :class="activeTab === 'discover' ? 'scale-105' : ''"
            >
              <Compass class="w-[19px] h-[19px]" />
            </span>
            <span class="text-[10px] font-semibold tracking-tight leading-none">
              Discover
            </span>
          </button>
          <button
            type="button"
            class="relative z-10 flex flex-col items-center justify-center gap-1 min-h-[50px] py-1.5 rounded-full transition-colors duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
            :class="
              activeTab === 'profile'
                ? 'text-[#FD3C15]'
                : 'text-[#C2BAB0] hover:text-[#F8F7F4]'
            "
            @click="navigateTab('profile')"
          >
            <span
              class="transition-transform duration-200"
              :class="activeTab === 'profile' ? 'scale-105' : ''"
            >
              <User class="w-[19px] h-[19px]" />
            </span>
            <span class="text-[10px] font-semibold tracking-tight leading-none">
              Profile
            </span>
          </button>
        </div>
      </div>
    </nav>

    <AddMemorySheet
      :open="lobby.sheetOpen"
      :initial-movie="lobby.sheetInitialMovie"
      :editing-memory="lobby.editingMemory"
      :default-template="auth.profile?.defaultTicketTemplate || 'classic_stub'"
      :favorite-theatres="auth.profile?.favoriteTheatres || []"
      :save-favorite-theatre="auth.addFavoriteTheatre"
      :close="lobby.closeSheet"
      :save-create="handleSaveCreate"
      :save-edit="handleSaveEdit"
    />

    <div
      v-if="lobby.toast"
      class="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-2rem)] px-5 py-2.5 rounded-full bg-[#292724] border border-[#FD3C15]/50 text-[#F8F7F4] text-xs font-semibold shadow-2xl text-center"
      role="status"
    >
      {{ lobby.toast }}
    </div>
  </div>
</template>
