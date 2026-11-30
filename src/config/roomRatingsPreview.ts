/**
 * Configurable sample ratings and review counts displayed when a room has zero
 * verified guest reviews in Cloud Firestore.
 *
 * IMPORTANT:
 * - Always clearly labeled "Sample Data" in the UI whenever shown so sample
 *   ratings are never misrepresented as verified customer feedback.
 * - Never mixed with genuine Cloud Firestore reviews: as soon as a room has
 *   1 or more approved Firestore reviews, live Firestore data replaces this.
 */

export interface DevPreviewRoomRating {
  averageRating: number;
  totalReviews: number;
}

export const DEMO_PREVIEW_RATINGS_ENABLED: boolean =
  import.meta.env.VITE_ENABLE_DEMO_RATINGS !== 'false';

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

export function getSampleRoomRating(
  roomId: string,
  roomName?: string
): DevPreviewRoomRating | undefined {
  if (DEV_SAMPLE_ROOM_RATINGS[roomId]) {
    return DEV_SAMPLE_ROOM_RATINGS[roomId];
  }
  if (!roomName) return undefined;
  const slug = roomName.trim().toLowerCase().replace(/\s+/g, '-');
  return DEV_SAMPLE_ROOM_RATINGS[slug];
}
