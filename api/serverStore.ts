import { getStore } from "@netlify/blobs"

import { env } from "./env"

export interface KeyValueStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
}

const memoryStores = new Map<string, Map<string, string>>()

export function createMemoryStore(
  backing: Map<string, string> = new Map(),
): KeyValueStore {
  return {
    async get(key) {
      return backing.get(key) ?? null
    },
    async set(key, value) {
      backing.set(key, value)
    },
    async delete(key) {
      backing.delete(key)
    },
  }
}

function useNetlifyBlobs(): boolean {
  return Boolean(
    env("NETLIFY_BLOBS_CONTEXT") ||
      env("AWS_LAMBDA_FUNCTION_NAME") ||
      env("NETLIFY") ||
      env("SITE_ID"),
  )
}

function getMemoryStore(namespace: string): KeyValueStore {
  let backing = memoryStores.get(namespace)
  if (!backing) {
    backing = new Map()
    memoryStores.set(namespace, backing)
  }
  return createMemoryStore(backing)
}

export function getKeyValueStore(namespace: string): KeyValueStore {
  if (useNetlifyBlobs()) {
    try {
      const store = getStore({ name: namespace, consistency: "strong" })
      return {
        get: async (key) => (await store.get(key, { type: "text" })) ?? null,
        set: async (key, value) => {
          await store.set(key, value)
        },
        delete: async (key) => {
          await store.delete(key)
        },
      }
    } catch (error) {
      console.error("Netlify Blobs unavailable; falling back to memory", {
        namespace,
        error: String(error),
      })
    }
  }
  return getMemoryStore(namespace)
}

export interface CacheEntry<T> {
  value: T
  fresh: boolean
}

interface StoredCacheRecord<T> {
  value: T
  expiresAt: number
  staleUntil: number
}

export async function readJsonCache<T>(
  store: KeyValueStore,
  key: string,
): Promise<CacheEntry<T> | null> {
  try {
    const raw = await store.get(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredCacheRecord<T>
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.expiresAt !== "number" ||
      typeof parsed.staleUntil !== "number"
    ) {
      return null
    }
    const now = Date.now()
    if (now > parsed.staleUntil) {
      await store.delete(key)
      return null
    }
    return { value: parsed.value, fresh: now <= parsed.expiresAt }
  } catch (error) {
    console.error("Cache read failed", { key, error: String(error) })
    return null
  }
}

export async function writeJsonCache<T>(
  store: KeyValueStore,
  key: string,
  value: T,
  freshTtlMs: number,
  staleTtlMs: number,
): Promise<void> {
  const now = Date.now()
  const record: StoredCacheRecord<T> = {
    value,
    expiresAt: now + freshTtlMs,
    staleUntil: now + Math.max(freshTtlMs, staleTtlMs),
  }
  try {
    await store.set(key, JSON.stringify(record))
  } catch (error) {
    console.error("Cache write failed", { key, error: String(error) })
  }
}

export function resetMemoryStoresForTests(): void {
  memoryStores.clear()
}
