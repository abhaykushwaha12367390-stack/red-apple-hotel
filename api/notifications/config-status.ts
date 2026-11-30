import {
  getNotificationConfigStatus,
  sendJsonResponse,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../_lib/notifications.js';

export default function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): void {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    sendJsonResponse(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    sendJsonResponse(res, 200, getNotificationConfigStatus());
  } catch (err) {
    console.error('[NotificationConfigStatus] Unhandled handler error:', err);
    sendJsonResponse(res, 500, {
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Failed to inspect notification configuration status.',
    });
  }
}
