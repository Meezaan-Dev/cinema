export interface CachePolicy {
  maxAge: number
  staleWhileRevalidate: number
}

export interface ApiErrorBody {
  error: {
    message: string
    code: string
    status: number
  }
}

export function apiError(
  message: string,
  code: string,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers(extraHeaders)
  headers.set("Cache-Control", "no-store")
  headers.set("Content-Type", "application/json; charset=utf-8")
  const body: ApiErrorBody = { error: { message, code, status } }
  return new Response(JSON.stringify(body), { status, headers })
}

export function jsonResponse(
  body: unknown,
  options: {
    status?: number
    cache?: CachePolicy
    headers?: Record<string, string>
  } = {},
): Response {
  const headers = new Headers(options.headers)
  headers.set("Content-Type", "application/json; charset=utf-8")

  if (options.cache) {
    const { maxAge, staleWhileRevalidate } = options.cache
    const cdnValue = `public, max-age=${maxAge}, stale-while-revalidate=${staleWhileRevalidate}`
    headers.set("Cache-Control", "public, max-age=0, must-revalidate")
    headers.set("Netlify-CDN-Cache-Control", cdnValue)
    headers.set("CDN-Cache-Control", cdnValue)
  } else {
    headers.set("Cache-Control", "no-store")
  }

  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers,
  })
}

export function getRequestHeader(
  request: Request,
  name: string,
): string | undefined {
  return request.headers.get(name) ?? undefined
}

export function getClientIp(request: Request): string {
  const netlifyIp = request.headers.get("x-nf-client-connection-ip")
  if (netlifyIp?.trim()) return netlifyIp.trim()

  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim()
    if (first) return first
  }

  return request.headers.get("x-real-ip")?.trim() || "unknown"
}

export function requireGet(request: Request): Response | null {
  if (request.method === "GET") return null
  return apiError("Method not allowed", "method", 405, {
    Allow: "GET",
  })
}
