<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Camera,
  Check,
  LogOut,
  MapPin,
  Plus,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-vue-next'

import {
  MAX_FAVORITE_THEATRES,
  TICKET_TEMPLATES,
  type CinemaMemory,
  type FavoriteTheatre,
  type TicketTemplate,
} from '@/types'
import { getFriendlyFirestoreError } from '@/lib/firebase'
import { sanitizeUsername } from '@/lib/memoriesService'
import { getTmdbImageUrl } from '@/lib/tmdb'
import ArtworkImage from './ArtworkImage.vue'
import TmdbAttribution from './TmdbAttribution.vue'
import { useLobbyActions } from '@/composables/useLobbyActions'

const DEFAULT_AVATAR = '/images/default-avatar.jpg'
const MAX_AVATAR_DATA_URL_LENGTH = 135000

const router = useRouter()
const { auth, lobby } = useLobbyActions()

const settingsOpen = ref(false)
const draftName = ref('')
const draftUsername = ref('')
const draftAvatar = ref('')
const draftTemplate = ref<TicketTemplate>('classic_stub')
const draftFavorites = ref<FavoriteTheatre[]>([])
const favName = ref('')
const favLocation = ref('')
const favError = ref<string | null>(null)
const avatarBusy = ref(false)
const saving = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

const isAuthenticated = computed(() => Boolean(auth.user))
const savedFavorites = computed(() => auth.profile?.favoriteTheatres || [])
const memories = computed<CinemaMemory[]>(() => lobby.memories)
const moviesById = computed(() => lobby.moviesById)
const effectiveAvatarUrl = computed(
  () => auth.profile?.avatarUrl || auth.user?.photoURL || null,
)

async function compressImageToAvatarDataUrl(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WebP image.')
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick a photo under 8 MB.')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not read that image file.'))
      el.src = objectUrl
    })

    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.')
    }

    const minSide = Math.min(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
    )
    const sx = ((img.naturalWidth || img.width) - minSide) / 2
    const sy = ((img.naturalHeight || img.height) - minSide) / 2
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)

    let dataUrl = canvas.toDataURL('image/jpeg', 0.8)
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.62)
    }
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      throw new Error(
        'Image is still too large after compression. Try another photo.',
      )
    }
    return dataUrl
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

watch(settingsOpen, (open, _prev, onCleanup) => {
  if (!open) return
  const prev = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  onCleanup(() => {
    document.body.style.overflow = prev
  })
})

const stats = computed(() => {
  const list = memories.value
  const totalMemories = list.length
  const uniqueVisitKeys = new Set(
    list.map((m) => `${m.watchedAt}|${m.cinemaName.trim().toLowerCase()}`),
  )
  const imaxVisits = list.filter((m) => m.viewingFormat === 'IMAX').length
  const uniqueCinemas = new Set(
    list.map((m) => m.cinemaName.trim().toLowerCase()).filter(Boolean),
  )
  return {
    totalMemories,
    cinemaVisits: uniqueVisitKeys.size,
    imaxVisits,
    cinemasVisited: uniqueCinemas.size,
  }
})

function openSettings() {
  draftName.value = auth.profile?.displayName || ''
  draftUsername.value = auth.profile?.username || ''
  draftAvatar.value = auth.profile?.avatarUrl || ''
  draftTemplate.value = auth.profile?.defaultTicketTemplate || 'classic_stub'
  draftFavorites.value = [...(auth.profile?.favoriteTheatres || [])]
  favName.value = ''
  favLocation.value = ''
  favError.value = null
  settingsOpen.value = true
}

function notify(message: string) {
  lobby.notify(message)
}

function onSignIn() {
  void auth.signInWithGoogle()
}

function onSignOut() {
  void auth.signOut()
}

function onSelectMemory(memory: CinemaMemory) {
  void router.push(`/memory/${memory.id}`)
}

async function handleAvatarFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  avatarBusy.value = true
  try {
    const compressed = await compressImageToAvatarDataUrl(file)
    if (settingsOpen.value) {
      draftAvatar.value = compressed
      notify('Photo ready — tap Save preferences to apply')
    } else {
      await auth.saveProfileChanges({ avatarUrl: compressed })
      notify('Profile photo updated')
    }
  } catch (err) {
    notify(getFriendlyFirestoreError(err, 'Could not update profile photo'))
  } finally {
    avatarBusy.value = false
  }
}

