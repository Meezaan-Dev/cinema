import { isBlockedCrawlerUserAgent } from "./crawlerGuards"
import {
  apiError,
  getClientIp,
  getRequestHeader,
  jsonResponse,
  requireGet,
  type CachePolicy,
} from "./http"
import { checkRateLimit } from "./protection"
import {
  getKeyValueStore,
  readJsonCache,
  writeJsonCache,
} from "./serverStore"
import { fetchTmdbJson, tmdbErrorResponse } from "./tmdbClient"

const ENDPOINT_PATTERNS = [/^\/search\/movie$/, /^\/movie\/\d+$/]

const MAX_PAGE = 20
const MAX_QUERY_LENGTH = 100
const MAX_MOVIE_ID = 2_147_483_647

const DISALLOWED_PARAM_PATTERN = /[<>&"']/

const SAFE_PARAM_KEYS = new Set([
  "query",
  "page",
  "include_adult",
  "language",
])

const CACHE_NAMESPACE = "lobby-cache"
const SEARCH_CACHE_FRESH_MS = 5 * 60 * 1000
const SEARCH_CACHE_STALE_MS = 60 * 60 * 1000
const MOVIE_CACHE_FRESH_MS = 24 * 60 * 60 * 1000
const MOVIE_CACHE_STALE_MS = 7 * 24 * 60 * 60 * 1000

export function isValidEndpoint(endpoint: string): boolean {
  if (!ENDPOINT_PATTERNS.some((pattern) => pattern.test(endpoint))) return false
  const movieMatch = endpoint.match(/^\/movie\/(\d+)$/)
  if (movieMatch) {
    const id = Number(movieMatch[1])
    return Number.isSafeInteger(id) && id > 0 && id <= MAX_MOVIE_ID
  }
  return true
}

export function validateParams(
  params: Record<string, unknown>,
): Record<string, string> | null {
  const valid: Record<string, string> = {}

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "" || value === null) continue
    if (!SAFE_PARAM_KEYS.has(key)) return null

    const str = String(value)
    if (DISALLOWED_PARAM_PATTERN.test(str)) return null

    if (key === "page") {
      const page = Number(str)
      if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return null
    }

    if (key === "query") {
      const normalized = str.trim().replace(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH)
      valid[key] = normalized
      continue
    }

    if (key === "include_adult") {
      if (str !== "true" && str !== "false") return null
    }

    if (key === "language") {
      if (!/^[A-Za-z]{2}(-[A-Za-z]{2})?$/.test(str)) return null
    }

    valid[key] = str
  }

  return valid
}

function getRequestSearchParams(request: Request): URLSearchParams {
  try {
    return new URL(request.url).searchParams
  } catch {
    return new URLSearchParams()
  }
}

function paramsFromSearch(searchParams: URLSearchParams) {
  const endpoint = searchParams.get("endpoint")
  const params: Record<string, string> = {}

  for (const [key, value] of searchParams.entries()) {
    if (key === "endpoint") continue
    params[key] = value
  }

  return { endpoint, params }
}

function cachePolicyForEndpoint(endpoint: string): CachePolicy {
  if (endpoint === "/search/movie") {
    return { maxAge: 60, staleWhileRevalidate: 300 }
  }
  return { maxAge: 21_600, staleWhileRevalidate: 86_400 }
}

function cacheKeyFor(
  endpoint: string,
  params: Record<string, string>,
): string {
  if (endpoint === "/search/movie") {
    const query = (params.query || "").toLowerCase()
    const page = params.page || "1"
    const includeAdult = params.include_adult || "false"
    const language = (params.language || "default").toLowerCase()
    return `tmdb:search:${encodeURIComponent(query)}:${page}:${includeAdult}:${language}`
  }
  const id = endpoint.split("/")[2] || "0"
  return `tmdb:movie:${id}`
}

export async function handleTmdbRequest(request: Request): Promise<Response> {
  if (
    isBlockedCrawlerUserAgent(
      getRequestHeader(request, "user-agent"),
    )
  ) {
    return apiError("Crawler is not allowed.", "blocked-crawler", 403)
  }

  const methodError = requireGet(request)
  if (methodError) return methodError

  const { endpoint, params = {} } = paramsFromSearch(
    getRequestSearchParams(request),
  )

  const bucket = endpoint === "/search/movie" ? "search" : "general"
  const rate = await checkRateLimit(getClientIp(request), bucket)
  if (!rate.allowed) {
    return apiError(
      "Too many requests. Please wait a moment and try again.",
      "rate-limited",
      429,
      { "Retry-After": String(rate.retryAfterSeconds) },
    )
  }

  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("/") ||
    !isValidEndpoint(endpoint)
  ) {
    return apiError("Invalid TMDB endpoint.", "invalid-endpoint", 400)
  }

  const safeParams = validateParams(params)
  if (!safeParams) {
    return apiError("Invalid request parameters.", "invalid-params", 400)
  }

  if (endpoint === "/search/movie") {
    const query = safeParams.query || ""
    if (query.length < 2) {
      return apiError(
        "Search query must be at least 2 characters.",
        "invalid-params",
        400,
      )
    }
  } else if (Object.keys(safeParams).length > 0) {
    return apiError(
      "Movie details do not accept extra parameters.",
      "invalid-params",
      400,
    )
  }

  const cachePolicy = cachePolicyForEndpoint(endpoint)
  const cacheKey = cacheKeyFor(endpoint, safeParams)
  const store = getKeyValueStore(CACHE_NAMESPACE)
  const cached = await readJsonCache<unknown>(store, cacheKey)
  if (cached?.fresh) {
    return jsonResponse(
      { data: cached.value },
      {
        cache: cachePolicy,
        headers: { "X-Lobby-Cache": "HIT" },
      },
    )
  }

  try {
    const data = await fetchTmdbJson(endpoint, safeParams)
    if (endpoint === "/search/movie") {
      await writeJsonCache(
        store,
        cacheKey,
        data,
        SEARCH_CACHE_FRESH_MS,
        SEARCH_CACHE_STALE_MS,
      )
    } else {
      await writeJsonCache(
        store,
        cacheKey,
        data,
        MOVIE_CACHE_FRESH_MS,
        MOVIE_CACHE_STALE_MS,
      )
    }
    return jsonResponse(
      { data },
      {
        cache: cachePolicy,
        headers: { "X-Lobby-Cache": cached ? "REFRESH" : "MISS" },
      },
    )
  } catch (error) {
    if (cached) {
      return jsonResponse(
        { data: cached.value },
        {
          cache: cachePolicy,
          headers: { "X-Lobby-Cache": "STALE" },
        },
      )
    }
    return tmdbErrorResponse(error)
  }
}

export default handleTmdbRequest
