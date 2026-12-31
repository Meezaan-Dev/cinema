import type {
  DiscoverCategory,
  MovieDetail,
  MovieSummary,
  TmdbGenre,
} from '@/types'

export class TmdbApiError extends Error {
  code: string
  status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'TmdbApiError'
    this.code = code
    this.status = status
  }
}

type TmdbImageSize =
  | 'w185'
  | 'w300'
  | 'w342'
  | 'w500'
  | 'w780'
  | 'w1280'
  | 'original'

const IMAGE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i

export function getTmdbImageUrl(
  filePath: string | null | undefined,
  size: TmdbImageSize = 'w500',
): string | null {
  if (!filePath) return null
  const clean = filePath.replace(/^\/+/, '')
  if (!IMAGE_FILENAME_REGEX.test(clean)) return null
  const base =
    import.meta.env.VITE_TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p'
  return `${base}/${size}/${clean}`
}

export function getReleaseYear(releaseDate: string | undefined | null): string {
  if (!releaseDate || releaseDate.length < 4) return ''
  return releaseDate.slice(0, 4)
}

export function formatRuntime(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

const CACHE_PREFIX = 'cm_tmdb_v1:'
const GENRES_TTL_MS = 24 * 60 * 60 * 1000
const SHELF_TTL_MS = 30 * 60 * 1000
const DETAIL_TTL_MS = 24 * 60 * 60 * 1000
const SEARCH_TTL_MS = 10 * 60 * 1000
const MAX_SEARCH_CACHE = 60

interface StoredCacheEntry<T> {
  value: T
  expiresAt: number
}

interface PagedPayload {
  results: MovieSummary[]
  totalPages: number
}

interface SearchPayload extends PagedPayload {
  totalResults: number
}

const memoryCache = new Map<string, StoredCacheEntry<unknown>>()
const searchCache = new Map<string, StoredCacheEntry<SearchPayload>>()
const inflightRequests = new Map<string, Promise<unknown>>()

function readCache<T>(key: string, persistent = true): T | null {
  const mem = memoryCache.get(key)
  if (mem) {
    if (Date.now() <= mem.expiresAt) return mem.value as T
    memoryCache.delete(key)
  }
  if (!persistent) return null
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredCacheEntry<T>
    if (
      !parsed ||
      typeof parsed.expiresAt !== 'number' ||
      Date.now() > parsed.expiresAt
    ) {
      window.localStorage.removeItem(`${CACHE_PREFIX}${key}`)
      return null
    }
    memoryCache.set(key, parsed)
    return parsed.value
  } catch {
    return null
  }
}

function writeCache<T>(
  key: string,
  value: T,
  ttlMs: number,
  persistent = true,
): void {
  const entry: StoredCacheEntry<T> = { value, expiresAt: Date.now() + ttlMs }
  memoryCache.set(key, entry)
  if (!persistent) return
  try {
    window.localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify(entry),
    )
  } catch {
    try {
      const keysToDrop: string[] = []
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i)
        if (k && k.startsWith(CACHE_PREFIX)) keysToDrop.push(k)
      }
      keysToDrop
        .slice(0, Math.max(10, Math.floor(keysToDrop.length / 2)))
        .forEach((k) => {
          window.localStorage.removeItem(k)
        })
      window.localStorage.setItem(
        `${CACHE_PREFIX}${key}`,
        JSON.stringify(entry),
      )
    } catch {
      // ignore storage errors
    }
  }
}

interface CinemaProxySuccess {
  data: unknown
}

interface CinemaProxyError {
  error:
    | string
    | {
        message?: string
        code?: string
        status?: number
      }
}

async function apiGet<T>(
  endpoint: string,
  params: Record<string, string | number | boolean | undefined> = {},
  signal?: AbortSignal,
): Promise<T> {
  const search = new URLSearchParams()
  search.set('endpoint', endpoint)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value))
    }
  }

  let res: Response
  try {
    res = await fetch(`/api/tmdb?${search.toString()}`, { signal })
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof DOMException && error.name === 'AbortError')
    ) {
      throw error
    }
    throw new TmdbApiError(
      'network',
      'The app could not reach the server API.',
      0,
    )
  }

  if (!res.ok) {
    let code = 'TMDB_ERROR'
    let message = 'Unable to load movie data right now.'
    try {
      const body = (await res.json()) as CinemaProxyError
      if (body?.error && typeof body.error === 'object') {
        if (body.error.code) code = String(body.error.code)
        if (body.error.message) message = String(body.error.message)
      } else if (typeof body?.error === 'string') {
        code = body.error
      }
    } catch {
      // ignore non-JSON body
    }
    if (code === 'configuration') code = 'TMDB_NOT_CONFIGURED'
    throw new TmdbApiError(code, message, res.status)
  }

  const body = (await res.json()) as CinemaProxySuccess
  return body.data as T
}

