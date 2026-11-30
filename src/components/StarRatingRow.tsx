import { useId } from 'react';

interface StarRatingRowProps {
  rating: number;
  maxStars?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 15,
  md: 18,
  lg: 22,
} as const;

const STAR_PATH =
  'M12 2.25l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.27l-5.88 3.09 1.12-6.55L2.48 9.17l6.58-.96L12 2.25z';

// Exact horizontal bounds of STAR_PATH inside the 24x24 viewBox so fractional
// values (e.g., 0.3, 0.5, 0.8) map accurately across the visible star width.
const GLYPH_LEFT_X = 2.48;
const GLYPH_WIDTH = 19.04;

export function StarRatingRow({
  rating,
  maxStars = 5,
  size = 'md',
  className = '',
}: StarRatingRowProps) {
  const rawId = useId();
  const safeBaseId = rawId.replace(/[^a-zA-Z0-9_-]/g, '') || 'star';
  const clamped = Math.max(0, Math.min(maxStars, rating));
  const pixelSize = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 ${className}`}
      role="img"
      aria-label={`${clamped.toFixed(1)} out of ${maxStars} stars`}
    >
      {Array.from({ length: maxStars }, (_, idx) => {
        const fillRatio = Math.max(0, Math.min(1, clamped - idx));
        const clipWidth =
          fillRatio <= 0
            ? 0
            : fillRatio >= 1
            ? 24
            : Number((GLYPH_LEFT_X + GLYPH_WIDTH * fillRatio).toFixed(2));
        const clipId = `${safeBaseId}-star-${idx}`;

        return (
          <svg
            key={idx}
            width={pixelSize}
            height={pixelSize}
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x="0" y="0" width={clipWidth} height="24" />
              </clipPath>
            </defs>
            {/* Subtle light grey base for unfilled star or unfilled portion */}
            <path
              d={STAR_PATH}
              fill="#E4E4E8"
              stroke="#CCCCD4"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            {/* Rich golden fill (#D4AF65) clipped to exact rating fraction */}
            {clipWidth > 0 && (
              <path
                d={STAR_PATH}
                fill="#D4AF65"
                stroke="#BC9649"
                strokeWidth="0.9"
                strokeLinejoin="round"
                clipPath={`url(#${clipId})`}
              />
            )}
          </svg>
        );
      })}
    </span>
  );
}
