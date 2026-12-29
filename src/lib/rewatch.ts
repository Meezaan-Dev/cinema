import type { CinemaMemory } from '@/types'

export interface RewatchInfo {
  watchCount: number
  isLatestRewatch: boolean
}

/**
 * Finds movies watched more than once and marks strictly the LATEST saved entry
 * for each repeated movie as the rewatch easter egg target.
 */
export function getRewatchMap(memories: CinemaMemory[]): Record<string, RewatchInfo> {
  const byMovie = new Map<number, CinemaMemory[]>()

  for (const mem of memories) {
    const list = byMovie.get(mem.tmdbMovieId)
    if (list) {
      list.push(mem)
    } else {
      byMovie.set(mem.tmdbMovieId, [mem])
    }
  }

  const map: Record<string, RewatchInfo> = {}

  for (const [, list] of byMovie) {
    if (list.length < 2) continue

    // Sort newest first: watchedAt YYYY-MM-DD desc, then createdAt desc, then id desc
    const sorted = [...list].sort((a, b) => {
      if (a.watchedAt !== b.watchedAt) {
        return b.watchedAt.localeCompare(a.watchedAt)
      }
      const aTime = a.createdAt ? a.createdAt.getTime() : 0
      const bTime = b.createdAt ? b.createdAt.getTime() : 0
      if (aTime !== bTime) {
        return bTime - aTime
      }
      return b.id.localeCompare(a.id)
    })

    const latestId = sorted[0]!.id
    map[latestId] = {
      watchCount: list.length,
      isLatestRewatch: true,
    }
  }

  return map
}
