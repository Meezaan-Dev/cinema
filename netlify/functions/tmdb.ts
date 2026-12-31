import { handleTmdbRequest } from "../../api/tmdb"

export const config = {
  path: "/api/tmdb",
}

export default async function tmdbFunction(request: Request): Promise<Response> {
  return handleTmdbRequest(request)
}