function handleAddDraftFavorite() {
  const cleanName = favName.value.trim().slice(0, 100)
  const cleanLocation = favLocation.value.trim().slice(0, 100)
  if (!cleanName) {
    favError.value = 'Enter a theatre name first.'
    return
  }
  if (draftFavorites.value.length >= MAX_FAVORITE_THEATRES) {
    favError.value = `You can save up to ${MAX_FAVORITE_THEATRES} favourite theatres.`
    return
  }
  const key = `${cleanName.toLowerCase()}|${cleanLocation.toLowerCase()}`
  const exists = draftFavorites.value.some(
    (t) =>
      `${t.cinemaName.trim().toLowerCase()}|${t.cinemaLocation.trim().toLowerCase()}` ===
      key,
  )
  if (exists) {
    favError.value = 'That theatre and branch are already saved.'
    return
  }
  draftFavorites.value = [
    ...draftFavorites.value,
    { cinemaName: cleanName, cinemaLocation: cleanLocation },
  ]
  favName.value = ''
  favLocation.value = ''
  favError.value = null
}

function handleRemoveDraftFavorite(index: number) {
  draftFavorites.value = draftFavorites.value.filter((_, idx) => idx !== index)
  favError.value = null
}

async function handleSaveSettings() {
  const clean = draftName.value.trim()
  if (!clean) {
    notify('Display name cannot be empty')
    return
  }

  const cleanUsername = sanitizeUsername(draftUsername.value)

  let nextFavorites = draftFavorites.value
  const pendingName = favName.value.trim().slice(0, 100)
  const pendingLocation = favLocation.value.trim().slice(0, 100)
  if (pendingName && nextFavorites.length < MAX_FAVORITE_THEATRES) {
    const pendingKey = `${pendingName.toLowerCase()}|${pendingLocation.toLowerCase()}`
    const alreadyExists = nextFavorites.some(
      (t) =>
        `${t.cinemaName.trim().toLowerCase()}|${t.cinemaLocation.trim().toLowerCase()}` ===
        pendingKey,
    )
    if (!alreadyExists) {
      nextFavorites = [
        ...nextFavorites,
        { cinemaName: pendingName, cinemaLocation: pendingLocation },
      ]
    }
  }

  saving.value = true
  try {
    await auth.saveProfileChanges({
      displayName: clean,
      username: cleanUsername,
      avatarUrl: draftAvatar.value,
      defaultTicketTemplate: draftTemplate.value,
      favoriteTheatres: nextFavorites,
    })
    settingsOpen.value = false
    notify('Profile preferences saved')
  } catch (err) {
    notify(getFriendlyFirestoreError(err, 'Could not save profile changes'))
  } finally {
    saving.value = false
  }
}

function handleUsernameInput(e: Event) {
  const value = (e.target as HTMLInputElement).value
  draftUsername.value = value.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '')
}

const shownAvatar = computed(() => effectiveAvatarUrl.value || DEFAULT_AVATAR)
const settingsAvatarPreview = computed(
  () => draftAvatar.value || effectiveAvatarUrl.value || DEFAULT_AVATAR,
)
</script>

