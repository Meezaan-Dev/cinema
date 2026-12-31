import { isBlockedCrawlerUserAgent } from "./crawlerGuards"
import {
  apiError,
  getClientIp,
  jsonResponse,
  requireGet,
  type CachePolicy,
} from "./http"
import {
  acquireCooldownLock,
  checkRateLimit,
} from "./protection"
import {
  getKeyValueStore,
  type KeyValueStore,
  readJsonCache,
  writeJsonCache,
} from "./serverStore"
import { fetchTmdbJson, tmdbErrorResponse } from "./tmdbClient"

interface TmdbGenre {
  id: number
  name: string
}

interface MovieSummary {
  id: number
  title: string
  overview: string
  posterPath: string | null
  backdropPath: string | null
  releaseDate: string
  genreIds: number[]
  voteAverage: number | null
}

interface PagedPayload {
  results: MovieSummary[]
  totalPages: number
}

type DiscoverShelfId =
  | "trending"
  | "popular"
  | "upcoming"
  | "hidden_gems"
  | "rewind"

interface DiscoverHomeSnapshot {
  version: 1
  generatedAt: string
  genres: TmdbGenre[]
  shelves: Record<DiscoverShelfId, MovieSummary[]>
}

interface ShelfDefinition {
  id: DiscoverShelfId
  endpoint: string
  params: Record<string, string>
}

const SHELVES: ShelfDefinition[] = [
  {
    id: "trending",
    endpoint: "/trending/movie/week",
    params: {},
  },
  {
    id: "popular",
    endpoint: "/movie/popular",
    params: {},
  },
  {
    id: "upcoming",
    endpoint: "/movie/upcoming",
    params: {},
  },
  {
    id: "hidden_gems",
    endpoint: "/discover/movie",
    params: {
      sort_by: "vote_average.desc",
      "vote_count.gte": "300",
      "vote_count.lte": "2500",
      "vote_average.gte": "7.5",
      include_adult: "false",
    },
  },
  {
    id: "rewind",
    endpoint: "/discover/movie",
    params: {
      sort_by: "popularity.desc",
      "primary_release_date.gte": "1990-01-01",
      "primary_release_date.lte": "1999-12-31",
      "vote_count.gte": "500",
      include_adult: "false",
    },
  },
]

const DISCOVER_NAMESPACE = "lobby-discover"
const CACHE_NAMESPACE = "lobby-cache"
const SNAPSHOT_KEY = "discover:home:v1"
const REFRESH_LOCK_KEY = "discover-home-refresh"
const REFRESH_LOCK_TTL_SECONDS = 60
const SNAPSHOT_FRESH_MS = 30 * 60 * 1000

const GENRE_FRESH_MS = 15 * 60 * 1000
const GENRE_STALE_MS = 24 * 60 * 60 * 1000
const MAX_PAGE = 20
const MAX_ID = 2_147_483_647

const HOME_CACHE_POLICY: CachePolicy = {
  maxAge: 900,
  staleWhileRevalidate: 86_400,
}

const GENRE_CACHE_POLICY: CachePolicy = {
  maxAge: 900,
  staleWhileRevalidate: 86_400,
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
  results?: T[]
  total_pages?: number
}

function normalizeSummary(movie: RawTmdbMovie): MovieSummary {
  return {
    id: Number(movie.id || 0),
    title: movie.title || "Untitled",
    overview: movie.overview || "",
    posterPath: movie.poster_path || null,
    backdropPath: movie.backdrop_path || null,
    releaseDate: movie.release_date || "",
    genreIds: Array.isArray(movie.genre_ids) ? movie.genre_ids : [],
    voteAverage:
      typeof movie.vote_average === "number" ? movie.vote_average : null,
  }
}

function normalizePaged(data: unknown): PagedPayload {
  const raw = (data ?? {}) as RawTmdbPaged<RawTmdbMovie>
  return {
    results: (Array.isArray(raw.results) ? raw.results : []).map(
      normalizeSummary,
    ),
    totalPages: Number(raw.total_pages || 0),
  }
}

