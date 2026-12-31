import { refreshDiscoverSnapshot } from "../../api/discover"

export const config = {
  schedule: "*/15 * * * *",
}

export default async function refreshDiscoverFunction(): Promise<void> {
  const snapshot = await refreshDiscoverSnapshot({ scheduled: true })
  if (!snapshot) {
    console.log("Discover refresh skipped: another refresh is in progress.")
    return
  }
  console.log("Discover snapshot refreshed", {
    generatedAt: snapshot.generatedAt,
    shelves: Object.keys(snapshot.shelves).length,
  })
}