<template>
  <div
    v-if="!isAuthenticated"
    class="py-12 flex flex-col items-center text-center space-y-5 max-w-md mx-auto"
  >
    <img
      :src="DEFAULT_AVATAR"
      alt="LOBBY. collector emblem"
      class="w-24 h-24 rounded-full object-cover border border-[#36332F]"
    />
    <div class="space-y-2">
      <h1 class="font-display font-extrabold text-3xl text-[#F8F7F4]">
        Your collector profile
      </h1>
      <p class="text-sm text-[#C2BAB0] leading-relaxed">
        Sign in with Google to keep your cinema stats, username, custom photo,
        and ticket preferences synced across devices.
      </p>
    </div>
    <button
      type="button"
      :disabled="auth.signingIn"
      class="min-h-[48px] px-7 rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm hover:bg-[#FF5836] transition-colors cursor-pointer disabled:opacity-60"
      @click="onSignIn"
    >
      {{ auth.signingIn ? 'Signing in…' : 'Sign in with Google' }}
    </button>
    <div class="w-full pt-4 text-left space-y-2.5">
      <h2 class="font-display font-extrabold text-xl text-[#F8F7F4] px-1">
        About &amp; Credits
      </h2>
      <TmdbAttribution variant="card" />
    </div>
  </div>

  <div v-else class="space-y-8 pb-8">
    <input
      ref="fileInputRef"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      class="hidden"
      @change="handleAvatarFileSelected"
    />

    <div class="flex items-center justify-between gap-5 pt-1">
      <div class="flex items-center gap-4 sm:gap-5 min-w-0">
        <button
          type="button"
          :disabled="avatarBusy"
          class="relative group shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
          aria-label="Change profile photo"
          @click="fileInputRef?.click()"
        >
          <img
            :src="shownAvatar"
            :alt="auth.profile?.displayName || 'Collector'"
            referrerpolicy="no-referrer"
            class="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-[#FD3C15]/70"
          />
          <span
            class="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#FD3C15] text-[#171717] border-2 border-[#171717] flex items-center justify-center shadow-md group-hover:scale-105 transition-transform"
          >
            <Camera class="w-3.5 h-3.5" />
          </span>
        </button>

        <div class="min-w-0">
          <h1
            class="font-display font-extrabold text-3xl sm:text-4xl text-[#F8F7F4] leading-none truncate"
          >
            {{ auth.profile?.displayName || 'Cinephile' }}
          </h1>
          <p
            v-if="auth.profile?.username"
            class="font-mono-archival text-xs text-[#FD3C15] truncate mt-1.5"
          >
            @{{ auth.profile.username }}
          </p>
          <button
            v-else
            type="button"
            class="text-xs text-[#C2BAB0] hover:text-[#FD3C15] transition-colors mt-1.5 cursor-pointer"
            @click="openSettings"
          >
            + Add username
          </button>
        </div>
      </div>

      <button
        type="button"
        class="min-h-[44px] px-4 rounded-full bg-[#1F1E1C] border border-[#36332F] text-[#F8F7F4] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#292724] transition-colors shrink-0 cursor-pointer"
        aria-label="Profile settings"
        @click="openSettings"
      >
        <Settings class="w-4 h-4 text-[#FD3C15]" />
        <span class="hidden sm:inline">Preferences</span>
      </button>
    </div>

    <section class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
      <div
        class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-4 sm:p-5 space-y-1"
      >
        <p
          class="font-display font-extrabold text-3xl sm:text-4xl leading-none tabular-nums text-[#FD3C15]"
        >
          {{ stats.totalMemories }}
        </p>
        <p class="text-xs text-[#C2BAB0]">Total memories</p>
      </div>
      <div
        class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-4 sm:p-5 space-y-1"
      >
        <p
          class="font-display font-extrabold text-3xl sm:text-4xl leading-none tabular-nums text-[#F8F7F4]"
        >
          {{ stats.cinemaVisits }}
        </p>
        <p class="text-xs text-[#C2BAB0]">Cinema visits</p>
      </div>
      <div
        class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-4 sm:p-5 space-y-1"
      >
        <p
          class="font-display font-extrabold text-3xl sm:text-4xl leading-none tabular-nums text-[#F8F7F4]"
        >
          {{ stats.imaxVisits }}
        </p>
        <p class="text-xs text-[#C2BAB0]">IMAX visits</p>
      </div>
      <div
        class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-4 sm:p-5 space-y-1"
      >
        <p
          class="font-display font-extrabold text-3xl sm:text-4xl leading-none tabular-nums text-[#F8F7F4]"
        >
          {{ stats.cinemasVisited }}
        </p>
        <p class="text-xs text-[#C2BAB0]">Cinemas visited</p>
      </div>
    </section>

    <section class="space-y-3">
      <div class="flex items-center justify-between px-1 gap-3">
        <div class="flex items-baseline gap-2.5 min-w-0">
          <h2
            class="font-display font-extrabold text-2xl text-[#F8F7F4] truncate"
          >
            Favourite Theatres
          </h2>
          <span
            class="font-mono-archival text-xs text-[#8E867D] tabular-nums shrink-0"
          >
            {{ savedFavorites.length }}/{{ MAX_FAVORITE_THEATRES }}
          </span>
        </div>
        <button
          type="button"
          class="min-h-[38px] px-3.5 rounded-full bg-[#1F1E1C] border border-[#36332F] text-xs font-semibold text-[#FD3C15] hover:bg-[#292724] transition-colors shrink-0 cursor-pointer"
          @click="openSettings"
        >
          {{ savedFavorites.length === 0 ? 'Add' : 'Manage' }}
        </button>
      </div>

      <div
        v-if="savedFavorites.length === 0"
        class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-5 flex items-start gap-3"
      >
        <Star class="w-4 h-4 text-[#FD3C15] shrink-0 mt-0.5" />
        <p class="text-xs text-[#C2BAB0] leading-relaxed">
          Save up to {{ MAX_FAVORITE_THEATRES }} favourite cinemas and branches
          so you can fill them in one tap when logging a film.
        </p>
      </div>
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div
          v-for="(theatre, idx) in savedFavorites"
          :key="`${theatre.cinemaName}-${theatre.cinemaLocation}-${idx}`"
          class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] px-4 py-3 flex items-center gap-3 min-w-0"
        >
          <MapPin class="w-4 h-4 text-[#FD3C15] shrink-0" />
          <div class="min-w-0">
            <p class="text-sm font-bold text-[#F8F7F4] truncate">
              {{ theatre.cinemaName }}
            </p>
            <p
              v-if="theatre.cinemaLocation"
              class="text-xs text-[#C2BAB0] truncate"
            >
              {{ theatre.cinemaLocation }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="space-y-4">
      <div class="flex items-center justify-between px-1">
        <h2 class="font-display font-extrabold text-2xl text-[#F8F7F4]">
          Collection Shelf
        </h2>
        <span
          class="font-mono-archival text-xs text-[#8E867D] tabular-nums"
        >
          {{ memories.length }}
        </span>
      </div>

      <div
        v-if="memories.length === 0"
        class="rounded-3xl bg-[#1F1E1C] border border-[#36332F] p-8 text-center"
      >
        <p class="text-sm text-[#C2BAB0]">
          Your collected movie posters will appear here once you log your first
          film.
        </p>
      </div>
      <div v-else class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
        <button
          v-for="mem in memories.slice(0, 12)"
          :key="mem.id"
          type="button"
          class="group aspect-[2/3] rounded-xl overflow-hidden border border-[#36332F] bg-[#1F1E1C] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FD3C15]"
          :title="`${moviesById[mem.tmdbMovieId]?.title || `Film #${mem.tmdbMovieId}`} · ${mem.cinemaName}`"
          @click="onSelectMemory(mem)"
        >
          <ArtworkImage
            :src="
              getTmdbImageUrl(
                moviesById[mem.tmdbMovieId]?.posterPath,
                'w342',
              )
            "
            :alt="moviesById[mem.tmdbMovieId]?.title || `Film #${mem.tmdbMovieId}`"
            :fallback-title="
              moviesById[mem.tmdbMovieId]?.title || `Film #${mem.tmdbMovieId}`
            "
            class="w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-300"
          />
        </button>
      </div>
    </section>

    <section class="space-y-3">
      <h2 class="font-display font-extrabold text-2xl text-[#F8F7F4] px-1">
        About &amp; Credits
      </h2>
      <TmdbAttribution variant="card" />
    </section>

    <div
      class="pt-2 border-t border-[#36332F] flex items-center justify-between"
    >
      <p class="text-xs text-[#8E867D]">
        Default ticket:
        <span class="text-[#C2BAB0] font-medium">
          {{
            TICKET_TEMPLATES.find(
              (t) => t.id === auth.profile?.defaultTicketTemplate,
            )?.name || 'Classic Stub'
          }}
        </span>
      </p>
      <button
        type="button"
        class="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-full text-xs font-semibold text-[#C2BAB0] hover:text-[#F8F7F4] hover:bg-[#1F1E1C] transition-colors cursor-pointer"
        @click="onSignOut"
      >
        <LogOut class="w-3.5 h-3.5" />
        Sign out
      </button>
    </div>

    <Teleport to="body">
      <div
        v-if="settingsOpen"
        class="fixed inset-0 z-50 m-0 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Profile preferences"
        @click="settingsOpen = false"
      >
        <div
          class="w-full max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#121211] border border-[#36332F] shadow-2xl overflow-hidden animate-sheet-up"
          @click.stop
        >
          <div class="sm:hidden pt-2.5 flex justify-center shrink-0">
            <div class="w-10 h-1 rounded-full bg-[#36332F]" />
          </div>

          <div
            class="px-5 sm:px-6 pt-3 pb-4 border-b border-[#36332F] flex items-center justify-between shrink-0"
          >
            <h3 class="font-display font-extrabold text-2xl text-[#F8F7F4]">
              Preferences
            </h3>
            <button
              type="button"
              class="w-10 h-10 rounded-full bg-[#1F1E1C] border border-[#36332F] flex items-center justify-center text-[#C2BAB0] hover:text-[#F8F7F4] active:scale-95 transition-all cursor-pointer"
              aria-label="Close preferences"
              @click="settingsOpen = false"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <div
            class="flex-1 overflow-y-auto sheet-scroll px-5 sm:px-6 py-5 space-y-5"
          >
            <div class="flex items-center gap-4">
              <img
                :src="settingsAvatarPreview"
                alt="Profile preview"
                referrerpolicy="no-referrer"
                class="w-16 h-16 rounded-full object-cover border-2 border-[#FD3C15]/60 shrink-0"
              />
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  :disabled="avatarBusy"
                  class="min-h-[40px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-xs font-semibold text-[#F8F7F4] inline-flex items-center gap-1.5 hover:border-[#FD3C15] transition-colors cursor-pointer disabled:opacity-60"
                  @click="fileInputRef?.click()"
                >
                  <Camera class="w-3.5 h-3.5 text-[#FD3C15]" />
                  {{ avatarBusy ? 'Processing…' : 'Upload photo' }}
                </button>
                <button
                  v-if="draftAvatar"
                  type="button"
                  class="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#C2BAB0] hover:text-[#FF9E9E] transition-colors cursor-pointer"
                  @click="draftAvatar = ''"
                >
                  Remove
                </button>
              </div>
            </div>

            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[#C2BAB0]">
                Display name
              </span>
              <input
                v-model="draftName"
                type="text"
                maxlength="60"
                class="w-full min-h-[46px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] focus:outline-none focus:border-[#FD3C15]"
              />
            </label>

            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[#C2BAB0]">
                Username
                <span class="font-normal text-[#8E867D]">(optional)</span>
              </span>
              <div class="relative">
                <span
                  class="absolute left-4 top-1/2 -translate-y-1/2 text-[#FD3C15] font-mono-archival text-sm select-none"
                >
                  @
                </span>
                <input
                  :value="draftUsername"
                  type="text"
                  maxlength="30"
                  autocapitalize="none"
                  autocorrect="off"
                  placeholder="yourhandle"
                  class="w-full min-h-[46px] pl-9 pr-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] font-mono-archival focus:outline-none focus:border-[#FD3C15]"
                  @input="handleUsernameInput"
                />
              </div>
            </label>

            <div class="space-y-2">
              <span class="text-xs font-semibold text-[#C2BAB0] block">
                Default ticket style
              </span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  v-for="tpl in TICKET_TEMPLATES"
                  :key="tpl.id"
                  type="button"
                  class="min-h-[44px] p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2"
                  :class="
                    draftTemplate === tpl.id
                      ? 'bg-[#292724] border-[#FD3C15]'
                      : 'bg-[#1F1E1C] border-[#36332F]'
                  "
                  @click="draftTemplate = tpl.id"
                >
                  <span class="text-xs font-bold text-[#F8F7F4] truncate">
                    {{ tpl.name }}
                  </span>
                  <Check
                    v-if="draftTemplate === tpl.id"
                    class="w-3.5 h-3.5 text-[#FD3C15] shrink-0"
                  />
                </button>
              </div>
            </div>

            <div class="space-y-2.5 pt-1 border-t border-[#36332F]/80">
              <div class="flex items-center justify-between pt-2">
                <span class="text-xs font-semibold text-[#F8F7F4]">
                  Favourite theatres
                </span>
                <span
                  class="font-mono-archival text-[11px] text-[#8E867D] tabular-nums"
                >
                  {{ draftFavorites.length }}/{{ MAX_FAVORITE_THEATRES }}
                </span>
              </div>

              <div v-if="draftFavorites.length > 0" class="space-y-2">
                <div
                  v-for="(theatre, idx) in draftFavorites"
                  :key="`${theatre.cinemaName}-${theatre.cinemaLocation}-${idx}`"
                  class="pl-3.5 pr-1.5 py-1.5 rounded-xl bg-[#1F1E1C] border border-[#36332F] flex items-center justify-between gap-2"
                >
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-[#F8F7F4] truncate">
                      {{ theatre.cinemaName }}
                    </p>
                    <p
                      v-if="theatre.cinemaLocation"
                      class="text-[11px] text-[#C2BAB0] truncate"
                    >
                      {{ theatre.cinemaLocation }}
                    </p>
                  </div>
                  <button
                    type="button"
                    class="w-10 h-10 rounded-lg flex items-center justify-center text-[#8E867D] hover:text-[#FF9E9E] hover:bg-[#292724] transition-colors shrink-0 cursor-pointer"
                    :aria-label="`Remove ${theatre.cinemaName}`"
                    @click="handleRemoveDraftFavorite(idx)"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                v-if="draftFavorites.length < MAX_FAVORITE_THEATRES"
                class="space-y-2 pt-1"
              >
                <div class="grid grid-cols-1 gap-2">
                  <input
                    v-model="favName"
                    type="text"
                    maxlength="100"
                    enterkeyhint="next"
                    placeholder="Theatre name (e.g. Ster-Kinekor, Alamo)"
                    class="w-full min-h-[46px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15]"
                    @input="favError = null"
                    @keydown.enter.prevent="handleAddDraftFavorite"
                  />
                  <div class="flex gap-2">
                    <input
                      v-model="favLocation"
                      type="text"
                      maxlength="100"
                      enterkeyhint="done"
                      placeholder="Branch or location (optional)"
                      class="flex-1 min-w-0 min-h-[46px] px-4 rounded-xl bg-[#1F1E1C] border border-[#36332F] text-base sm:text-sm text-[#F8F7F4] placeholder:text-[#8E867D] focus:outline-none focus:border-[#FD3C15]"
                      @input="favError = null"
                      @keydown.enter.prevent="handleAddDraftFavorite"
                    />
                    <button
                      type="button"
                      class="min-h-[46px] px-4 rounded-xl bg-[#292724] border border-[#FD3C15]/50 text-[#FD3C15] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#35322E] active:scale-95 transition-all shrink-0 cursor-pointer"
                      @click="handleAddDraftFavorite"
                    >
                      <Plus class="w-4 h-4" />
                      Add
                    </button>
                  </div>
                </div>
                <p
                  v-if="favError"
                  class="text-[11px] font-medium text-[#FF9E9E]"
                >
                  {{ favError }}
                </p>
              </div>
              <p v-else class="text-[11px] text-[#8E867D]">
                Maximum of {{ MAX_FAVORITE_THEATRES }} favourites reached.
                Remove one to add another.
              </p>
            </div>
          </div>

          <div
            class="px-5 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#36332F] bg-[#121211] shrink-0"
          >
            <button
              type="button"
              :disabled="saving || avatarBusy"
              class="w-full min-h-[48px] rounded-full bg-[#FD3C15] text-[#171717] font-bold text-sm hover:bg-[#FF5836] transition-colors cursor-pointer disabled:opacity-60"
              @click="handleSaveSettings"
            >
              {{ saving ? 'Saving…' : 'Save preferences' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
