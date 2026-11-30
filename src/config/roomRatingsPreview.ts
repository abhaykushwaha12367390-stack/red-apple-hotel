/**
 * Configurable development-only sample ratings and review counts for previewing
 * the star-rating UI across all six room categories.
 *
 * IMPORTANT:
 * - Strictly gated by `import.meta.env.DEV` so production builds (`vite build`)
 *   never include or display sample ratings.
 * - Never mixed with genuine Cloud Firestore reviews: if a room has 1 or more
 *   approved Firestore reviews, live Firestore data always takes precedence.
 */

export interface DevPreviewRoomRating {
  averageRating: number;
  totalReviews: number;
}

export const DEMO_PREVIEW_RATINGS_ENABLED: boolean =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_RATINGS !== 'false';

export const DEV_SAMPLE_ROOM_RATINGS: Record<string, DevPreviewRoomRating> = {
  'standard-room': {
    averageRating: 4.3,
    totalReviews: 64,
  },
  'deluxe-room': {
    averageRating: 4.5,
    totalReviews: 92,
  },
  'super-deluxe-room': {
    averageRating: 4.8,
    totalReviews: 126,
  },
  'executive-room': {
    averageRating: 4.6,
    totalReviews: 78,
  },
  'family-room': {
    averageRating: 4.7,
    totalReviews: 112,
  },
  'premium-suite': {
    averageRating: 4.9,
    totalReviews: 54,
  },
};
