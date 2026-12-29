export type TicketTemplate =
  | 'classic_stub'
  | 'premiere'
  | 'vhs_edition'
  | 'cinematic';

export type ViewingFormat =
  | '2D'
  | '3D'
  | 'IMAX'
  | '4DX'
  | 'Prestige'
  | 'Other'
  | '';

export type Occasion =
  | 'Solo'
  | 'Date night'
  | 'Friends'
  | 'Family'
  | 'Special occasion'
  | '';

export const VIEWING_FORMATS: Exclude<ViewingFormat, ''>[] = [
  '2D',
  '3D',
  'IMAX',
  '4DX',
  'Prestige',
  'Other',
];

export const OCCASIONS: Exclude<Occasion, ''>[] = [
  'Solo',
  'Date night',
  'Friends',
  'Family',
  'Special occasion',
];

export interface TicketTemplateMeta {
  id: TicketTemplate;
  name: string;
  tagline: string;
}

export const TICKET_TEMPLATES: TicketTemplateMeta[] = [
  {
    id: 'classic_stub',
    name: 'Classic Stub',
    tagline: 'Perforated archival paper & bold ink',
  },
  {
    id: 'premiere',
    name: 'Premiere',
    tagline: 'Minimal gala framing & full artwork',
  },
  {
    id: 'vhs_edition',
    name: 'VHS Edition',
    tagline: 'Retro slipcase in red & cream',
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    tagline: 'Widescreen frame & expressive title',
  },
];

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface MovieSummary {
  id: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  genreIds: number[];
  voteAverage: number | null;
}

export interface MovieDetail {
  id: number;
  title: string;
  tagline: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  runtime: number | null;
  genres: TmdbGenre[];
  voteAverage: number | null;
  status: string;
}

export interface CinemaMemory {
  id: string;
  userId: string;
  tmdbMovieId: number;
  cinemaName: string;
  cinemaLocation: string;
  watchedAt: string; // YYYY-MM-DD
  viewingFormat: ViewingFormat;
  occasion: Occasion;
  personalNote: string;
  ticketTemplate: TicketTemplate;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CinemaMemoryInput {
  tmdbMovieId: number;
  cinemaName: string;
  cinemaLocation: string;
  watchedAt: string;
  viewingFormat: ViewingFormat;
  occasion: Occasion;
  personalNote: string;
  ticketTemplate: TicketTemplate;
}

export const MAX_FAVORITE_THEATRES = 5;

export interface FavoriteTheatre {
  cinemaName: string;
  cinemaLocation: string;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  defaultTicketTemplate: TicketTemplate;
  favoriteTheatres: FavoriteTheatre[];
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type AppTab = 'gallery' | 'discover' | 'profile' | 'legal';

export type DiscoverCategory =
  | 'trending'
  | 'popular'
  | 'upcoming'
  | 'hidden_gems'
  | 'rewind'
  | 'cult_classics'
  | 'friday_night';
