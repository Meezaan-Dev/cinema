import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'

import { db, handleFirestoreError, OperationType } from './firebase'
import {
  MAX_FAVORITE_THEATRES,
  type CinemaMemory,
  type CinemaMemoryInput,
  type FavoriteTheatre,
  type Occasion,
  type TicketTemplate,
  type UserProfile,
  type ViewingFormat,
} from '@/types'

const VALID_TEMPLATES = new Set<TicketTemplate>([
  'classic_stub',
  'premiere',
  'vhs_edition',
  'cinematic',
])
const VALID_FORMATS = new Set<ViewingFormat>([
  '2D',
  '3D',
  'IMAX',
  '4DX',
  'Prestige',
  'Other',
  '',
])
const VALID_OCCASIONS = new Set<Occasion>([
  'Solo',
  'Date night',
  'Friends',
  'Family',
  'Special occasion',
  '',
])
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate()
  if (val instanceof Date) return val
  return null
}

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max)
}

function sanitizeTemplate(val: TicketTemplate): TicketTemplate {
  return VALID_TEMPLATES.has(val) ? val : 'classic_stub'
}

function sanitizeFormat(val: ViewingFormat): ViewingFormat {
  return VALID_FORMATS.has(val) ? val : ''
}

function sanitizeOccasion(val: Occasion): Occasion {
  return VALID_OCCASIONS.has(val) ? val : ''
}

function mapMemoryDoc(id: string, data: Record<string, unknown>): CinemaMemory {
  return {
    id,
    userId: String(data.userId || ''),
    tmdbMovieId: Number(data.tmdbMovieId || 0),
    cinemaName: String(data.cinemaName || ''),
    cinemaLocation: typeof data.cinemaLocation === 'string' ? data.cinemaLocation : '',
    watchedAt: String(data.watchedAt || ''),
    viewingFormat: sanitizeFormat((data.viewingFormat as ViewingFormat) || ''),
    occasion: sanitizeOccasion((data.occasion as Occasion) || ''),
    personalNote: typeof data.personalNote === 'string' ? data.personalNote : '',
    ticketTemplate: sanitizeTemplate((data.ticketTemplate as TicketTemplate) || 'classic_stub'),
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  }
}

