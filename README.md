# LOBBY.

Saw it? Save it. LOBBY. is a home for every movie you watch on the big screen — turn every screening into a collectible ticket stub.

## What you can do

- **The Collection** — a movie-binder gallery of every memory you've saved, with flipbook navigation, format filters, rewatch badges, and a ticket-style showcase
- **Discover** — trending, popular, 90s rewind, top-rated gems, and coming-soon shelves powered by TMDB, plus search and genre filters
- **Saved memories** — record the movie, date, cinema, viewing format, occasion, companions, and a personal note
- **Collectible tickets** — four ticket styles (Classic Stub, Premiere, VHS Edition, Cinematic) with PNG export and share
- **Profile** — stats, favourites, avatar upload, and default ticket style
- **Google sign-in** — Firebase Auth with saved memories and profile data in Firestore

## Routes

| Path | Purpose |
|------|---------|
| `/` | Gallery / The Collection |
| `/discover` | Discover movies, search, and filter by genre |
| `/profile` | Profile, stats, and favourites |
| `/legal` | Legal and credits |
| `/memory/:memoryId` | Memory detail with tickets and actions |
| `/lobby/*` | Legacy paths redirect to the equivalent root route |

## Tech stack

- **Frontend:** Vue 3, TypeScript, Vite, Vue Router, Pinia, Tailwind CSS 4, lucide-vue-next
- **Data:** TMDB via Netlify Functions, with a precomputed Discover snapshot in Netlify Blobs
- **Protection:** Upstash Redis rate limiting, global TMDB budget, circuit breaker and stale caching
- **Auth & storage:** Firebase Auth (Google) and Firestore
- **Ticket export:** html-to-image

## Project layout

```
api/                 Shared API handlers, caching, protection and tests
netlify/functions/   Netlify Functions v2 routes and scheduled refresh
public/images/       LOBBY. artwork and images
src/components/      UI, ticket, and layout components
src/composables/     Shared LOBBY. actions
src/lib/             Firebase, TMDB, and ticket utilities
src/pages/           Route-level views
src/stores/          Pinia auth and collection stores
src/router/          Vue Router config
src/types.ts         Shared LOBBY. types
src/index.css        Tailwind theme and LOBBY. styles
netlify.toml         Netlify build, functions and SPA redirects
```

## Setup

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

## Environment

Create a `.env` file in the project root:

```env
# Server-side TMDB credentials — never prefix with VITE_
TMDB_API_KEY=your_tmdb_v3_api_key
TMDB_BASE_URL=https://api.themoviedb.org/3

# Upstash Redis — server-side rate limiting, TMDB budget and circuit breaker
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Optional protection tuning
API_RATE_LIMIT_PER_MINUTE=60
SEARCH_RATE_LIMIT_PER_MINUTE=20
DISCOVER_RATE_LIMIT_PER_MINUTE=120
TMDB_GLOBAL_BUDGET_PER_MINUTE=300
TMDB_CIRCUIT_BREAKER_SECONDS=60

# Client-side TMDB image CDN (not a secret)
VITE_TMDB_IMAGE_BASE_URL=https://image.tmdb.org/t/p

# LOBBY. — Firebase web app config (client-side, not secrets)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
VITE_FIREBASE_FIRESTORE_DATABASE_ID=
```

Restart the dev server after changing env vars.

**Security note:** `TMDB_API_KEY`, `TMDB_BASE_URL`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` must never be prefixed with `VITE_` — they must stay server-side only. The Firebase web config values are client-side identifiers, not secrets.

Publish `firestore.rules` to your Firebase project so users can read and write their own memories and profile.

## Netlify deployment

1. Connect the repository to a Netlify site. `netlify.toml` sets the build command, `dist` publish directory, `netlify/functions` functions directory and SPA fallback.
2. Create an Upstash Redis database and add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Netlify environment variables.
3. Add `TMDB_API_KEY`, `TMDB_BASE_URL` and the `VITE_*` Firebase variables in Netlify environment variables.
4. Deploy. The `refresh-discover` scheduled function runs every 15 minutes and stores one Discover snapshot in Netlify Blobs (`lobby-discover`). Netlify Blobs is configured automatically for the site's functions.

If Upstash is temporarily unavailable, cached snapshots and cached API responses continue to work while uncached TMDB requests fail closed instead of leaking traffic upstream.

## API routes

| Route | Role |
|-------|------|
| `/api/discover/home` | One cached Discover payload (genres + shelves) stored in Netlify Blobs |
| `/api/discover/genre` | Cached genre browsing with fixed server-side TMDB filters |
| `/api/tmdb` | Restricted proxy for `/search/movie` and `/movie/:id` with server caching |
| `refresh-discover` | Scheduled (every 15 min) Netlify Function that rebuilds the Discover snapshot |

## Scripts

```bash
npm run dev      # Vite + local /api stub
npm run build    # Typecheck + production bundle
npm run lint     # ESLint
npm run test     # Vitest (API route unit tests)
npm run preview  # Preview production build
```

## Operational notes

- **TMDB** credentials are server-side only. Discover is precomputed into Netlify Blobs by a 15-minute scheduled function and served from a single `/api/discover/home` request, so traffic spikes do not multiply TMDB calls.
- **Protection** uses Upstash Redis per-IP sliding windows (search is stricter than general API calls), a global outbound TMDB budget per minute and a circuit breaker that opens after TMDB returns 429. Search, movie details and genres use server-side caches with stale fallbacks.
- **Local development** uses in-memory fallbacks for Blobs, Redis and the snapshot store when no Netlify/Upstash credentials are present; Vite serves the same API handlers at `/api/*`.
- **Firebase** fallbacks point at the existing LOBBY. project; set the `VITE_FIREBASE_*` variables to use your own project.
- Ticket exports fetch TMDB artwork directly from the image CDN so client-side PNG rendering works across origins.
