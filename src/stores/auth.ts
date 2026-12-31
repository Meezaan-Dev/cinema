import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { User } from 'firebase/auth'
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth'

import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from '@/lib/firebase'
import {
  ensureUserProfile,
  sanitizeAvatarUrl,
  sanitizeFavoriteTheatres,
  sanitizeUsername,
  updateUserProfile,
} from '@/lib/memoriesService'
import {
  MAX_FAVORITE_THEATRES,
  type FavoriteTheatre,
  type TicketTemplate,
  type UserProfile,
} from '@/types'

export interface ProfileUpdates {
  displayName?: string
  username?: string
  avatarUrl?: string
  defaultTicketTemplate?: TicketTemplate
  favoriteTheatres?: FavoriteTheatre[]
}

let initialized = false
let unsubscribeAuth: (() => void) | null = null

export const useLobbyAuthStore = defineStore('lobby-auth', () => {
  const user = ref<User | null>(null)
  const profile = ref<UserProfile | null>(null)
  const authReady = ref(false)
  const signingIn = ref(false)
  const authError = ref<string | null>(null)

  function init() {
    if (initialized) return
    initialized = true

    void testFirestoreConnection()

    unsubscribeAuth = onAuthStateChanged(auth, async (nextUser) => {
      user.value = nextUser
      if (nextUser) {
        try {
          const loadedProfile = await ensureUserProfile(
            nextUser.uid,
            nextUser.displayName ||
              nextUser.email?.split('@')[0] ||
              'Cinephile',
          )
          profile.value = loadedProfile
        } catch (err) {
          console.error('Failed to load profile:', err)
          profile.value = {
            userId: nextUser.uid,
            displayName:
              nextUser.displayName ||
              nextUser.email?.split('@')[0] ||
              'Cinephile',
            username: '',
            avatarUrl: '',
            defaultTicketTemplate: 'classic_stub',
            favoriteTheatres: [],
            createdAt: null,
            updatedAt: null,
          }
        }
      } else {
        profile.value = null
      }
      authReady.value = true
    })
  }

  function dispose() {
    unsubscribeAuth?.()
    unsubscribeAuth = null
    initialized = false
  }

  async function signInWithGoogle() {
    signingIn.value = true
    authError.value = null
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (error) {
      const code = (error as { code?: string })?.code || ''
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        // User intentionally closed sign-in popup
      } else if (code === 'auth/popup-blocked') {
        authError.value =
          'Your browser blocked the sign-in popup. Please allow popups and try again.'
      } else {
        authError.value =
          'Could not sign in with Google right now. Please try again.'
      }
    } finally {
      signingIn.value = false
    }
  }

  async function signOut() {
    authError.value = null
    try {
      await firebaseSignOut(auth)
      profile.value = null
    } catch {
      authError.value = 'Could not sign out right now. Please try again.'
    }
  }

  async function saveProfileChanges(updates: ProfileUpdates) {
    if (!user.value) return
    const sanitizedFavorites =
      updates.favoriteTheatres !== undefined
        ? sanitizeFavoriteTheatres(updates.favoriteTheatres)
        : undefined
    const sanitizedUsername =
      updates.username !== undefined
        ? sanitizeUsername(updates.username)
        : undefined
    const sanitizedAvatar =
      updates.avatarUrl !== undefined
        ? sanitizeAvatarUrl(updates.avatarUrl)
        : undefined
    const fallbackName =
      user.value.displayName ||
      user.value.email?.split('@')[0] ||
      'Cinephile'

    await updateUserProfile(
      user.value.uid,
      {
        ...updates,
        ...(sanitizedUsername !== undefined
          ? { username: sanitizedUsername }
          : {}),
        ...(sanitizedAvatar !== undefined
          ? { avatarUrl: sanitizedAvatar }
          : {}),
        ...(sanitizedFavorites !== undefined
          ? { favoriteTheatres: sanitizedFavorites }
          : {}),
      },
      fallbackName,
    )

    if (profile.value) {
      const prev = profile.value
      profile.value = {
        ...prev,
        displayName: updates.displayName?.trim() || prev.displayName,
        username:
          sanitizedUsername !== undefined
            ? sanitizedUsername
            : prev.username,
        avatarUrl:
          sanitizedAvatar !== undefined ? sanitizedAvatar : prev.avatarUrl,
        defaultTicketTemplate:
          updates.defaultTicketTemplate || prev.defaultTicketTemplate,
        favoriteTheatres:
          sanitizedFavorites !== undefined
            ? sanitizedFavorites
            : prev.favoriteTheatres,
        updatedAt: new Date(),
      }
    }
  }

  async function addFavoriteTheatre(
    theatre: FavoriteTheatre,
  ): Promise<'added' | 'exists' | 'full'> {
    if (!user.value) return 'exists'
    const cinemaName = theatre.cinemaName.trim().slice(0, 100)
    const cinemaLocation = theatre.cinemaLocation.trim().slice(0, 100)
    if (!cinemaName) return 'exists'

    const current = profile.value?.favoriteTheatres || []
    const key = `${cinemaName.toLowerCase()}|${cinemaLocation.toLowerCase()}`
    if (
      current.some(
        (t) =>
          `${t.cinemaName.trim().toLowerCase()}|${t.cinemaLocation.trim().toLowerCase()}` ===
          key,
      )
    ) {
      return 'exists'
    }
    if (current.length >= MAX_FAVORITE_THEATRES) {
      return 'full'
    }
    const next = [...current, { cinemaName, cinemaLocation }]
    await saveProfileChanges({ favoriteTheatres: next })
    return 'added'
  }

  function clearAuthError() {
    authError.value = null
  }

  return {
    user,
    profile,
    authReady,
    signingIn,
    authError,
    init,
    dispose,
    signInWithGoogle,
    signOut,
    saveProfileChanges,
    addFavoriteTheatre,
    clearAuthError,
  }
})