export function sanitizeFavoriteTheatres(raw: unknown): FavoriteTheatre[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const cleaned: FavoriteTheatre[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const obj = item as { cinemaName?: unknown; cinemaLocation?: unknown }
    const cinemaName = typeof obj.cinemaName === 'string' ? clampString(obj.cinemaName, 100) : ''
    if (!cinemaName) continue
    const cinemaLocation =
      typeof obj.cinemaLocation === 'string' ? clampString(obj.cinemaLocation, 100) : ''
    const key = `${cinemaName.toLowerCase()}|${cinemaLocation.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    cleaned.push({ cinemaName, cinemaLocation })
    if (cleaned.length >= MAX_FAVORITE_THEATRES) break
  }
  return cleaned
}

export function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 30)
}

export function sanitizeAvatarUrl(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (
    trimmed.length <= 140000 &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return trimmed
  }
  if (trimmed.length <= 500 && trimmed.startsWith('https://')) {
    return trimmed
  }
  return ''
}

export async function ensureUserProfile(
  userId: string,
  fallbackDisplayName: string
): Promise<UserProfile> {
  const path = `users/${userId}`
  const ref = doc(db, 'users', userId)
  try {
    const snap = await getDoc(ref)
    if (snap.exists()) {
      const d = snap.data()
      return {
        userId: String(d.userId || userId),
        displayName: String(d.displayName || fallbackDisplayName || 'Cinephile'),
        username: sanitizeUsername(d.username),
        avatarUrl: sanitizeAvatarUrl(d.avatarUrl),
        defaultTicketTemplate: sanitizeTemplate(
          (d.defaultTicketTemplate as TicketTemplate) || 'classic_stub'
        ),
        favoriteTheatres: sanitizeFavoriteTheatres(d.favoriteTheatres),
        createdAt: toDateOrNull(d.createdAt),
        updatedAt: toDateOrNull(d.updatedAt),
      }
    }
    const cleanName = clampString(fallbackDisplayName || 'Cinephile', 60) || 'Cinephile'
    await setDoc(ref, {
      userId,
      displayName: cleanName,
      defaultTicketTemplate: 'classic_stub',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return {
      userId,
      displayName: cleanName,
      username: '',
      avatarUrl: '',
      defaultTicketTemplate: 'classic_stub',
      favoriteTheatres: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path)
  }
}

export async function updateUserProfile(
  userId: string,
  updates: {
    displayName?: string
    username?: string
    avatarUrl?: string
    defaultTicketTemplate?: TicketTemplate
    favoriteTheatres?: FavoriteTheatre[]
  },
  fallbackDisplayName = 'Cinephile'
): Promise<void> {
  const path = `users/${userId}`
  const ref = doc(db, 'users', userId)
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  }
  if (typeof updates.displayName === 'string') {
    const clean = clampString(updates.displayName, 60)
    if (!clean) throw new Error('Display name cannot be empty.')
    payload.displayName = clean
  }
  if (updates.username !== undefined) {
    payload.username = sanitizeUsername(updates.username)
  }
  if (updates.avatarUrl !== undefined) {
    payload.avatarUrl = sanitizeAvatarUrl(updates.avatarUrl)
  }
  if (updates.defaultTicketTemplate) {
    payload.defaultTicketTemplate = sanitizeTemplate(updates.defaultTicketTemplate)
  }
  if (updates.favoriteTheatres !== undefined) {
    payload.favoriteTheatres = sanitizeFavoriteTheatres(updates.favoriteTheatres)
  }
  try {
    const snap = await getDoc(ref)
    if (!snap.exists()) {
      const cleanName =
        typeof payload.displayName === 'string'
          ? payload.displayName
          : clampString(fallbackDisplayName || 'Cinephile', 60) || 'Cinephile'
      await setDoc(ref, {
        userId,
        displayName: cleanName,
        defaultTicketTemplate:
          (payload.defaultTicketTemplate as TicketTemplate) || 'classic_stub',
        ...(payload.username !== undefined ? { username: payload.username } : {}),
        ...(payload.avatarUrl !== undefined ? { avatarUrl: payload.avatarUrl } : {}),
        ...(payload.favoriteTheatres !== undefined
          ? { favoriteTheatres: payload.favoriteTheatres }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return
    }
    await updateDoc(ref, payload)
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

function sortMemories(items: CinemaMemory[]) {
  items.sort((a, b) => {
    if (a.watchedAt !== b.watchedAt) {
      return b.watchedAt.localeCompare(a.watchedAt)
    }
    const aTime = a.createdAt ? a.createdAt.getTime() : 0
    const bTime = b.createdAt ? b.createdAt.getTime() : 0
    return bTime - aTime
  })
  return items
}

export function subscribeToUserMemories(
  userId: string,
  onData: (memories: CinemaMemory[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const colPath = `users/${userId}/memories`
  const q = query(
    collection(db, 'users', userId, 'memories'),
    where('userId', '==', userId),
    limit(150)
  )
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        mapMemoryDoc(d.id, d.data() as Record<string, unknown>)
      )
      onData(sortMemories(items))
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath)
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)))
      }
    }
  )
}

export async function fetchUserMemoriesOnce(userId: string): Promise<CinemaMemory[]> {
  const colPath = `users/${userId}/memories`
  try {
    const q = query(
      collection(db, 'users', userId, 'memories'),
      where('userId', '==', userId),
      limit(150)
    )
    const snap = await getDocs(q)
    const items = snap.docs.map((d) => mapMemoryDoc(d.id, d.data() as Record<string, unknown>))
    return sortMemories(items)
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath)
  }
}

export async function createCinemaMemory(
  userId: string,
  fallbackDisplayName: string,
  input: CinemaMemoryInput
): Promise<string> {
  const cinemaName = clampString(input.cinemaName, 100)
  if (!cinemaName) throw new Error('Cinema name is required.')
  if (!DATE_REGEX.test(input.watchedAt)) {
    throw new Error('Please choose a valid date watched.')
  }
  const tmdbMovieId = Math.floor(Number(input.tmdbMovieId))
  if (!Number.isFinite(tmdbMovieId) || tmdbMovieId < 1 || tmdbMovieId > 100000000) {
    throw new Error('Please select a valid movie.')
  }

  // Ensure parent user document exists (Master Gate in Firestore rules)
  await ensureUserProfile(userId, fallbackDisplayName)

  const memRef = doc(collection(db, 'users', userId, 'memories'))
  const path = `users/${userId}/memories/${memRef.id}`
  try {
    await setDoc(memRef, {
      userId,
      tmdbMovieId,
      cinemaName,
      cinemaLocation: clampString(input.cinemaLocation || '', 100),
      watchedAt: input.watchedAt,
      viewingFormat: sanitizeFormat(input.viewingFormat),
      occasion: sanitizeOccasion(input.occasion),
      personalNote: clampString(input.personalNote || '', 600),
      ticketTemplate: sanitizeTemplate(input.ticketTemplate),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return memRef.id
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path)
  }
}

export async function updateCinemaMemory(
  userId: string,
  memoryId: string,
  updates: Partial<Omit<CinemaMemoryInput, 'tmdbMovieId'>>
): Promise<void> {
  const path = `users/${userId}/memories/${memoryId}`
  const ref = doc(db, 'users', userId, 'memories', memoryId)

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  }

  if (typeof updates.cinemaName === 'string') {
    const clean = clampString(updates.cinemaName, 100)
    if (!clean) throw new Error('Cinema name is required.')
    payload.cinemaName = clean
  }
  if (typeof updates.cinemaLocation === 'string') {
    payload.cinemaLocation = clampString(updates.cinemaLocation, 100)
  }
  if (typeof updates.watchedAt === 'string') {
    if (!DATE_REGEX.test(updates.watchedAt)) {
      throw new Error('Please choose a valid date watched.')
    }
    payload.watchedAt = updates.watchedAt
  }
  if (updates.viewingFormat !== undefined) {
    payload.viewingFormat = sanitizeFormat(updates.viewingFormat)
  }
  if (updates.occasion !== undefined) {
    payload.occasion = sanitizeOccasion(updates.occasion)
  }
  if (typeof updates.personalNote === 'string') {
    payload.personalNote = clampString(updates.personalNote, 600)
  }
  if (updates.ticketTemplate !== undefined) {
    payload.ticketTemplate = sanitizeTemplate(updates.ticketTemplate)
  }

  try {
    await updateDoc(ref, payload)
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function deleteCinemaMemory(userId: string, memoryId: string): Promise<void> {
  const path = `users/${userId}/memories/${memoryId}`
  const ref = doc(db, 'users', userId, 'memories', memoryId)
  try {
    await deleteDoc(ref)
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path)
  }
}
