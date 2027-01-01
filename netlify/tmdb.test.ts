import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import tmdbFunction from './functions/tmdb.ts'

describe('netlify tmdb function', () => {
  beforeEach(() => {
    process.env.TMDB_API_KEY = 'test-key'
    process.env.TMDB_BASE_URL = 'https://tmdb.test/3'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.TMDB_API_KEY
    delete process.env.TMDB_BASE_URL
  })

  it('proxies GET requests through the existing TMDB handler', async () => {
    const fetchMock = vi.fn(async (...args: unknown[]) => {
      void args
      return new Response(JSON.stringify({ genres: [] }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await tmdbFunction(
      new Request(
        'https://lobby.test/api/tmdb?endpoint=%2Fgenre%2Fmovie%2Flist',
        { headers: { 'user-agent': 'Mozilla/5.0' } },
      ),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ data: { genres: [] } })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'https://tmdb.test/3/genre/movie/list?',
    )
  })

  it('returns JSON errors and preserves handler status codes', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await tmdbFunction(
      new Request(
        'https://lobby.test/api/tmdb?endpoint=%2Fgenre%2Fmovie%2Flist',
        { method: 'POST' },
      ),
    )

    expect(response.status).toBe(405)
    expect(await response.json()).toEqual({
      error: { message: 'Method not allowed', code: 'method', status: 405 },
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
