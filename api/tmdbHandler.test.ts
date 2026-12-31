import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetProtectionForTests } from './protection.ts'
import { resetMemoryStoresForTests } from './serverStore.ts'
import { handleTmdbRequest } from './tmdb.ts'

function invoke(
  options: {
    method?: string
    url?: string
    headers?: Record<string, string>
  } = {},
) {
  const request = new Request(
    new URL(options.url || '/api/tmdb', 'http://localhost'),
    {
      method: options.method || 'GET',
      headers: options.headers,
    },
  )
  return handleTmdbRequest(request)
}

async function jsonBody(response: Response): Promise<unknown> {
  return response.json()
}

describe('tmdbHandler', () => {
  beforeEach(() => {
    process.env.TMDB_API_KEY = 'test-key'
    process.env.TMDB_BASE_URL = 'https://tmdb.test/3'
    delete process.env.NETLIFY
    resetProtectionForTests()
    resetMemoryStoresForTests()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.TMDB_API_KEY
    delete process.env.TMDB_BASE_URL
    delete process.env.SEARCH_RATE_LIMIT_PER_MINUTE
    delete process.env.NETLIFY
  })

  it('serves valid search requests with Netlify cache headers', async () => {
    const fetchMock = vi.fn(async (...args: unknown[]) => {
      void args
      return new Response(
        JSON.stringify({ page: 1, results: [{ id: 1, title: 'Test' }] }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await invoke({
      url: '/api/tmdb?endpoint=%2Fsearch%2Fmovie&query=matrix&page=1&include_adult=false',
      headers: { 'user-agent': 'Mozilla/5.0' },
    })

    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'https://tmdb.test/3/search/movie?',
    )
    expect(String(fetchMock.mock.calls[0][0])).toContain('query=matrix')
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=0, must-revalidate',
    )
    expect(response.headers.get('Netlify-CDN-Cache-Control')).toBe(
      'public, max-age=60, stale-while-revalidate=300',
    )
    expect(response.headers.get('X-Lobby-Cache')).toBe('MISS')
    expect(await jsonBody(response)).toEqual({
      data: { page: 1, results: [{ id: 1, title: 'Test' }] },
    })
  })

  it('serves repeated search requests from the server cache', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const url =
      '/api/tmdb?endpoint=%2Fsearch%2Fmovie&query=matrix&page=1&include_adult=false'
    const first = await invoke({ url })
    const second = await invoke({
      url: '/api/tmdb?endpoint=%2Fsearch%2Fmovie&query=%20%20Matrix%20&page=1&include_adult=false',
    })

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(second.headers.get('X-Lobby-Cache')).toBe('HIT')
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('caches movie details with the longer CDN policy', async () => {
    const fetchMock = vi.fn(async (...args: unknown[]) => {
      void args
      return new Response(JSON.stringify({ id: 123, title: 'Movie' }), {
        status: 200,
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await invoke({
      url: '/api/tmdb?endpoint=%2Fmovie%2F123',
      headers: { 'user-agent': 'Mozilla/5.0' },
    })

    expect(response.status).toBe(200)
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'https://tmdb.test/3/movie/123?',
    )
    expect(response.headers.get('Netlify-CDN-Cache-Control')).toBe(
      'public, max-age=21600, stale-while-revalidate=86400',
    )
  })

  it('blocks unwanted crawlers before calling TMDB', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await invoke({
      url: '/api/tmdb?endpoint=%2Fsearch%2Fmovie&query=matrix',
      headers: { 'user-agent': 'meta-externalagent/1.1' },
    })

    expect(response.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await jsonBody(response)).toEqual({
      error: {
        message: 'Crawler is not allowed.',
        code: 'blocked-crawler',
        status: 403,
      },
    })
  })

  it('rejects non-GET requests before calling TMDB', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await invoke({
      method: 'POST',
      url: '/api/tmdb?endpoint=%2Fsearch%2Fmovie&query=matrix',
    })

    expect(response.status).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects endpoints removed from the public proxy', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await invoke({
      url: '/api/tmdb?endpoint=%2Fgenre%2Fmovie%2Flist',
    })

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
    expect((await jsonBody(response)) as { error: { code: string } }).toMatchObject({
      error: { code: 'invalid-endpoint' },
    })
  })

  it('rejects extra params on movie detail requests', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await invoke({
      url: '/api/tmdb?endpoint=%2Fmovie%2F123&append_to_response=credits',
    })

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('opens the circuit after a TMDB 429 and stops upstream calls', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ status_message: 'slow down' }), {
        status: 429,
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const first = await invoke({ url: '/api/tmdb?endpoint=%2Fmovie%2F123' })
    const second = await invoke({ url: '/api/tmdb?endpoint=%2Fmovie%2F456' })

    expect(first.status).toBe(429)
    expect(first.headers.get('Retry-After')).toBe('60')
    expect(second.status).toBe(503)
    expect((await jsonBody(second)) as { error: { code: string } }).toMatchObject({
      error: { code: 'tmdb-circuit-open' },
    })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('serves cached data but fails closed for uncached upstream calls in production without Upstash', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ id: 123, title: 'Movie' }), {
        status: 200,
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const primed = await invoke({ url: '/api/tmdb?endpoint=%2Fmovie%2F123' })
    expect(primed.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledOnce()

    process.env.NETLIFY = 'true'
    resetProtectionForTests()

    const cached = await invoke({ url: '/api/tmdb?endpoint=%2Fmovie%2F123' })
    expect(cached.status).toBe(200)
    expect(cached.headers.get('X-Lobby-Cache')).toBe('HIT')

    const uncached = await invoke({ url: '/api/tmdb?endpoint=%2Fmovie%2F999' })
    expect(uncached.status).toBe(503)
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('rate limits per IP and returns Retry-After', async () => {
    process.env.SEARCH_RATE_LIMIT_PER_MINUTE = '2'
    resetProtectionForTests()
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const base =
      '/api/tmdb?endpoint=%2Fsearch%2Fmovie&page=1&include_adult=false&query='
    const first = await invoke({ url: `${base}one` })
    const second = await invoke({ url: `${base}two` })
    const third = await invoke({ url: `${base}three` })

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(third.status).toBe(429)
    expect(Number(third.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
