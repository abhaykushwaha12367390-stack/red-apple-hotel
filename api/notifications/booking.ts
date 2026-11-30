import {
  dispatchNotifications,
  readJsonRequestBody,
  sendJsonResponse,
  validateBookingPayload,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../_lib/notifications';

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

  const body = await readJsonRequestBody(req);
  const payload = validateBookingPayload(body);

  if (!payload) {
    sendJsonResponse(res, 400, {
      error:
        'Invalid booking notification payload. bookingId, customerName, customerPhone, roomName, checkIn, and checkOut are required.',
    });
    return;
  }

  const result = await dispatchNotifications(payload, {
    retryFailedOnly: false,
  });

  console.log(
    `[BookingNotification] ${payload.bookingId} | deduplicated=${result.deduplicated} | WhatsApp=${result.log.whatsapp.status} | Formspree=${result.log.email.status}`
  );

  sendJsonResponse(res, 200, result);
}