function dedupeRequest<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflightRequests.get(key)
  if (existing) return existing as Promise<T>
  const promise = fn().finally(() => {
    inflightRequests.delete(key)
  })
  inflightRequests.set(key, promise)
  return promise
}

interface RawTmdbMovie {
  id?: number
  title?: string
  overview?: string
  poster_path?: string | null
  backdrop_path?: string | null
  release_date?: string
  genre_ids?: number[]
  vote_average?: number
}

interface RawTmdbPaged<T> {
  page?: number
  results?: T[]
  total_pages?: number
  total_results?: number
}

interface RawTmdbMovieDetail {
  id?: number
  title?: string
  tagline?: string
  overview?: string
  poster_path?: string | null
  backdrop_path?: string | null
  release_date?: string
  runtime?: number | null
  genres?: { id?: number; name?: string }[]
  vote_average?: number
  status?: string
}

function normalizeSummary(m: RawTmdbMovie): MovieSummary {
  return {
    id: Number(m.id || 0),
    title: m.title || 'Untitled',
    overview: m.overview || '',
    posterPath: m.poster_path || null,
    backdropPath: m.backdrop_path || null,
    releaseDate: m.release_date || '',
    genreIds: Array.isArray(m.genre_ids) ? m.genre_ids : [],
    voteAverage: typeof m.vote_average === 'number' ? m.vote_average : null,
  }
}

function normalizePaged(data: RawTmdbPaged<RawTmdbMovie>): PagedPayload {
  return {
    results: (data.results || []).map(normalizeSummary),
    totalPages: data.total_pages || 0,
  }
}

function normalizeDetail(m: RawTmdbMovieDetail): MovieDetail {
  return {
    id: Number(m.id || 0),
    title: m.title || 'Untitled',
    tagline: m.tagline || '',
    overview: m.overview || '',
    posterPath: m.poster_path || null,
    backdropPath: m.backdrop_path || null,
    releaseDate: m.release_date || '',
    runtime: typeof m.runtime === 'number' ? m.runtime : null,
    genres: (Array.isArray(m.genres) ? m.genres : []).map((g) => ({
      id: Number(g.id || 0),
      name: g.name || '',
    })),
    voteAverage: typeof m.vote_average === 'number' ? m.vote_average : null,
    status: m.status || '',
  }
}

export async function checkTmdbStatus(): Promise<boolean> {
  try {
    await fetchGenres()
    return true
  } catch {
    return false
  }
}

export async function fetchGenres(signal?: AbortSignal): Promise<TmdbGenre[]> {
  const cacheKey = 'genres'
  const cached = readCache<TmdbGenre[]>(cacheKey, true)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    const data = await apiGet<{ genres?: TmdbGenre[] }>(
      '/genre/movie/list',
      {},
      signal,
    )
    const genres = Array.isArray(data.genres) ? data.genres : []
    if (genres.length > 0) writeCache(cacheKey, genres, GENRES_TTL_MS, true)
    return genres
  })
}

const DISCOVER_QUERIES: Record<
  DiscoverCategory,
  {
    endpoint: string
    params: Record<string, string | number | boolean>
  }
