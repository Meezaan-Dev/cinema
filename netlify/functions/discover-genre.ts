import { handleDiscoverGenreRequest } from "../../api/discover"

export const config = {
  path: "/api/discover/genre",
}

export default async function discoverGenreFunction(
  request: Request,
): Promise<Response> {
  return handleDiscoverGenreRequest(request)
}
