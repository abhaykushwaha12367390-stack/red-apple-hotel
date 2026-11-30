import type {
  BookingNotificationSummary,
  BookingRecord,
  NotificationConfigStatus,
} from '@/src/types/hotel';

const LEGACY_DEMO_STORAGE_KEYS = [
  'hotel_admin_session_v1',
  'hotel_demo_rooms_v1',
  'hotel_demo_bookings_v1',
  'hotel_demo_gallery_v1',
  'hotel_demo_services_v1',
  'hotel_demo_settings_v1',
  'hotel_demo_enquiries_v1',
] as const;

/**
 * Hotel Backend Integration Service Layer
 * Coordinates booking notification endpoints and client-side image compression for Cloud Firestore.
 */
export const hotelApiService = {
  clearLegacyDemoStorage(): void {
    try {
      for (const key of LEGACY_DEMO_STORAGE_KEYS) {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
  },

  filterGenuineRecords<T extends { id: string }>(items: T[]): T[] {
    return items.filter(
      (item) =>
        item &&
        !item.id.startsWith('DEMO-BK-') &&
        !item.id.startsWith('DEMO-ENQ-')
    );
  },

  // Backend Booking Notification Endpoints (WhatsApp Cloud API + Formspree)
  async fetchNotificationConfigStatus(): Promise<NotificationConfigStatus | null> {
    try {
      const res = await fetch('/api/notifications/config-status');
      if (!res.ok) return null;
      return (await res.json()) as NotificationConfigStatus;
    } catch {
      return null;
    }
  },

  async fetchNotificationLogs(): Promise<BookingNotificationSummary[]> {
    try {
      const res = await fetch('/api/notifications/logs');
      if (!res.ok) return [];
      const data = (await res.json()) as {
        logs?: BookingNotificationSummary[];
      };
      return Array.isArray(data.logs) ? data.logs : [];
    } catch {
      return [];
    }
  },

  async sendBookingNotifications(
    booking: BookingRecord,
    idempotencyKey: string,
    options?: { skipWhatsapp?: boolean; skipEmail?: boolean }
  ): Promise<{
    log?: BookingNotificationSummary;
    deduplicated?: boolean;
    error?: string;
  }> {
    try {
      const res = await fetch('/api/notifications/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          idempotencyKey,
          customerName: booking.guestName,
          customerPhone: booking.mobileNumber,
          customerEmail: booking.emailAddress || '',
          roomName: booking.roomName,
          pricePerNight:
            booking.pricePerNight ??
            Math.round(booking.estimatedAmount / Math.max(1, booking.nights)),
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
          nights: booking.nights,
          adults: booking.adults,
          children: booking.children,
          estimatedAmount: booking.estimatedAmount,
          currencySymbol: booking.currencySymbol,
          arrivalWindow: booking.arrivalWindow || '',
          specialRequests: booking.specialRequests || '',
          bookingStatus: booking.status.toUpperCase(),
          skipWhatsapp: options?.skipWhatsapp === true,
          skipEmail: options?.skipEmail === true,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        return {
          error:
            errBody?.error || `Notification endpoint returned HTTP ${res.status}`,
        };
      }
      return (await res.json()) as {
        log?: import('@/src/types/hotel').BookingNotificationSummary;
        deduplicated?: boolean;
      };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach notification server',
      };
    }
  },

  async retryBookingNotifications(
    booking: BookingRecord,
    options?: { skipWhatsapp?: boolean; skipEmail?: boolean }
  ): Promise<{
    log?: import('@/src/types/hotel').BookingNotificationSummary;
    error?: string;
  }> {
    try {
      const res = await fetch(
        `/api/notifications/booking/${encodeURIComponent(booking.id)}/retry`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookingId: booking.id,
            idempotencyKey: booking.id,
            customerName: booking.guestName,
            customerPhone: booking.mobileNumber,
            customerEmail: booking.emailAddress || '',
            roomName: booking.roomName,
            pricePerNight:
              booking.pricePerNight ??
              Math.round(booking.estimatedAmount / Math.max(1, booking.nights)),
            checkIn: booking.checkIn,
            checkOut: booking.checkOut,
            nights: booking.nights,
            adults: booking.adults,
            children: booking.children,
            estimatedAmount: booking.estimatedAmount,
            currencySymbol: booking.currencySymbol,
            arrivalWindow: booking.arrivalWindow || '',
            specialRequests: booking.specialRequests || '',
            bookingStatus: booking.status.toUpperCase(),
            skipWhatsapp: options?.skipWhatsapp === true,
            skipEmail: options?.skipEmail === true,
          }),
        }
      );
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        return {
          error: errBody?.error || `Retry endpoint returned HTTP ${res.status}`,
        };
      }
      return (await res.json()) as {
        log?: import('@/src/types/hotel').BookingNotificationSummary;
      };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach notification server for retry',
      };
    }
  },
};

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to read image file.'));
        return;
      }

      const rawDataUrl = reader.result;
      // If already compact enough for Firestore document limits, return as-is
      if (rawDataUrl.length <= 420_000) {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1400;
          let targetW = img.width;
          let targetH = img.height;
          if (targetW > maxDim || targetH > maxDim) {
            const scale = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.max(1, Math.round(targetW * scale));
            targetH = Math.max(1, Math.round(targetH * scale));
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);

          let compressed = canvas.toDataURL('image/jpeg', 0.82);
          if (compressed.length > 780_000) {
            compressed = canvas.toDataURL('image/jpeg', 0.65);
          }
          resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
