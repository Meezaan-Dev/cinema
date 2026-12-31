import type { MovieDetail, MovieSummary } from '@/types'

export interface MovieMood {
  id: string
  label: string
  accent: string
  accentSoft: string
  accentText: string
  surfaceDeep: string
  surfaceMid: string
  bandColor: string
  stubPaper: string
  stubInk: string
  glowRgba: string
  scrimGradient: string
}

const MOODS: Record<string, MovieMood> = {
  desert: {
    id: 'desert',
    label: 'Warm Horizon',
    accent: '#E8A33D',
    accentSoft: 'rgba(232, 163, 61, 0.22)',
    accentText: '#FFD68A',
    surfaceDeep: '#1A1109',
    surfaceMid: '#362111',
    bandColor: '#C97B23',
    stubPaper: '#F3EBDC',
    stubInk: '#20140A',
    glowRgba: 'rgba(232, 163, 61, 0.3)',
    scrimGradient: 'linear-gradient(180deg, rgba(26,17,9,0.2) 0%, rgba(26,17,9,0.68) 55%, rgba(26,17,9,0.96) 100%)',
  },
  horror: {
    id: 'horror',
    label: 'Midnight Shadow',
    accent: '#D94B4B',
    accentSoft: 'rgba(217, 75, 75, 0.2)',
    accentText: '#FF9E9E',
    surfaceDeep: '#14090B',
    surfaceMid: '#2D1116',
    bandColor: '#A62B32',
    stubPaper: '#EAE4DF',
    stubInk: '#1A0B0E',
    glowRgba: 'rgba(217, 75, 75, 0.28)',
    scrimGradient: 'linear-gradient(180deg, rgba(20,9,11,0.25) 0%, rgba(20,9,11,0.72) 56%, rgba(20,9,11,0.97) 100%)',
  },
  romance: {
    id: 'romance',
    label: 'Golden Dusk',
    accent: '#F09A7E',
    accentSoft: 'rgba(240, 154, 126, 0.22)',
    accentText: '#FFD2C2',
    surfaceDeep: '#1A0F14',
    surfaceMid: '#381D27',
    bandColor: '#C86D5B',
    stubPaper: '#F6ECE6',
    stubInk: '#241219',
    glowRgba: 'rgba(240, 154, 126, 0.3)',
    scrimGradient: 'linear-gradient(180deg, rgba(26,15,20,0.2) 0%, rgba(26,15,20,0.68) 55%, rgba(26,15,20,0.96) 100%)',
  },
  scifi: {
    id: 'scifi',
    label: 'Vermilion Pulse',
    accent: '#FD3C15',
    accentSoft: 'rgba(253,60,21, 0.24)',
    accentText: '#FF7D66',
    surfaceDeep: '#171313',
    surfaceMid: '#331C1E',
    bandColor: '#8B2332',
    stubPaper: '#FFF4E8',
    stubInk: '#171717',
    glowRgba: 'rgba(253,60,21, 0.34)',
    scrimGradient: 'linear-gradient(180deg, rgba(23,19,19,0.22) 0%, rgba(23,19,19,0.72) 56%, rgba(23,19,19,0.97) 100%)',
  },
  noir: {
    id: 'noir',
    label: 'Silver Noir',
    accent: '#D6CEC4',
    accentSoft: 'rgba(214, 206, 196, 0.16)',
    accentText: '#FFF4E8',
    surfaceDeep: '#141413',
    surfaceMid: '#262523',
    bandColor: '#4A4640',
    stubPaper: '#F5EFE7',
    stubInk: '#171717',
    glowRgba: 'rgba(214, 206, 196, 0.2)',
    scrimGradient: 'linear-gradient(180deg, rgba(20,20,19,0.25) 0%, rgba(20,20,19,0.72) 55%, rgba(20,20,19,0.97) 100%)',
  },
  fantasy: {
    id: 'fantasy',
    label: 'Velvet Reel',
    accent: '#5CC6A2',
    accentSoft: 'rgba(92, 198, 162, 0.2)',
    accentText: '#A8EBD4',
    surfaceDeep: '#101A17',
    surfaceMid: '#1C332D',
    bandColor: '#217A69',
    stubPaper: '#F4F5EE',
    stubInk: '#121F1B',
    glowRgba: 'rgba(92, 198, 162, 0.28)',
    scrimGradient: 'linear-gradient(180deg, rgba(16,26,23,0.22) 0%, rgba(16,26,23,0.72) 56%, rgba(16,26,23,0.97) 100%)',
  },
  classic: {
    id: 'classic',
    label: 'Lobby Classic',
    accent: '#FD3C15',
    accentSoft: 'rgba(253,60,21, 0.2)',
    accentText: '#FF7D66',
    surfaceDeep: '#171717',
    surfaceMid: '#26201E',
    bandColor: '#8B2332',
    stubPaper: '#FFF4E8',
    stubInk: '#171717',
    glowRgba: 'rgba(253,60,21, 0.28)',
    scrimGradient: 'linear-gradient(180deg, rgba(23,23,23,0.22) 0%, rgba(23,23,23,0.7) 55%, rgba(23,23,23,0.96) 100%)',
  },
}

export function deriveMovieMood(movie?: MovieDetail | MovieSummary | null): MovieMood {
  if (!movie) return MOODS.classic!

  const title = (movie.title || '').toLowerCase()
  const overview = (movie.overview || '').toLowerCase()
  const text = `${title} ${overview}`

  const genreNames =
    'genres' in movie && Array.isArray(movie.genres)
      ? movie.genres.map((g) => g.name.toLowerCase())
      : []
  const genreIds =
    'genreIds' in movie && Array.isArray(movie.genreIds) ? movie.genreIds : []

  // Title/atmosphere overrides for iconic palettes (e.g., Dune)
  if (
    title.includes('dune') ||
    title.includes('mad max') ||
    title.includes('gladiator') ||
    title.includes('lawrence') ||
    text.includes('desert') ||
    text.includes('arrakis') ||
    text.includes('sand dune')
  ) {
    return MOODS.desert!
  }

  // Horror (TMDB 27)
  if (genreNames.includes('horror') || genreIds.includes(27)) {
    return MOODS.horror!
  }

  // Romance (TMDB 10749)
  if (genreNames.includes('romance') || genreIds.includes(10749)) {
    return MOODS.romance!
  }

  // Fantasy (TMDB 14)
  if (genreNames.includes('fantasy') || genreIds.includes(14)) {
    return MOODS.fantasy!
  }

  // Mystery / Crime / Thriller Noir (9648, 80, 53)
  if (
    genreNames.includes('mystery') ||
    genreNames.includes('crime') ||
    genreIds.includes(9648) ||
    genreIds.includes(80)
  ) {
    return MOODS.noir!
  }

  // Action / Adventure / Sci-Fi (28, 12, 878)
  if (
    genreNames.includes('science fiction') ||
    genreNames.includes('action') ||
    genreNames.includes('adventure') ||
    genreIds.includes(878) ||
    genreIds.includes(28)
  ) {
    return MOODS.scifi!
  }

  return MOODS.classic!
}
