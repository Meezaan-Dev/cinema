import type {
  MovieDetail,
  MovieSummary,
  Occasion,
  ViewingFormat,
} from '@/types'

export interface TicketRenderData {
  movie?: MovieDetail | MovieSummary | null
  fallbackMovieId?: number
  cinemaName: string
  cinemaLocation?: string
  watchedAt: string
  viewingFormat?: ViewingFormat
  occasion?: Occasion
  notchBg?: string
  forExport?: boolean
}