function normalizeGenres(data: unknown): TmdbGenre[] {
  const raw = (data ?? {}) as { genres?: unknown }
  if (!Array.isArray(raw.genres)) return []
  return raw.genres
    .map((genre) => {
      const item = (genre ?? {}) as { id?: number; name?: string }
      return { id: Number(item.id || 0), name: item.name || "" }
    })
    .filter((genre) => genre.id > 0 && genre.name.length > 0)
}

function isDiscoverSnapshot(value: unknown): value is DiscoverHomeSnapshot {
  if (!value || typeof value !== "object") return false
  const snapshot = value as Partial<DiscoverHomeSnapshot>
  if (
    snapshot.version !== 1 ||
    typeof snapshot.generatedAt !== "string" ||
    !Array.isArray(snapshot.genres) ||
    !snapshot.shelves ||
    typeof snapshot.shelves !== "object"
  ) {
    return false
  }
  return SHELVES.every((shelf) => Array.isArray(snapshot.shelves?.[shelf.id]))
}

async function readSnapshot(
  store: KeyValueStore,
): Promise<DiscoverHomeSnapshot | null> {
  try {
    const raw = await store.get(SNAPSHOT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    return isDiscoverSnapshot(parsed) ? parsed : null
  } catch (error) {
    console.error("Discover snapshot read failed", { error: String(error) })
    return null
  }
}

function isSnapshotFresh(snapshot: DiscoverHomeSnapshot): boolean {
  const generatedAt = Date.parse(snapshot.generatedAt)
  if (!Number.isFinite(generatedAt)) return false
  return Date.now() - generatedAt <= SNAPSHOT_FRESH_MS
}

async function fetchDiscoverHomeSnapshot(
  scheduled: boolean,
): Promise<DiscoverHomeSnapshot> {
  const [genresRaw, ...shelfPayloads] = await Promise.all([
    fetchTmdbJson("/genre/movie/list", {}, { scheduled }),
    ...SHELVES.map((shelf) =>
      fetchTmdbJson(
        shelf.endpoint,
        { ...shelf.params, page: "1" },
        { scheduled },
      ),
    ),
  ])

  const shelves = {} as Record<DiscoverShelfId, MovieSummary[]>
  SHELVES.forEach((shelf, index) => {
    const payload = normalizePaged(shelfPayloads[index])
    shelves[shelf.id] = payload.results
  })

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    genres: normalizeGenres(genresRaw),
    shelves,
  }
}

export async function refreshDiscoverSnapshot(options: {
  scheduled?: boolean
} = {}): Promise<DiscoverHomeSnapshot | null> {
  const scheduled = Boolean(options.scheduled)
  const store = getKeyValueStore(DISCOVER_NAMESPACE)
  const acquired = await acquireCooldownLock(
    REFRESH_LOCK_KEY,
    REFRESH_LOCK_TTL_SECONDS,
    { allowDegraded: scheduled },
  )
  if (!acquired) return null

  const snapshot = await fetchDiscoverHomeSnapshot(scheduled)
  try {
    await store.set(SNAPSHOT_KEY, JSON.stringify(snapshot))
  } catch (error) {
    console.error("Discover snapshot write failed", { error: String(error) })
  }
  return snapshot
}

function isCrawlerBlocked(request: Request): boolean {
  return isBlockedCrawlerUserAgent(
    request.headers.get("user-agent") ?? undefined,
  )
}

