import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Search,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useHotelStore } from '@/src/context/HotelStoreContext';
import type { ReviewStatus, RoomReview } from '@/src/types/hotel';
import { StarRatingRow } from '@/src/components/StarRatingRow';
import { ConfirmActionModal } from '@/src/components/admin/ConfirmActionModal';

export function ManageReviewsView() {
  const {
    rooms,
    reviews,
    roomRatingsMap,
    adminSyncLoading,
    updateReviewStatus,
    deleteReview,
  } = useHotelStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'All' | ReviewStatus>('All');
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoomReview | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const stats = useMemo(() => {
    const pending = reviews.filter((r) => r.status === 'Pending').length;
    const approved = reviews.filter((r) => r.status === 'Approved');
    const rejected = reviews.filter((r) => r.status === 'Rejected').length;
    const avg =
      approved.length > 0
        ? Math.round(
            (approved.reduce((sum, r) => sum + r.rating, 0) / approved.length) *
              10
          ) / 10
        : 0;
    return {
      total: reviews.length,
      pending,
      approvedCount: approved.length,
      rejectedCount: rejected,
      averageRating: avg,
    };
  }, [reviews]);

  const pendingByRoom = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const review of reviews) {
      if (review.status === 'Pending') {
        counts[review.roomId] = (counts[review.roomId] || 0) + 1;
      }
    }
    return counts;
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((item) => {
      if (roomFilter !== 'all' && item.roomId !== roomFilter) return false;
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.guestName.toLowerCase().includes(q) ||
        item.roomName.toLowerCase().includes(q) ||
        item.comment.toLowerCase().includes(q) ||
        item.reviewDate.toLowerCase().includes(q)
      );
    });
  }, [reviews, roomFilter, statusFilter, searchQuery]);

  const handleStatusChange = async (
    item: RoomReview,
    nextStatus: ReviewStatus
  ) => {
    setBusyReviewId(item.id);
    const res = await updateReviewStatus(item.id, nextStatus);
    setBusyReviewId(null);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Could not update review status in Cloud Firestore.',
      });
      return;
    }

    setFeedback({
      type: 'success',
      text: `Review by ${item.guestName} for ${item.roomName} marked as ${nextStatus}.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Reviews
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.total}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
            Pending Approval
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-900 tabular-nums">
            {stats.pending}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
            Approved &amp; Live
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-900 tabular-nums">
            {stats.approvedCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Overall Room Rating
          </p>
          {stats.approvedCount > 0 ? (
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {stats.averageRating.toFixed(1)}/5
              </span>
              <StarRatingRow rating={stats.averageRating} size="sm" />
            </div>
          ) : (
            <p className="mt-2 text-xs font-medium text-slate-500">
              No approved reviews yet
            </p>
          )}
        </div>
      </div>

      {/* Room-Wise Ratings Overview */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Room-Wise Guest Ratings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Averages are calculated strictly from approved guest reviews. Click
              a room to filter reviews below.
            </p>
          </div>
          {roomFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setRoomFilter('all')}
              className="text-xs font-semibold text-[#8A6D3B] hover:underline cursor-pointer"
            >
              Show All Rooms
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => {
            const summary = roomRatingsMap[room.id];
            const totalApproved = summary?.totalReviews ?? 0;
            const avg = summary?.averageRating ?? 0;
            const pendingCount = pendingByRoom[room.id] || 0;
            const isSelected = roomFilter === room.id;

            return (
              <button
                key={room.id}
                type="button"
                onClick={() =>
                  setRoomFilter((prev) => (prev === room.id ? 'all' : room.id))
                }
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#8A6D3B] bg-[#FAF9F6] ring-1 ring-[#8A6D3B]'
                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {room.name}
                  </p>
                  {pendingCount > 0 && (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 tabular-nums">
                      {pendingCount} pending
                    </span>
                  )}
                </div>

                {totalApproved > 0 ? (
                  <div className="mt-2 flex items-center gap-2 text-xs">
                    <StarRatingRow rating={avg} size="sm" />
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {avg.toFixed(1)}/5
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      ({totalApproved}{' '}
                      {totalApproved === 1 ? 'Review' : 'Reviews'})
                    </span>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No approved reviews yet
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters & Search */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Customer Review Moderation ({reviews.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Only approved reviews are displayed publicly on room cards and in
              the Read Reviews popup.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-600 tabular-nums">
            Showing {filteredReviews.length} of {reviews.length}
          </span>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest name, room, or review text..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3.5 pl-10 text-sm focus:border-[#8A6D3B] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by room"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#8A6D3B] focus:outline-none"
            >
              <option value="all">All Rooms</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Pending', 'Approved', 'Rejected'] as const).map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    statusFilter === status
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {status}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 text-red-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Reviews List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {adminSyncLoading && reviews.length === 0 ? (
          <div className="p-12 text-center text-xs font-medium text-slate-500">
            Loading customer reviews from Cloud Firestore...
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Star className="h-5 w-5" />
            </div>
            <p className="mt-3 text-base font-semibold text-slate-900">
              {reviews.length === 0
                ? 'No customer reviews submitted yet'
                : 'No reviews match your filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {reviews.length === 0
                ? 'Genuine guest ratings submitted from your room cards will appear here for approval.'
                : 'Adjust your search or status filter to view other reviews.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredReviews.map((item) => {
              const isBusy = busyReviewId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between hover:bg-slate-50/60"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.guestName}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {item.roomName}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          item.status === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.status === 'Rejected'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {item.status === 'Pending' && (
                          <Clock className="h-3 w-3" />
                        )}
                        {item.status}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {item.reviewDate}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <StarRatingRow rating={item.rating} size="sm" />
                      <span className="text-xs font-semibold text-slate-800 tabular-nums">
                        {item.rating}.0/5
                      </span>
                    </div>

                    {item.comment ? (
                      <p className="text-xs sm:text-sm leading-relaxed text-slate-700">
                        {item.comment}
                      </p>
                    ) : (
                      <p className="text-xs italic text-slate-400">
                        No written comment provided.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status !== 'Approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(item, 'Approved')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                    )}
                    {item.status !== 'Rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(item, 'Rejected')}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete review by ${item.guestName}`}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="sm:hidden">Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete review by "${deleteTarget?.guestName || 'Guest'}"?`}
        description="This customer review will be permanently deleted from Cloud Firestore and removed from the room rating calculation."
        confirmLabel="Delete Review"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          setBusyReviewId(target.id);
          const res = await deleteReview(target.id);
          setBusyReviewId(null);

          if (!res.ok) {
            setFeedback({
              type: 'error',
              text:
                res.error || 'Could not delete review from Cloud Firestore.',
            });
          } else {
            setFeedback({
              type: 'success',
              text: `Deleted review by ${target.guestName}.`,
            });
          }
        }}
      />
    </div>
  );
}
