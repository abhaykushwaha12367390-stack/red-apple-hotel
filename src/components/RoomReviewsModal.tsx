import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MessageSquarePlus,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type { RoomCategory } from '@/src/data/roomsData';
import { useHotelStore } from '@/src/context/HotelStoreContext';
import { StarRatingRow } from '@/src/components/StarRatingRow';

interface RoomReviewsModalProps {
  room: RoomCategory | null;
  initialMode?: 'read' | 'write';
  onClose: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Exceptional',
};

function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function RoomReviewsModal({
  room,
  initialMode = 'read',
  onClose,
}: RoomReviewsModalProps) {
  const { roomRatingsMap, submitRoomReview } = useHotelStore();
  const [activeTab, setActiveTab] = useState<'read' | 'write'>(initialMode);
  const [guestName, setGuestName] = useState('');
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (!room) return;
    setActiveTab(initialMode);
    setFormError(null);
    setSubmittedSuccess(false);
  }, [room, initialMode]);

  useEffect(() => {
    if (!room) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [room, onClose]);

  if (!room) return null;

  const summary = roomRatingsMap[room.id] ?? {
    roomId: room.id,
    averageRating: 0,
    totalReviews: 0,
    approvedReviews: [],
  };

  const effectiveStarValue = hoveredRating || selectedRating;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Silent honeypot rejection for automated bots
    if (honeypot.trim().length > 0) {
      setSubmittedSuccess(true);
      return;
    }

    if (guestName.trim().length < 2) {
      setFormError('Please enter your name (minimum 2 characters).');
      return;
    }

    setSubmitting(true);
    const result = await submitRoomReview({
      roomId: room.id,
      roomName: room.name,
      guestName: guestName.trim(),
      rating: selectedRating,
      comment: comment.trim(),
    });
    setSubmitting(false);

    if (!result.ok) {
      setFormError(
        result.error || 'Unable to submit your review right now. Please try again.'
      );
      return;
    }

    setGuestName('');
    setSelectedRating(5);
    setComment('');
    setSubmittedSuccess(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-reviews-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-black/10 bg-[#FAF9F6] text-[#111113] shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-black/10 bg-white px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#8A6D3B]">
              Verified Guest Feedback · {room.categoryLabel}
            </p>
            <h2
              id="room-reviews-title"
              className="font-display mt-1 text-2xl sm:text-3xl font-medium text-[#111113] truncate"
            >
              {room.name}
            </h2>

            {summary.totalReviews > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <StarRatingRow rating={summary.averageRating} size="md" />
                <span className="font-semibold text-[#111113] tabular-nums">
                  {summary.averageRating.toFixed(1)}/5
                </span>
                <span className="text-[#5C5C63] tabular-nums">
                  ({summary.totalReviews}{' '}
                  {summary.totalReviews === 1 ? 'Review' : 'Reviews'})
                </span>
              </div>
            ) : (
              <p className="mt-2 text-xs font-medium text-[#8A6D3B]">
                New Room – Be the First to Review
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guest reviews"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-black/15 text-[#111113] transition-colors hover:border-[#8A6D3B] hover:text-[#8A6D3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A6D3B] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 border-b border-black/8 bg-[#F6F4EF] px-5 pt-3 sm:px-7 gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('read');
              setFormError(null);
            }}
            className={`rounded-t-lg px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'read'
                ? 'bg-[#FAF9F6] text-[#111113] border-t border-x border-black/10'
                : 'text-[#5C5C63] hover:text-[#111113]'
            }`}
          >
            Guest Reviews ({summary.totalReviews})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('write');
              setSubmittedSuccess(false);
              setFormError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-t-lg px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
              activeTab === 'write'
                ? 'bg-[#FAF9F6] text-[#111113] border-t border-x border-black/10'
                : 'text-[#5C5C63] hover:text-[#111113]'
            }`}
          >
            <MessageSquarePlus className="h-3.5 w-3.5 text-[#8A6D3B]" />
            <span>Write a Review</span>
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {activeTab === 'read' ? (
            summary.approvedReviews.length === 0 ? (
              <div className="rounded-xl border border-black/10 bg-white p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#C9A96E]/15">
                  <Star className="h-5 w-5 text-[#8A6D3B]" />
                </div>
                <h3 className="font-display mt-4 text-2xl font-medium text-[#111113]">
                  New Room – Be the First to Review
                </h3>
                <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-[#5C5C63]">
                  No published reviews for {room.name} yet. Stayed with us? Share
                  your genuine experience to help future guests.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedSuccess(false);
                    setActiveTab('write');
                  }}
                  className="mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#C9A96E] px-6 py-2.5 text-xs font-semibold tracking-[0.04em] text-[#0A0A0B] transition-all hover:bg-[#D8BA82] cursor-pointer"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>Write the First Review</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {summary.approvedReviews.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-black/8 bg-white p-4 sm:p-5 shadow-[0_4px_18px_rgba(0,0,0,0.03)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-[#111113]">
                            {item.guestName}
                          </h4>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#8A6D3B]/10 px-2 py-0.5 text-[10px] font-medium text-[#8A6D3B]">
                            <ShieldCheck className="h-3 w-3" />
                            Verified
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <StarRatingRow rating={item.rating} size="sm" />
                          <span className="text-xs font-semibold text-[#111113] tabular-nums">
                            {item.rating}.0/5
                          </span>
                        </div>
                      </div>

                      <time
                        dateTime={item.reviewDate}
                        className="text-xs text-[#6B6B72] tabular-nums"
                      >
                        {formatDisplayDate(item.reviewDate)}
                      </time>
                    </div>

                    {item.comment ? (
                      <p className="mt-3 text-sm leading-relaxed text-[#45454A]">
                        {item.comment}
                      </p>
                    ) : (
                      <p className="mt-2.5 text-xs italic text-[#6B6B72]">
                        Guest rated this stay {item.rating} out of 5 stars.
                      </p>
                    )}
                  </article>
                ))}

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedSuccess(false);
                      setActiveTab('write');
                    }}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#141417]/20 bg-white px-5 py-2 text-xs font-semibold text-[#111113] transition-colors hover:border-[#8A6D3B] hover:text-[#8A6D3B] cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>Share Your Experience</span>
                  </button>
                </div>
              </div>
            )
          ) : submittedSuccess ? (
            <div className="rounded-xl border border-emerald-200 bg-white p-7 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="font-display mt-4 text-2xl font-medium text-[#111113]">
                Thank You for Your Review
              </h3>
              <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-[#4E4E55]">
                Your rating for <strong className="font-semibold">{room.name}</strong>{' '}
                has been submitted and will appear publicly once verified by our
                hotel team.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('read')}
                  className="min-h-[40px] rounded-full border border-black/15 px-5 py-2 text-xs font-semibold text-[#111113] hover:border-[#8A6D3B] cursor-pointer"
                >
                  Back to Reviews
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-full bg-[#C9A96E] px-6 py-2 text-xs font-semibold text-[#0A0A0B] hover:bg-[#D8BA82] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Honeypot field hidden from screen readers and human users */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="review-website-field">Website</label>
                <input
                  id="review-website-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              {/* Star Selector */}
              <div className="rounded-xl border border-black/8 bg-white p-4 sm:p-5">
                <label className="block text-xs font-semibold tracking-wide uppercase text-[#5C5C63]">
                  Your Star Rating <span className="text-[#8A6D3B]">*</span>
                </label>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <div
                    className="flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Select rating from 1 to 5 stars"
                  >
                    {[1, 2, 3, 4, 5].map((starValue) => {
                      const active = starValue <= effectiveStarValue;
                      return (
                        <button
                          key={starValue}
                          type="button"
                          role="radio"
                          aria-checked={selectedRating === starValue}
                          aria-label={`${starValue} ${
                            starValue === 1 ? 'Star' : 'Stars'
                          }`}
                          onClick={() => setSelectedRating(starValue)}
                          onMouseEnter={() => setHoveredRating(starValue)}
                          onMouseLeave={() => setHoveredRating(0)}
                          className="rounded-md p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A6D3B] cursor-pointer"
                        >
                          <Star
                            className={`h-7 w-7 transition-colors ${
                              active
                                ? 'fill-[#C9A96E] text-[#B38F4D]'
                                : 'fill-[#F3EFE2] text-[#C9A96E]/50'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-semibold text-[#8A6D3B] tabular-nums">
                    {effectiveStarValue}/5 · {RATING_LABELS[effectiveStarValue]}
                  </span>
                </div>
              </div>

              {/* Guest Name */}
              <div>
                <label
                  htmlFor="review-guest-name"
                  className="block text-xs font-semibold tracking-wide uppercase text-[#5C5C63]"
                >
                  Your Name <span className="text-[#8A6D3B]">*</span>
                </label>
                <input
                  id="review-guest-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Enter your full name"
                  className="mt-1.5 w-full rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm text-[#111113] placeholder:text-[#8E8E96] focus:border-[#8A6D3B] focus:outline-none focus:ring-1 focus:ring-[#8A6D3B]"
                />
              </div>

              {/* Optional Short Review */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="review-comment"
                    className="block text-xs font-semibold tracking-wide uppercase text-[#5C5C63]"
                  >
                    Short Review{' '}
                    <span className="font-normal normal-case text-[#7A7A82]">
                      (optional)
                    </span>
                  </label>
                  <span className="text-[11px] text-[#6B6B72] tabular-nums">
                    {comment.length}/600
                  </span>
                </div>
                <textarea
                  id="review-comment"
                  rows={4}
                  maxLength={600}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={`Share what you enjoyed about ${room.name} (cleanliness, comfort, service)...`}
                  className="mt-1.5 w-full resize-none rounded-xl border border-black/15 bg-white px-4 py-3 text-sm leading-relaxed text-[#111113] placeholder:text-[#8E8E96] focus:border-[#8A6D3B] focus:outline-none focus:ring-1 focus:ring-[#8A6D3B]"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-black/8 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-[#6B6B72]">
                  Genuine reviews are published after moderation.
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('read')}
                    className="min-h-[42px] rounded-full border border-black/15 px-5 py-2 text-xs font-semibold text-[#111113] hover:border-black/35 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[42px] rounded-full bg-[#C9A96E] px-6 py-2 text-xs font-semibold tracking-[0.04em] text-[#0A0A0B] transition-all hover:bg-[#D8BA82] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