export async function handleDiscoverHomeRequest(
  request: Request,
): Promise<Response> {
  if (isCrawlerBlocked(request)) {
    return apiError("Crawler is not allowed.", "blocked-crawler", 403)
  }

  const methodError = requireGet(request)
  if (methodError) return methodError

  const rate = await checkRateLimit(getClientIp(request), "discover")
  if (!rate.allowed) {
    return apiError(
      "Too many requests. Please wait a moment and try again.",
      "rate-limited",
      429,
      { "Retry-After": String(rate.retryAfterSeconds) },
    )
  }

  const store = getKeyValueStore(DISCOVER_NAMESPACE)
  const snapshot = await readSnapshot(store)

  if (snapshot && isSnapshotFresh(snapshot)) {
    return jsonResponse(
      { data: snapshot },
      { cache: HOME_CACHE_POLICY, headers: { "X-Lobby-Cache": "HIT" } },
    )
  }

  try {
    const refreshed = await refreshDiscoverSnapshot()
    if (refreshed) {
      return jsonResponse(
        { data: refreshed },
        {
          cache: HOME_CACHE_POLICY,
          headers: { "X-Lobby-Cache": snapshot ? "REFRESH" : "MISS" },
        },
      )
    }
  } catch (error) {
    if (snapshot) {
      console.error("Discover refresh failed; serving stale snapshot", {
        error: String(error),
      })
    } else {
      return tmdbErrorResponse(error)
    }
  }

  if (snapshot) {
    return jsonResponse(
      { data: snapshot },
      { cache: HOME_CACHE_POLICY, headers: { "X-Lobby-Cache": "STALE" } },
    )
  }

  return apiError(
    "Discover is warming up. Please try again shortly.",
    "discover-warming",
    503,
    { "Retry-After": "30" },
  )
}

function parseGenreRequest(request: Request):
  | { ok: true; genreId: number; page: number }
  | { ok: false; message: string } {
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return { ok: false, message: "Invalid request URL." }
  }

  for (const key of url.searchParams.keys()) {
    if (key !== "id" && key !== "page") {
      return { ok: false, message: "Invalid request parameters." }
    }
  }

  const idRaw = url.searchParams.get("id")
  const id = Number(idRaw)
  if (
    !idRaw ||
    !Number.isInteger(id) ||
    id <= 0 ||
    id > MAX_ID
  ) {
    return { ok: false, message: "A valid genre id is required." }
  }

  const pageRaw = url.searchParams.get("page")
  const page = pageRaw === null ? 1 : Number(pageRaw)
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
    return { ok: false, message: "Invalid page number." }
  }

  return { ok: true, genreId: id, page }
}

export async function handleDiscoverGenreRequest(
  request: Request,
): Promise<Response> {
  if (isCrawlerBlocked(request)) {
    return apiError("Crawler is not allowed.", "blocked-crawler", 403)
  }

  const methodError = requireGet(request)
  if (methodError) return methodError

  const rate = await checkRateLimit(getClientIp(request), "discover")
  if (!rate.allowed) {
    return apiError(
      "Too many requests. Please wait a moment and try again.",
      "rate-limited",
      429,
      { "Retry-After": String(rate.retryAfterSeconds) },
    )
  }

  const parsed = parseGenreRequest(request)
  if (!parsed.ok) {
    return apiError(parsed.message, "invalid-params", 400)
  }

  const store = getKeyValueStore(CACHE_NAMESPACE)
  const cacheKey = `tmdb:genre:${parsed.genreId}:${parsed.page}`
  const cached = await readJsonCache<PagedPayload>(store, cacheKey)
  if (cached?.fresh) {
    return jsonResponse(
      { data: cached.value },
      {
        cache: GENRE_CACHE_POLICY,
        headers: { "X-Lobby-Cache": "HIT" },
      },
    )
  }

  try {
    const raw = await fetchTmdbJson("/discover/movie", {
      page: String(parsed.page),
      with_genres: String(parsed.genreId),
      sort_by: "popularity.desc",
      "vote_count.gte": "80",
      include_adult: "false",
    })
    const payload = normalizePaged(raw)
    await writeJsonCache(
      store,
      cacheKey,
      payload,
      GENRE_FRESH_MS,
      GENRE_STALE_MS,
    )
    return jsonResponse(
      { data: payload },
      {
        cache: GENRE_CACHE_POLICY,
        headers: { "X-Lobby-Cache": cached ? "REFRESH" : "MISS" },
      },
    )
  } catch (error) {
    if (cached) {
      return jsonResponse(
        { data: cached.value },
        {
          cache: GENRE_CACHE_POLICY,
          headers: { "X-Lobby-Cache": "STALE" },
        },
      )
    }
    return tmdbErrorResponse(error)
  }
}
