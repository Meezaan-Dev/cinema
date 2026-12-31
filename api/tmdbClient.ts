import { env } from "./env"
import { apiError } from "./http"
import {
  consumeTmdbBudget,
  isTmdbCircuitOpen,
  openTmdbCircuit,
} from "./protection"

export class TmdbUpstreamError extends Error {
  status: number
  code: string
  retryAfterSeconds?: number

  constructor(
    message: string,
    code: string,
    status: number,
    retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = "TmdbUpstreamError"
    this.code = code
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export interface TmdbFetchOptions {
  /** Scheduled refreshes are fixed background jobs, not public demand. */
  scheduled?: boolean
}

export function tmdbErrorResponse(error: unknown): Response {
  if (error instanceof TmdbUpstreamError) {
    const headers: Record<string, string> = {}
    if (error.retryAfterSeconds) {
      headers["Retry-After"] = String(error.retryAfterSeconds)
    }
    return apiError(error.message, error.code, error.status, headers)
  }

  console.error("TMDB request failed unexpectedly", { error: String(error) })
  return apiError("TMDB proxy failed.", "http", 500)
}

export async function fetchTmdbJson(
  endpoint: string,
  params: Record<string, string> = {},
  options: TmdbFetchOptions = {},
): Promise<unknown> {
  const apiKey = env("TMDB_API_KEY")
  const baseUrl = (
    env("TMDB_BASE_URL") || "https://api.themoviedb.org/3"
  ).replace(/\/+$/, "")

  if (!apiKey) {
    console.error(
      "TMDB proxy: Missing TMDB_API_KEY server environment variable.",
    )
    throw new TmdbUpstreamError(
      "TMDB is not configured on the server.",
      "configuration",
      501,
    )
  }

  const scheduled = Boolean(options.scheduled)
  if (
    await isTmdbCircuitOpen({ allowWithoutBackend: scheduled })
  ) {
    throw new TmdbUpstreamError(
      "TMDB is temporarily paused after too many upstream errors.",
      "tmdb-circuit-open",
      503,
      60,
    )
  }

  if (!scheduled) {
    const withinBudget = await consumeTmdbBudget()
    if (!withinBudget) {
      throw new TmdbUpstreamError(
        "Movie data is temporarily rate limited. Try again shortly.",
        "tmdb-budget-exhausted",
        429,
        60,
      )
    }
  }

  const url = new URL(`${baseUrl}${endpoint}`)
  url.searchParams.set("api_key", apiKey)
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }

  let upstream: Response
  try {
    upstream = await fetch(url.toString())
  } catch (error) {
    console.error("TMDB proxy: Network error", {
      endpoint,
      error: String(error),
    })
    throw new TmdbUpstreamError(
      "The app could not reach TMDB.",
      "network",
      502,
    )
  }

  if (!upstream.ok) {
    const status = upstream.status
    if (status === 429) {
      await openTmdbCircuit()
      throw new TmdbUpstreamError(
        "TMDB rate limit reached. Wait a moment and try again.",
        "rate-limit",
        429,
        60,
      )
    }

    const code =
      status === 401 || status === 403
        ? "auth"
        : status === 404
          ? "not-found"
          : "http"
    console.error("TMDB proxy: Request failed", {
      endpoint,
      status,
      code,
      statusText: upstream.statusText,
    })
    const message =
      code === "auth"
        ? "TMDB rejected the API key."
        : code === "not-found"
          ? "The requested resource was not found."
          : "TMDB returned an error."
    throw new TmdbUpstreamError(message, code, status)
  }

  try {
    return await upstream.json()
  } catch {
    console.error("TMDB proxy: Invalid JSON response", { endpoint })
    throw new TmdbUpstreamError(
      "TMDB returned invalid data.",
      "invalid-data",
      502,
    )
  }
}
