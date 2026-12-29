import { useLobbyAuthStore } from '@/stores/auth'
import { useLobbyStore } from '@/stores/lobby'
import type {
  CinemaMemory,
  MovieDetail,
  MovieSummary,
  TicketTemplate,
} from '@/types'

export function useLobbyActions() {
  const auth = useLobbyAuthStore()
  const lobby = useLobbyStore()

  function openAddMemory(movie?: MovieDetail | MovieSummary | null) {
    if (!auth.user) {
      void auth.signInWithGoogle()
      return
    }
    lobby.openAddMemorySheet(movie || null)
  }

  function openEditMemory(memory: CinemaMemory) {
    lobby.openEditMemorySheet(memory)
  }

  async function changeTemplate(memoryId: string, template: TicketTemplate) {
    if (!auth.user) return
    await lobby.changeTemplate(auth.user.uid, memoryId, template)
  }

  async function deleteMemory(memoryId: string) {
    if (!auth.user) return
    await lobby.removeMemory(auth.user.uid, memoryId)
  }

  return {
    auth,
    lobby,
    openAddMemory,
    openEditMemory,
    changeTemplate,
    deleteMemory,
  }
}
