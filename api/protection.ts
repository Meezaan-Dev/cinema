import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

import { env, isProductionRuntime, parseIntEnv } from "./env"

export type RateLimitBucket = "general" | "search" | "discover"

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
  degraded: boolean
}

interface ProtectionBackend {
  redis: Redis
  limiters: Record<RateLimitBucket, Ratelimit>
}

const LIMIT_ENV: Record<RateLimitBucket, { name: string; fallback: number; prefix: string }> = {
  general: {
    name: "API_RATE_LIMIT_PER_MINUTE",
    fallback: 60,
    prefix: "lobby:rl:general",
  },
  search: {
    name: "SEARCH_RATE_LIMIT_PER_MINUTE",
    fallback: 20,
    prefix: "lobby:rl:search",
  },
  discover: {
    name: "DISCOVER_RATE_LIMIT_PER_MINUTE",
    fallback: 120,
    prefix: "lobby:rl:discover",
  },
}

let backend: ProtectionBackend | null | undefined
const localRateWindows = new Map<string, number[]>()
const localBudget = { minute: -1, count: 0 }
let localCircuitOpenUntil = 0
const localLocks = new Map<string, number>()

function getBackend(): ProtectionBackend | null {
  if (backend !== undefined) return backend

  const url = env("UPSTASH_REDIS_REST_URL")
  const token = env("UPSTASH_REDIS_REST_TOKEN")
  if (!url || !token) {
    backend = null
    return null
  }

  const redis = new Redis({ url, token })
  const createLimiter = (bucket: RateLimitBucket) =>
    new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        parseIntEnv(LIMIT_ENV[bucket].name, LIMIT_ENV[bucket].fallback),
        "60 s",
      ),
      prefix: LIMIT_ENV[bucket].prefix,
      analytics: false,
    })

  backend = {
    redis,
    limiters: {
      general: createLimiter("general"),
      search: createLimiter("search"),
      discover: createLimiter("discover"),
    },
  }
  return backend
}

function localRateLimit(
  ip: string,
  bucket: RateLimitBucket,
): RateLimitResult {
  const now = Date.now()
  const limit = parseIntEnv(LIMIT_ENV[bucket].name, LIMIT_ENV[bucket].fallback)
  const key = `${bucket}:${ip}`
  const window = (localRateWindows.get(key) ?? []).filter(
    (timestamp) => now - timestamp < 60_000,
  )

  if (window.length >= limit) {
    const oldest = window[0] ?? now
    localRateWindows.set(key, window)
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)),
      degraded: false,
    }
  }

  window.push(now)
  localRateWindows.set(key, window)
  return { allowed: true, retryAfterSeconds: 0, degraded: false }
}

export async function checkRateLimit(
  ip: string,
  bucket: RateLimitBucket,
): Promise<RateLimitResult> {
  const active = getBackend()

  if (!active) {
    if (!isProductionRuntime()) return localRateLimit(ip, bucket)
    // Cached responses are still safe to serve if Upstash is not configured.
    // Uncached upstream calls are failed closed by the TMDB protection gate.
    return { allowed: true, retryAfterSeconds: 0, degraded: true }
  }

  try {
    const result = await active.limiters[bucket].limit(ip)
    if (result.success) {
      return { allowed: true, retryAfterSeconds: 0, degraded: false }
    }
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((result.reset - Date.now()) / 1000),
      ),
      degraded: false,
    }
  } catch (error) {
    console.error("Rate limiter unavailable", { bucket, error: String(error) })
    return { allowed: true, retryAfterSeconds: 0, degraded: true }
  }
}

function budgetLimit(): number {
  return parseIntEnv("TMDB_GLOBAL_BUDGET_PER_MINUTE", 300)
}

function circuitSeconds(): number {
  return parseIntEnv("TMDB_CIRCUIT_BREAKER_SECONDS", 60)
}

export async function consumeTmdbBudget(cost = 1): Promise<boolean> {
  const active = getBackend()
  const limit = budgetLimit()

  if (!active) {
    if (isProductionRuntime()) return false
    const minute = Math.floor(Date.now() / 60_000)
    if (localBudget.minute !== minute) {
      localBudget.minute = minute
      localBudget.count = 0
    }
    if (localBudget.count + cost > limit) return false
    localBudget.count += cost
    return true
  }

  try {
    const minute = Math.floor(Date.now() / 60_000)
    const key = `lobby:tmdb:budget:${minute}`
    const count = await active.redis.incrby(key, cost)
    if (count === cost) {
      await active.redis.expire(key, 120)
    }
    return count <= limit
  } catch (error) {
    console.error("TMDB budget check failed", { error: String(error) })
    return false
  }
}

export async function isTmdbCircuitOpen(
  options: { allowWithoutBackend?: boolean } = {},
): Promise<boolean> {
  const active = getBackend()

  if (!active) {
    if (isProductionRuntime() && !options.allowWithoutBackend) return true
    return Date.now() < localCircuitOpenUntil
  }

  try {
    const open = await active.redis.get("lobby:tmdb:circuit:open")
    return Boolean(open)
  } catch (error) {
    console.error("TMDB circuit check failed", { error: String(error) })
    return true
  }
}

export async function openTmdbCircuit(): Promise<void> {
  const seconds = circuitSeconds()
  const active = getBackend()

  if (!active) {
    localCircuitOpenUntil = Date.now() + seconds * 1000
    return
  }

  try {
    await active.redis.set("lobby:tmdb:circuit:open", "1", { ex: seconds })
  } catch (error) {
    console.error("TMDB circuit open failed", { error: String(error) })
  }
}

export async function acquireCooldownLock(
  key: string,
  ttlSeconds: number,
  options: { allowDegraded?: boolean } = {},
): Promise<boolean> {
  const active = getBackend()

  if (!active) {
    if (isProductionRuntime() && !options.allowDegraded) return false
    const now = Date.now()
    const existing = localLocks.get(key)
    if (existing && existing > now) return false
    localLocks.set(key, now + ttlSeconds * 1000)
    return true
  }

  try {
    const result = await active.redis.set(`lobby:lock:${key}`, "1", {
      nx: true,
      ex: ttlSeconds,
    })
    return result === "OK"
  } catch (error) {
    console.error("Cooldown lock failed", { key, error: String(error) })
    return Boolean(options.allowDegraded)
  }
}

export function isProtectionConfigured(): boolean {
  return getBackend() !== null
}

export function resetProtectionForTests(): void {
  backend = undefined
  localRateWindows.clear()
  localBudget.minute = -1
  localBudget.count = 0
  localCircuitOpenUntil = 0
  localLocks.clear()
}