> = {
  trending: { endpoint: '/trending/movie/week', params: {} },
  popular: { endpoint: '/movie/popular', params: {} },
  upcoming: { endpoint: '/movie/upcoming', params: {} },
  hidden_gems: {
    endpoint: '/discover/movie',
    params: {
      sort_by: 'vote_average.desc',
      'vote_count.gte': 300,
      'vote_count.lte': 2500,
      'vote_average.gte': 7.5,
      include_adult: 'false',
    },
  },
  rewind: {
    endpoint: '/discover/movie',
    params: {
      sort_by: 'popularity.desc',
      'primary_release_date.gte': '1990-01-01',
      'primary_release_date.lte': '1999-12-31',
      'vote_count.gte': 500,
      include_adult: 'false',
    },
  },
  cult_classics: {
    endpoint: '/discover/movie',
    params: {
      sort_by: 'vote_count.desc',
      'primary_release_date.gte': '1970-01-01',
      'primary_release_date.lte': '2005-12-31',
      'vote_average.gte': 7.6,
      include_adult: 'false',
    },
  },
  friday_night: {
    endpoint: '/discover/movie',
    params: {
      sort_by: 'popularity.desc',
      with_genres: '28|12|35|878',
      'vote_average.gte': 6.8,
      'vote_count.gte': 400,
      include_adult: 'false',
    },
  },
}

export async function fetchDiscoverCollection(
  category: DiscoverCategory,
  page = 1,
  signal?: AbortSignal,
): Promise<PagedPayload> {
  const cacheKey = `discover:${category}:${page}`
  const cached = readCache<PagedPayload>(cacheKey, true)
  if (cached) return cached

  const query = DISCOVER_QUERIES[category] || DISCOVER_QUERIES.trending
  return dedupeRequest(cacheKey, async () => {
    const data = await apiGet<RawTmdbPaged<RawTmdbMovie>>(
      query.endpoint,
      { ...query.params, page },
      signal,
    )
    const payload = normalizePaged(data)
    if (payload.results.length > 0)
      writeCache(cacheKey, payload, SHELF_TTL_MS, true)
    return payload
  })
}

export async function fetchGenreMovies(
  genreId: number,
  page = 1,
  signal?: AbortSignal,
): Promise<PagedPayload> {
  const cacheKey = `genre:${genreId}:${page}`
  const cached = readCache<PagedPayload>(cacheKey, true)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    const data = await apiGet<RawTmdbPaged<RawTmdbMovie>>(
      '/discover/movie',
      {
        page,
        with_genres: String(genreId),
        sort_by: 'popularity.desc',
        'vote_count.gte': 80,
        include_adult: 'false',
      },
      signal,
    )
    const payload = normalizePaged(data)
    if (payload.results.length > 0)
      writeCache(cacheKey, payload, SHELF_TTL_MS, true)
    return payload
  })
}

export async function searchMovies(
  query: string,
  page = 1,
  signal?: AbortSignal,
): Promise<SearchPayload> {
  const trimmed = query.trim()
  if (trimmed.length < 2) {
    return { results: [], totalPages: 0, totalResults: 0 }
  }

  const cacheKey = `search:${trimmed.toLowerCase()}:${page}`
  const cached = searchCache.get(cacheKey)
  if (cached) {
    if (Date.now() <= cached.expiresAt) return cached.value
    searchCache.delete(cacheKey)
  }

  return dedupeRequest(cacheKey, async () => {
    const data = await apiGet<RawTmdbPaged<RawTmdbMovie>>(
      '/search/movie',
      { query: trimmed, page, include_adult: 'false' },
      signal,
    )
    const payload: SearchPayload = {
      ...normalizePaged(data),
      totalResults: data.total_results || 0,
    }

    if (searchCache.size >= MAX_SEARCH_CACHE) {
      const oldest = searchCache.keys().next().value
      if (oldest) searchCache.delete(oldest)
    }
    searchCache.set(cacheKey, {
      value: payload,
      expiresAt: Date.now() + SEARCH_TTL_MS,
    })
    return payload
  })
}

export function getCachedMovieDetail(movieId: number): MovieDetail | undefined {
  return readCache<MovieDetail>(`movie:${movieId}`, true) || undefined
}

export function seedMovieDetailCache(detail: MovieDetail): void {
  writeCache(`movie:${detail.id}`, detail, DETAIL_TTL_MS, true)
}

export async function fetchMovieDetail(movieId: number): Promise<MovieDetail> {
  const cacheKey = `movie:${movieId}`
  const cached = readCache<MovieDetail>(cacheKey, true)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    const detail = await apiGet<RawTmdbMovieDetail>(`/movie/${movieId}`)
    const normalized = normalizeDetail(detail)
    writeCache(cacheKey, normalized, DETAIL_TTL_MS, true)
    return normalized
  })
}
