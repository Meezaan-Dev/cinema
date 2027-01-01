import tmdbHandler from '../../api/tmdb'
import type { ApiRequest, ApiResponse } from '../../api/serverUtils'

export default async function tmdbFunction(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    headers[key] = value
  })

  const responseHeaders = new Headers()
  let statusCode = 200
  let responseBody: unknown = null

  const res: ApiResponse = {
    status(code) {
      statusCode = code
      return res
    },
    setHeader(name, value) {
      responseHeaders.set(name, value)
    },
    json(body) {
      responseBody = body
      responseHeaders.set('content-type', 'application/json; charset=utf-8')
    },
  }

  const req: ApiRequest = {
    method: request.method,
    url: `${url.pathname}${url.search}`,
    headers,
  }

  await tmdbHandler(req, res)

  return new Response(JSON.stringify(responseBody), {
    status: statusCode,
    headers: responseHeaders,
  })
}
