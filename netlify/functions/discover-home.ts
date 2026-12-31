import { handleDiscoverHomeRequest } from "../../api/discover"

export const config = {
  path: "/api/discover/home",
}

export default async function discoverHomeFunction(
  request: Request,
): Promise<Response> {
  return handleDiscoverHomeRequest(request)
}
