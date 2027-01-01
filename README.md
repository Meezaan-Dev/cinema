# LOBBY.

Saw it? Save it. LOBBY. is a home for every movie you watch on the big screen — turn every screening into a collectible ticket stub.

## What you can do

- **The Collection** — a movie-binder gallery of every memory you've saved, with flipbook navigation, format filters, rewatch badges, and a ticket-style showcase
- **Discover** — sign-in-gated trending, popular, 90s rewind, top-rated gems, and coming-soon shelves powered by TMDB, plus search and genre filters
- **Saved memories** — record the movie, date, cinema, viewing format, occasion, companions, and a personal note
- **Collectible tickets** — four ticket styles (Classic Stub, Premiere, VHS Edition, Cinematic) with PNG export and share
- **Profile** — stats, favourites, avatar upload, and default ticket style
- **Google sign-in** — Firebase Auth with saved memories and profile data in Firestore

## Routes

| Path | Purpose |
|------|---------|
| `/` | Gallery / The Collection |
| `/discover` | Discover movies, search, and filter by genre (sign-in required) |
| `/profile` | Profile, stats, and favourites |
| `/legal` | Legal and credits |
| `/memory/:memoryId` | Memory detail with tickets and actions |
| `/lobby/*` | Legacy paths redirect to the equivalent root route |

## Tech stack

- **Frontend:** Vue 3, TypeScript, Vite, Vue Router, Pinia, Tailwind CSS 4, lucide-vue-next
- **Data:** TMDB via a server-side proxy at `/api/tmdb`
- **Auth & storage:** Firebase Auth (Google) and Firestore
- **Ticket export:** html-to-image

## Project layout

```
api/                 Server handlers (TMDB proxy) and tests
public/images/       LOBBY. artwork and images
src/components/      UI, ticket, and layout components
src/composables/     Shared LOBBY. actions
src/lib/             Firebase, TMDB, and ticket utilities
src/pages/           Route-level views
src/stores/          Pinia auth and collection stores
src/router/          Vue Router config
src/types.ts         Shared LOBBY. types
src/index.css        Tailwind theme and LOBBY. styles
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

**Security note:** `TMDB_API_KEY` and `TMDB_BASE_URL` must never be prefixed with `VITE_` — they must stay server-side only. The Firebase web config values are client-side identifiers, not secrets.

Publish `firestore.rules` to your Firebase project so users can read and write their own memories and profile.

## API routes

| Route | Role |
|-------|------|
| `/api/tmdb` | Secure proxy for TMDB API requests via the Vercel handler or the Netlify Function adapter |

## Scripts

```bash
npm run dev      # Vite + local /api stub
npm run build    # Typecheck + production bundle
npm run lint     # ESLint
npm run test     # Vitest (API route unit tests)
npm run preview  # Preview production build
```

## Operational notes

- **TMDB** credentials are server-side only, proxied through `/api/tmdb`. The API key is never exposed to the browser.
- **Firebase** fallbacks point at the existing LOBBY. project; set the `VITE_FIREBASE_*` variables to use your own project.
- Ticket exports fetch TMDB artwork directly from the image CDN so client-side PNG rendering works across origins.
