import {
  dispatchNotifications,
  readJsonRequestBody,
  sendJsonResponse,
  validateBookingPayload,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../../../_lib/notifications.js';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJsonResponse(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const rawBookingId = req.query?.bookingId;
    const bookingIdFromQuery = Array.isArray(rawBookingId)
      ? rawBookingId[0]
      : rawBookingId;

    let bookingIdFromUrl: string | undefined;
    if (!bookingIdFromQuery && req.url) {
      const match = req.url.match(
        /\/api\/notifications\/booking\/([^/?#]+)\/retry/i
      );
      if (match?.[1]) {
        try {
          bookingIdFromUrl = decodeURIComponent(match[1]);
        } catch {
          bookingIdFromUrl = match[1];
        }
      }
    }

    const bookingIdFromPath = bookingIdFromQuery || bookingIdFromUrl;

    const body = await readJsonRequestBody(req);
    const bodyObj =
      body && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};

    const payload = validateBookingPayload({
      ...bodyObj,
      bookingId: bookingIdFromPath || bodyObj.bookingId,
    });

    if (!payload) {
      sendJsonResponse(res, 400, {
        error: 'Valid sanitized booking summary fields are required to retry.',
      });
      return;
    }

    const result = await dispatchNotifications(payload, {
      retryFailedOnly: true,
    });

    console.log(
      `[BookingNotificationRetry] ${payload.bookingId} | WhatsApp=${result.log.whatsapp.status} | Formspree=${result.log.email.status}`
    );

    sendJsonResponse(res, 200, result);
  } catch (err) {
    console.error('[BookingNotificationRetry] Unhandled handler error:', err);
    sendJsonResponse(res, 500, {
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Failed to retry booking notification.',
    });
  }
}
