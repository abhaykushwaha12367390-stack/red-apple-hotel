import {
  getSortedNotificationLogs,
  sendJsonResponse,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../_lib/notifications';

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

  sendJsonResponse(res, 200, { logs: getSortedNotificationLogs() });
}
