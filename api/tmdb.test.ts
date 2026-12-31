import { describe, expect, it } from 'vitest'

import { isBlockedCrawlerUserAgent } from './crawlerGuards.ts'
import { isValidEndpoint, validateParams } from './tmdb.ts'

describe('isValidEndpoint', () => {
  it('accepts the movie search and detail endpoints LOBBY uses', () => {
    expect(isValidEndpoint('/search/movie')).toBe(true)
    expect(isValidEndpoint('/movie/123')).toBe(true)
    expect(isValidEndpoint('/movie/999999')).toBe(true)
  })

  it('rejects endpoints that are no longer part of the public proxy', () => {
    expect(isValidEndpoint('/movie/popular')).toBe(false)
    expect(isValidEndpoint('/movie/now_playing')).toBe(false)
    expect(isValidEndpoint('/movie/top_rated')).toBe(false)
    expect(isValidEndpoint('/movie/upcoming')).toBe(false)
    expect(isValidEndpoint('/tv/popular')).toBe(false)
    expect(isValidEndpoint('/trending/movie/week')).toBe(false)
    expect(isValidEndpoint('/trending/all/week')).toBe(false)
    expect(isValidEndpoint('/search/tv')).toBe(false)
    expect(isValidEndpoint('/search/person')).toBe(false)
    expect(isValidEndpoint('/discover/movie')).toBe(false)
    expect(isValidEndpoint('/genre/movie/list')).toBe(false)
    expect(isValidEndpoint('/movie/123/credits')).toBe(false)
    expect(isValidEndpoint('/movie/123/watch/providers')).toBe(false)
    expect(isValidEndpoint('/person/789/combined_credits')).toBe(false)
  })

  it('rejects unknown and malformed endpoints', () => {
    expect(isValidEndpoint('/some/random/path')).toBe(false)
    expect(isValidEndpoint('/movie/delete/123')).toBe(false)
    expect(isValidEndpoint('/admin')).toBe(false)
    expect(isValidEndpoint('/')).toBe(false)
    expect(isValidEndpoint('')).toBe(false)
    expect(isValidEndpoint('movie/popular')).toBe(false)
  })

  it('rejects non-numeric and out-of-range movie IDs', () => {
    expect(isValidEndpoint('/movie/abc')).toBe(false)
    expect(isValidEndpoint('/movie/0')).toBe(false)
    expect(isValidEndpoint('/movie/999999999999999999999')).toBe(false)
    expect(isValidEndpoint('/movie/<script>')).toBe(false)
  })
})

describe('validateParams', () => {
  it('returns cleaned params for valid search input', () => {
    const result = validateParams({
      query: '  The   Matrix  ',
      page: 1,
      include_adult: false,
      language: 'en-ZA',
    })
    expect(result).toEqual({
      query: 'The Matrix',
      page: '1',
      include_adult: 'false',
      language: 'en-ZA',
    })
  })

  it('strips undefined, null, and empty strings', () => {
    const result = validateParams({
      page: 1,
      query: undefined,
      extra: '',
      nothing: null,
    })
    expect(result).toEqual({ page: '1' })
  })

  it('truncates search queries to 100 characters', () => {
    const longQuery = 'a'.repeat(500)
    const result = validateParams({ query: longQuery })
    expect(result).toBeDefined()
    expect(result!.query).toHaveLength(100)
  })

  it('rejects invalid page numbers and caps pages at 20', () => {
    expect(validateParams({ page: 0 })).toBeNull()
    expect(validateParams({ page: -1 })).toBeNull()
    expect(validateParams({ page: 21 })).toBeNull()
    expect(validateParams({ page: 'abc' })).toBeNull()
    expect(validateParams({ page: 20 })).toEqual({ page: '20' })
  })

  it('rejects invalid include_adult and language values', () => {
    expect(validateParams({ include_adult: 'yes' })).toBeNull()
    expect(validateParams({ include_adult: '1' })).toBeNull()
    expect(validateParams({ language: 'english' })).toBeNull()
  })

  it('rejects params with HTML/special characters', () => {
    expect(validateParams({ query: '<script>alert(1)</script>' })).toBeNull()
    expect(validateParams({ query: 'foo & bar' })).toBeNull()
    expect(validateParams({ query: 'quote"test' })).toBeNull()
  })

  it('rejects params that were only needed by the old discover/tv proxy', () => {
    expect(validateParams({ with_genres: '28' })).toBeNull()
    expect(validateParams({ sort_by: 'popularity.desc' })).toBeNull()
    expect(validateParams({ append_to_response: 'credits' })).toBeNull()
    expect(validateParams({ with_watch_providers: '9|119' })).toBeNull()
    expect(
      validateParams({ 'primary_release_date.lte': '2026-11-14' }),
    ).toBeNull()
  })

  it('rejects unknown param keys', () => {
    expect(validateParams({ api_key: 'secret' })).toBeNull()
    expect(validateParams({ admin: 'true' })).toBeNull()
    expect(validateParams({ password: 'hack' })).toBeNull()
  })

  it('returns empty object for empty params', () => {
    expect(validateParams({})).toEqual({})
  })
})

describe('isBlockedCrawlerUserAgent', () => {
  it('blocks Meta external crawler user agents case-insensitively', () => {
    expect(isBlockedCrawlerUserAgent('Meta-ExternalAgent/1.1')).toBe(true)
    expect(
      isBlockedCrawlerUserAgent(
        'Mozilla/5.0 compatible; meta-externalfetcher/1.1',
      ),
    ).toBe(true)
  })

  it('does not block normal crawler user agents', () => {
    expect(isBlockedCrawlerUserAgent('facebookexternalhit/1.1')).toBe(false)
    expect(isBlockedCrawlerUserAgent('Googlebot/2.1')).toBe(false)
    expect(isBlockedCrawlerUserAgent(undefined)).toBe(false)
  })
})
