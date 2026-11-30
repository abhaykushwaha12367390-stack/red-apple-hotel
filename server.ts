import 'dotenv/config';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  dispatchNotifications,
  getNotificationConfigStatus,
  getSortedNotificationLogs,
  validateBookingPayload,
  type BookingNotificationLog,
  type ChannelAttemptResult,
  type NotificationChannelStatus,
} from './api/_lib/notifications.ts';

export type {
  BookingNotificationLog,
  ChannelAttemptResult,
  NotificationChannelStatus,
};

const PORT = 3000;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  // Health & Config Readiness Endpoint (never exposes secrets)
  app.get('/api/notifications/config-status', (_req: Request, res: Response) => {
    res.json(getNotificationConfigStatus());
  });

  // Fetch Notification Delivery Logs for Admin Dashboard
  app.get('/api/notifications/logs', (_req: Request, res: Response) => {
    res.json({ logs: getSortedNotificationLogs() });
  });

  // Trigger Automatic Booking Notifications after DB Save (Idempotent)
  app.post('/api/notifications/booking', async (req: Request, res: Response) => {
    const payload = validateBookingPayload(req.body);
    if (!payload) {
      return res.status(400).json({
        error:
          'Invalid booking notification payload. bookingId, customerName, customerPhone, roomName, checkIn, and checkOut are required.',
      });
    }

    const result = await dispatchNotifications(payload, {
      retryFailedOnly: false,
    });

    console.log(
      `[BookingNotification] ${payload.bookingId} | deduplicated=${result.deduplicated} | WhatsApp=${result.log.whatsapp.status} | Formspree=${result.log.email.status}`
    );

    return res.status(200).json(result);
  });

  // Safe Manual Retry Endpoint (Only retries channels that are NOT already 'sent')
  app.post(
    '/api/notifications/booking/:bookingId/retry',
    async (req: Request, res: Response) => {
      const bodyObj =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : {};

      const payload = validateBookingPayload({
        ...bodyObj,
        bookingId: req.params.bookingId,
      });

      if (!payload) {
        return res.status(400).json({
          error: 'Valid sanitized booking summary fields are required to retry.',
        });
      }

      const result = await dispatchNotifications(payload, {
        retryFailedOnly: true,
      });

      console.log(
        `[BookingNotificationRetry] ${payload.bookingId} | WhatsApp=${result.log.whatsapp.status} | Formspree=${result.log.email.status}`
      );

      return res.status(200).json(result);
    }
  );

  // Mount Vite middleware in development or serve built SPA in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
