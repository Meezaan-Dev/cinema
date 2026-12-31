import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  handleDiscoverGenreRequest,
  handleDiscoverHomeRequest,
} from './discover.ts'
import { resetProtectionForTests } from './protection.ts'
import { resetMemoryStoresForTests } from './serverStore.ts'

function movie(id: number, title: string) {
  return {
    id,
    title,
    overview: '',
    poster_path: `/poster-${id}.jpg`,
    backdrop_path: `/backdrop-${id}.jpg`,
    release_date: '2026-01-01',
    genre_ids: [28],
    vote_average: 8.1,
  }
}

function mockTmdbFetch() {
  return vi.fn(async (input: unknown) => {
    const url = new URL(String(input))
    const path = url.pathname.replace(/^\/3/, '')

    if (path === '/genre/movie/list') {
      return new Response(
        JSON.stringify({ genres: [{ id: 28, name: 'Action' }] }),
        { status: 200 },
      )
    }
    if (path === '/trending/movie/week') {
      return new Response(
        JSON.stringify({
          results: [movie(1, 'Trending Film')],
          total_pages: 1,
        }),
        { status: 200 },
      )
    }
    if (path === '/movie/popular') {
      return new Response(
        JSON.stringify({
          results: [movie(2, 'Popular Film')],
          total_pages: 1,
        }),
        { status: 200 },
      )
    }
    if (path === '/movie/upcoming') {
      return new Response(
        JSON.stringify({
          results: [movie(3, 'Upcoming Film')],
          total_pages: 1,
        }),
        { status: 200 },
      )
    }
    if (path === '/discover/movie') {
      const genre = url.searchParams.get('with_genres')
      const title = genre ? `Genre ${genre}` : 'Discover Film'
      const id = genre ? Number(genre) : 4
      return new Response(
        JSON.stringify({
          results: [movie(id, title)],
          total_pages: 3,
        }),
        { status: 200 },
      )
    }
    return new Response(JSON.stringify({ status_message: 'not found' }), {
      status: 404,
    })
  })
}

describe('discover home handler', () => {
  beforeEach(() => {
    process.env.TMDB_API_KEY = 'test-key'
    process.env.TMDB_BASE_URL = 'https://tmdb.test/3'
    delete process.env.NETLIFY
    resetProtectionForTests()
    resetMemoryStoresForTests()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    delete process.env.TMDB_API_KEY
    delete process.env.TMDB_BASE_URL
    delete process.env.DISCOVER_RATE_LIMIT_PER_MINUTE
  })

  it('builds one snapshot with six upstream calls and serves it from cache', async () => {
    const fetchMock = mockTmdbFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )
    const second = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )

    expect(first.status).toBe(200)
    expect(first.headers.get('Netlify-CDN-Cache-Control')).toBe(
      'public, max-age=900, stale-while-revalidate=86400',
    )
    expect(first.headers.get('X-Lobby-Cache')).toBe('MISS')
    expect(second.headers.get('X-Lobby-Cache')).toBe('HIT')
    expect(fetchMock).toHaveBeenCalledTimes(6)

    const body = (await first.json()) as {
      data: {
        genres: { id: number; name: string }[]
        shelves: Record<string, { title: string; posterPath: string }[]>
      }
    }
    expect(body.data.genres).toEqual([{ id: 28, name: 'Action' }])
    expect(body.data.shelves.trending[0]).toMatchObject({
      id: 1,
      title: 'Trending Film',
      posterPath: '/poster-1.jpg',
    })
    expect(body.data.shelves.popular[0].title).toBe('Popular Film')
    expect(body.data.shelves.upcoming[0].title).toBe('Upcoming Film')
    expect(body.data.shelves.hidden_gems[0].title).toBe('Discover Film')
    expect(body.data.shelves.rewind[0].title).toBe('Discover Film')
  })

  it('serves a stale snapshot when a refresh fails', async () => {
    const fetchMock = mockTmdbFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )
    expect(first.status).toBe(200)

    vi.useFakeTimers()
    vi.setSystemTime(Date.now() + 31 * 60 * 1000)
    fetchMock.mockImplementation(async () => {
      return new Response('upstream down', { status: 500 })
    })

    const stale = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )

    expect(stale.status).toBe(200)
    expect(stale.headers.get('X-Lobby-Cache')).toBe('STALE')
    const body = (await stale.json()) as {
      data: { shelves: { trending: { title: string }[] } }
    }
    expect(body.data.shelves.trending[0].title).toBe('Trending Film')
  })

  it('returns a controlled error when the snapshot cannot be built', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 500 })),
    )

    const response = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )

    expect(response.status).toBe(500)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it('rate limits discover requests per IP', async () => {
    process.env.DISCOVER_RATE_LIMIT_PER_MINUTE = '1'
    resetProtectionForTests()
    const fetchMock = mockTmdbFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )
    const second = await handleDiscoverHomeRequest(
      new Request('http://localhost/api/discover/home'),
    )

    expect(first.status).toBe(200)
    expect(second.status).toBe(429)
    expect(Number(second.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledTimes(6)
  })
})

describe('discover genre handler', () => {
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
  })

  it('uses fixed server-side discover parameters and caches by genre/page', async () => {
    const fetchMock = mockTmdbFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = await handleDiscoverGenreRequest(
      new Request('http://localhost/api/discover/genre?id=28&page=1'),
    )
    const second = await handleDiscoverGenreRequest(
      new Request('http://localhost/api/discover/genre?id=28&page=1'),
    )

    expect(first.status).toBe(200)
    expect(second.headers.get('X-Lobby-Cache')).toBe('HIT')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toBe('/3/discover/movie')
    expect(url.searchParams.get('with_genres')).toBe('28')
    expect(url.searchParams.get('sort_by')).toBe('popularity.desc')
    expect(url.searchParams.get('vote_count.gte')).toBe('80')
    expect(url.searchParams.get('include_adult')).toBe('false')
    expect(url.searchParams.get('page')).toBe('1')

    const body = (await first.json()) as {
      data: { results: { title: string }[]; totalPages: number }
    }
    expect(body.data.results[0].title).toBe('Genre 28')
    expect(body.data.totalPages).toBe(3)
  })

  it('rejects invalid genre requests without calling TMDB', async () => {
    const fetchMock = mockTmdbFetch()
    vi.stubGlobal('fetch', fetchMock)

    const badId = await handleDiscoverGenreRequest(
      new Request('http://localhost/api/discover/genre?id=abc'),
    )
    const badPage = await handleDiscoverGenreRequest(
      new Request('http://localhost/api/discover/genre?id=28&page=99'),
    )
    const extra = await handleDiscoverGenreRequest(
      new Request(
        'http://localhost/api/discover/genre?id=28&sort_by=original_title.asc',
      ),
    )

    expect(badId.status).toBe(400)
    expect(badPage.status).toBe(400)
    expect(extra.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
