import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export type NotificationChannelStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'not_configured';

export interface ChannelAttemptResult {
  status: NotificationChannelStatus;
  attempts: number;
  lastAttemptAt: string | null;
  deliveredAt: string | null;
  recipient: string;
  providerMessageId?: string;
  errorMessage?: string;
  missingConfigKeys?: string[];
}

export interface BookingNotificationLog {
  bookingId: string;
  idempotencyKey: string;
  roomName: string;
  guestName: string;
  estimatedAmountFormatted: string;
  createdAt: string;
  updatedAt: string;
  whatsapp: ChannelAttemptResult;
  email: ChannelAttemptResult;
}

export interface SanitizedBookingNotificationPayload {
  bookingId: string;
  idempotencyKey?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  roomName: string;
  pricePerNight?: number;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  estimatedAmount: number;
  currencySymbol: string;
  arrivalWindow?: string;
  specialRequests?: string;
  bookingStatus: string;
  skipWhatsapp?: boolean;
  skipEmail?: boolean;
}

export interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (data: unknown) => VercelLikeResponse;
}

const DEFAULT_OWNER_WHATSAPP = '+91 88601 51690';
const DEFAULT_OWNER_EMAIL = 'yogeshjee1987@gmail.com';
const DEFAULT_FORMSPREE_ENDPOINT = 'https://formspree.io/f/xaeoqpbw';

const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const DATA_DIR = IS_SERVERLESS_RUNTIME
  ? path.join('/tmp', '.data')
  : path.resolve(process.cwd(), '.data');
const LOGS_FILE_PATH = path.join(DATA_DIR, 'notification-logs.json');

const notificationStore = new Map<string, BookingNotificationLog>();
let logsLoaded = false;

function loadPersistedLogs(): void {
  if (logsLoaded) return;
  logsLoaded = true;
  try {
    if (!fs.existsSync(LOGS_FILE_PATH)) return;
    const raw = fs.readFileSync(LOGS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as BookingNotificationLog[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.bookingId === 'string') {
          notificationStore.set(item.bookingId, item);
        }
      }
    }
  } catch {
    // Ignore read failure in ephemeral runtimes
  }
}

function persistLogs(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const items = Array.from(notificationStore.values()).slice(0, 200);
    fs.writeFileSync(LOGS_FILE_PATH, JSON.stringify(items, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes
  }
}

loadPersistedLogs();

function getOwnerWhatsappDisplay(): string {
  return process.env.OWNER_WHATSAPP_NUMBER?.trim() || DEFAULT_OWNER_WHATSAPP;
}

function getOwnerWhatsappDigits(): string {
  return getOwnerWhatsappDisplay().replace(/[^\d]/g, '');
}

function getOwnerEmail(): string {
  return process.env.OWNER_NOTIFICATION_EMAIL?.trim() || DEFAULT_OWNER_EMAIL;
}

function getFormspreeEndpoint(): string {
  const configured = process.env.FORMSPREE_ENDPOINT?.trim();
  if (
    configured &&
    /^https:\/\/formspree\.io\/f\/[a-zA-Z0-9]+$/i.test(configured)
  ) {
    return configured;
  }
  return DEFAULT_FORMSPREE_ENDPOINT;
}

function isConfiguredValue(
  val: string | undefined,
  placeholderPrefix = 'YOUR_'
): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith(placeholderPrefix)) return false;
  return true;
}

export function getNotificationConfigStatus() {
  const whatsappToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const whatsappPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const whatsappTemplate = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || '';

  const formspreeEndpoint = getFormspreeEndpoint();
  const formspreeConfigured = /^https:\/\/formspree\.io\/f\/.+/i.test(
    formspreeEndpoint
  );

  const missingWhatsappKeys: string[] = [];
  if (!isConfiguredValue(whatsappToken, 'YOUR_WHATSAPP')) {
    missingWhatsappKeys.push('WHATSAPP_ACCESS_TOKEN');
  }
  if (!isConfiguredValue(whatsappPhoneId, 'YOUR_WHATSAPP')) {
    missingWhatsappKeys.push('WHATSAPP_PHONE_NUMBER_ID');
  }

  return {
    ownerWhatsapp: getOwnerWhatsappDisplay(),
    ownerEmail: getOwnerEmail(),
    whatsapp: {
      configured: missingWhatsappKeys.length === 0,
      missingEnvVars: missingWhatsappKeys,
      templateMode: whatsappTemplate ? `template:${whatsappTemplate}` : 'text',
    },
    email: {
      configured: formspreeConfigured,
      missingEnvVars: formspreeConfigured ? [] : ['FORMSPREE_ENDPOINT'],
      provider: 'Formspree',
    },
  };
}

export function getSortedNotificationLogs(): BookingNotificationLog[] {
  loadPersistedLogs();
  return Array.from(notificationStore.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

function formatEstimatedAmount(amount: number, currencySymbol: string): string {
  const sym = currencySymbol || '₹';
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return `${sym}${safeAmount.toLocaleString('en-IN')}`;
}

function sanitizeSingleLine(value: string, maxLen: number): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function buildFormspreeEmailMessage(
  payload: SanitizedBookingNotificationPayload
): string {
  const nightlyRate =
    payload.pricePerNight && payload.pricePerNight > 0
      ? payload.pricePerNight
      : Math.round(payload.estimatedAmount / Math.max(1, payload.nights));
  const roomPriceFormatted = `${formatEstimatedAmount(
    nightlyRate,
    payload.currencySymbol
  )} / night`;
  const estimatedFormatted = formatEstimatedAmount(
    payload.estimatedAmount,
    payload.currencySymbol
  );

  return [
    'NEW RESERVATION REQUEST – RED APPLE HOTEL',
    '',
    `Booking Reference: ${payload.bookingId}`,
    'Booking Status: PENDING',
    '',
    '--- Guest Contact Information ---',
    `Guest Full Name: ${payload.customerName}`,
    `Mobile Number: ${payload.customerPhone}`,
    `Guest Email Address: ${payload.customerEmail || 'Not provided'}`,
    '',
    '--- Stay & Room Details ---',
    `Selected Room: ${payload.roomName}`,
    `Room Price: ${roomPriceFormatted}`,
    `Check-in Date: ${payload.checkIn}`,
    `Check-out Date: ${payload.checkOut}`,
    `Total Nights: ${payload.nights}`,
    `Number of Adults: ${payload.adults}`,
    `Number of Children: ${payload.children}`,
    `Arrival Time Window: ${payload.arrivalWindow || 'Standard (3:00 PM – 6:00 PM)'}`,
    `Estimated Payable Total: ${estimatedFormatted} (${payload.nights} night${
      payload.nights === 1 ? '' : 's'
    })`,
    `Special Requests: ${payload.specialRequests || 'None'}`,
    '',
    'Note: Sensitive identification document numbers and ID uploads are never transmitted over email and remain private in the hotel check-in workflow.',
  ].join('\n');
}

function buildWhatsAppMessageText(
  payload: SanitizedBookingNotificationPayload
): string {
  const estimatedFormatted = formatEstimatedAmount(
    payload.estimatedAmount,
    payload.currencySymbol
  );

  return [
    'NEW HOTEL BOOKING REQUEST',
    '',
    `Booking ID: ${payload.bookingId}`,
    '',
    `Customer Name: ${payload.customerName}`,
    `Mobile Number: ${payload.customerPhone}`,
    `Email: ${payload.customerEmail || 'Not provided'}`,
    '',
    `Selected Room: ${payload.roomName}`,
    `Check-in: ${payload.checkIn}`,
    `Check-out: ${payload.checkOut}`,
    '',
    `Adults: ${payload.adults}`,
    `Children: ${payload.children}`,
    '',
    `Estimated Amount: ${estimatedFormatted} (${payload.nights} night${
      payload.nights === 1 ? '' : 's'
    })`,
    'Booking Status: PENDING',
    '',
    'Please open the Admin Dashboard to review this booking.',
  ].join('\n');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithBoundedRetry(
  url: string,
  init: RequestInit,
  maxAttempts = 3
): Promise<globalThis.Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, init);
      if (
        response.ok ||
        (response.status >= 400 && response.status < 500 && response.status !== 429)
      ) {
        return response;
      }
      if (attempt < maxAttempts) {
        const delayMs =
          450 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 120);
        await sleep(delayMs);
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const delayMs =
          450 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 120);
        await sleep(delayMs);
        continue;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Network request failed');
}

async function sendWhatsAppBusinessNotification(
  payload: SanitizedBookingNotificationPayload,
  previousAttempts = 0
): Promise<ChannelAttemptResult> {
  const recipientDisplay = getOwnerWhatsappDisplay();
  const recipientDigits = getOwnerWhatsappDigits();
  const nowIso = new Date().toISOString();

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || '';
  const templateLanguage =
    process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en_US';

  const missingKeys: string[] = [];
  if (!isConfiguredValue(accessToken, 'YOUR_WHATSAPP')) {
    missingKeys.push('WHATSAPP_ACCESS_TOKEN');
  }
  if (!isConfiguredValue(phoneNumberId, 'YOUR_WHATSAPP')) {
    missingKeys.push('WHATSAPP_PHONE_NUMBER_ID');
  }

  if (missingKeys.length > 0) {
    return {
      status: 'not_configured',
      attempts: previousAttempts,
      lastAttemptAt: nowIso,
      deliveredAt: null,
      recipient: recipientDisplay,
      missingConfigKeys: missingKeys,
      errorMessage: `WhatsApp Business Cloud API credentials missing: ${missingKeys.join(
        ', '
      )}`,
    };
  }

  const endpoint = `https://graph.facebook.com/${encodeURIComponent(
    apiVersion
  )}/${encodeURIComponent(phoneNumberId!)}/messages`;

  const estimatedFormatted = formatEstimatedAmount(
    payload.estimatedAmount,
    payload.currencySymbol
  );

  const bodyPayload = templateName
    ? {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLanguage },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: payload.bookingId },
                { type: 'text', text: payload.customerName },
                { type: 'text', text: payload.customerPhone },
                {
                  type: 'text',
                  text: payload.customerEmail || 'Not provided',
                },
                { type: 'text', text: payload.roomName },
                { type: 'text', text: payload.checkIn },
                { type: 'text', text: payload.checkOut },
                { type: 'text', text: String(payload.adults) },
                { type: 'text', text: String(payload.children) },
                { type: 'text', text: estimatedFormatted },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: buildWhatsAppMessageText(payload),
        },
      };

  try {
    const response = await fetchWithBoundedRetry(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        status: 'failed',
        attempts: previousAttempts + 1,
        lastAttemptAt: nowIso,
        deliveredAt: null,
        recipient: recipientDisplay,
        errorMessage:
          data.error?.message ||
          `WhatsApp Cloud API returned HTTP ${response.status}`,
      };
    }

    return {
      status: 'sent',
      attempts: previousAttempts + 1,
      lastAttemptAt: nowIso,
      deliveredAt: nowIso,
      recipient: recipientDisplay,
      providerMessageId: data.messages?.[0]?.id,
    };
  } catch (err) {
    return {
      status: 'failed',
      attempts: previousAttempts + 1,
      lastAttemptAt: nowIso,
      deliveredAt: null,
      recipient: recipientDisplay,
      errorMessage:
        err instanceof Error ? err.message : 'WhatsApp delivery request failed',
    };
  }
}

async function sendFormspreeEmailNotification(
  payload: SanitizedBookingNotificationPayload,
  previousAttempts = 0
): Promise<ChannelAttemptResult> {
  const ownerEmail = getOwnerEmail();
  const endpoint = getFormspreeEndpoint();
  const nowIso = new Date().toISOString();

  const nightlyRate =
    payload.pricePerNight && payload.pricePerNight > 0
      ? payload.pricePerNight
      : Math.round(payload.estimatedAmount / Math.max(1, payload.nights));
  const roomPriceFormatted = `${formatEstimatedAmount(
    nightlyRate,
    payload.currencySymbol
  )} / night`;
  const estimatedFormatted = formatEstimatedAmount(
    payload.estimatedAmount,
    payload.currencySymbol
  );
  const validReplyTo =
    payload.customerEmail &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.customerEmail)
      ? payload.customerEmail
      : undefined;

  // Strictly exclude passport numbers, government ID numbers, and uploaded ID files
  const formParams = new URLSearchParams();
  formParams.set('_subject', 'New Reservation Request – RED APPLE HOTEL');
  if (validReplyTo) {
    formParams.set('_replyto', validReplyTo);
  }
  formParams.set('Hotel Name', 'RED APPLE HOTEL');
  formParams.set('Booking Reference', payload.bookingId);
  formParams.set('Booking Status', 'PENDING');
  formParams.set('Guest Full Name', payload.customerName);
  formParams.set('Mobile Number', payload.customerPhone);
  formParams.set('Guest Email Address', validReplyTo || 'Not provided');
  formParams.set('Selected Room', payload.roomName);
  formParams.set('Room Price', roomPriceFormatted);
  formParams.set('Check-in Date', payload.checkIn);
  formParams.set('Check-out Date', payload.checkOut);
  formParams.set('Nights', String(payload.nights));
  formParams.set('Number of Adults', String(payload.adults));
  formParams.set('Number of Children', String(payload.children));
  formParams.set(
    'Arrival Time Window',
    payload.arrivalWindow || 'Standard (3:00 PM – 6:00 PM)'
  );
  formParams.set('Estimated Payable Total', estimatedFormatted);
  formParams.set('Special Requests', payload.specialRequests || 'None');
  formParams.set('message', buildFormspreeEmailMessage(payload));

  try {
    const response = await fetchWithBoundedRetry(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: formParams.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      errors?: Array<{ message?: string }>;
    };

    if (!response.ok || data.ok === false) {
      const errText =
        data.error ||
        data.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
        `Formspree returned HTTP ${response.status}`;
      return {
        status: 'failed',
        attempts: previousAttempts + 1,
        lastAttemptAt: nowIso,
        deliveredAt: null,
        recipient: ownerEmail,
        errorMessage: errText,
      };
    }

    return {
      status: 'sent',
      attempts: previousAttempts + 1,
      lastAttemptAt: nowIso,
      deliveredAt: nowIso,
      recipient: ownerEmail,
    };
  } catch (err) {
    return {
      status: 'failed',
      attempts: previousAttempts + 1,
      lastAttemptAt: nowIso,
      deliveredAt: null,
      recipient: ownerEmail,
      errorMessage:
        err instanceof Error ? err.message : 'Formspree request failed',
    };
  }
}

export function validateBookingPayload(
  raw: unknown
): SanitizedBookingNotificationPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;

  const bookingId =
    typeof body.bookingId === 'string'
      ? sanitizeSingleLine(body.bookingId, 80)
      : '';
  const customerName =
    typeof body.customerName === 'string'
      ? sanitizeSingleLine(body.customerName, 120)
      : '';
  const customerPhone =
    typeof body.customerPhone === 'string'
      ? sanitizeSingleLine(body.customerPhone, 40)
      : '';
  const roomName =
    typeof body.roomName === 'string'
      ? sanitizeSingleLine(body.roomName, 120)
      : '';
  const checkIn =
    typeof body.checkIn === 'string'
      ? sanitizeSingleLine(body.checkIn, 30)
      : '';
  const checkOut =
    typeof body.checkOut === 'string'
      ? sanitizeSingleLine(body.checkOut, 30)
      : '';

  const cleanPhoneDigits = customerPhone.replace(/[^\d+]/g, '');

  if (
    !bookingId ||
    customerName.length < 2 ||
    cleanPhoneDigits.length < 7 ||
    !roomName ||
    !checkIn ||
    !checkOut ||
    checkOut <= checkIn
  ) {
    return null;
  }

  return {
    bookingId,
    idempotencyKey:
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? sanitizeSingleLine(body.idempotencyKey, 120)
        : bookingId,
    customerName,
    customerPhone,
    customerEmail:
      typeof body.customerEmail === 'string' && body.customerEmail.trim()
        ? sanitizeSingleLine(body.customerEmail, 160)
        : undefined,
    roomName,
    pricePerNight:
      typeof body.pricePerNight === 'number' && Number.isFinite(body.pricePerNight)
        ? Math.max(0, body.pricePerNight)
        : undefined,
    checkIn,
    checkOut,
    nights: Math.max(1, Math.min(365, Number(body.nights) || 1)),
    adults: Math.max(1, Math.min(20, Number(body.adults) || 1)),
    children: Math.max(0, Math.min(20, Number(body.children) || 0)),
    estimatedAmount: Math.max(0, Number(body.estimatedAmount) || 0),
    currencySymbol:
      typeof body.currencySymbol === 'string' && body.currencySymbol.trim()
        ? sanitizeSingleLine(body.currencySymbol, 6)
        : '₹',
    arrivalWindow:
      typeof body.arrivalWindow === 'string' && body.arrivalWindow.trim()
        ? sanitizeSingleLine(body.arrivalWindow, 80)
        : undefined,
    specialRequests:
      typeof body.specialRequests === 'string' && body.specialRequests.trim()
        ? body.specialRequests.trim().slice(0, 1000)
        : undefined,
    bookingStatus: 'PENDING',
    skipWhatsapp: body.skipWhatsapp === true,
    skipEmail: body.skipEmail === true,
  };
}

export async function dispatchNotifications(
  payload: SanitizedBookingNotificationPayload,
  options: { retryFailedOnly?: boolean } = {}
): Promise<{ log: BookingNotificationLog; deduplicated: boolean }> {
  loadPersistedLogs();
  const existing = notificationStore.get(payload.bookingId);
  const nowIso = new Date().toISOString();

  // Idempotency guard: if this exact booking & key was already processed and not a manual retry, return existing log without duplicating messages.
  if (
    existing &&
    !options.retryFailedOnly &&
    existing.idempotencyKey === (payload.idempotencyKey || payload.bookingId)
  ) {
    return { log: existing, deduplicated: true };
  }

  const shouldSendWhatsapp =
    !payload.skipWhatsapp && (!existing || existing.whatsapp.status !== 'sent');
  const shouldSendEmail =
    !payload.skipEmail && (!existing || existing.email.status !== 'sent');

  if (!shouldSendWhatsapp && !shouldSendEmail && existing) {
    return { log: existing, deduplicated: true };
  }

  const preservedWhatsapp: ChannelAttemptResult = existing?.whatsapp ?? {
    status: 'sent',
    attempts: 1,
    lastAttemptAt: nowIso,
    deliveredAt: nowIso,
    recipient: getOwnerWhatsappDisplay(),
  };
  const preservedEmail: ChannelAttemptResult = existing?.email ?? {
    status: 'sent',
    attempts: 1,
    lastAttemptAt: nowIso,
    deliveredAt: nowIso,
    recipient: getOwnerEmail(),
  };

  const [waSettlement, emailSettlement] = await Promise.allSettled([
    shouldSendWhatsapp
      ? sendWhatsAppBusinessNotification(
          payload,
          existing?.whatsapp.attempts || 0
        )
      : Promise.resolve(preservedWhatsapp),
    shouldSendEmail
      ? sendFormspreeEmailNotification(payload, existing?.email.attempts || 0)
      : Promise.resolve(preservedEmail),
  ]);

  const whatsappResult: ChannelAttemptResult =
    waSettlement.status === 'fulfilled'
      ? waSettlement.value
      : {
          status: 'failed',
          attempts: (existing?.whatsapp.attempts || 0) + 1,
          lastAttemptAt: nowIso,
          deliveredAt: null,
          recipient: getOwnerWhatsappDisplay(),
          errorMessage:
            waSettlement.reason instanceof Error
              ? waSettlement.reason.message
              : 'Unexpected WhatsApp dispatch failure',
        };

  const emailResult: ChannelAttemptResult =
    emailSettlement.status === 'fulfilled'
      ? emailSettlement.value
      : {
          status: 'failed',
          attempts: (existing?.email.attempts || 0) + 1,
          lastAttemptAt: nowIso,
          deliveredAt: null,
          recipient: getOwnerEmail(),
          errorMessage:
            emailSettlement.reason instanceof Error
              ? emailSettlement.reason.message
              : 'Unexpected email dispatch failure',
        };

  const nextLog: BookingNotificationLog = {
    bookingId: payload.bookingId,
    idempotencyKey: payload.idempotencyKey || payload.bookingId,
    roomName: payload.roomName,
    guestName: payload.customerName,
    estimatedAmountFormatted: formatEstimatedAmount(
      payload.estimatedAmount,
      payload.currencySymbol
    ),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    whatsapp: whatsappResult,
    email: emailResult,
  };

  notificationStore.set(payload.bookingId, nextLog);
  persistLogs();

  return { log: nextLog, deduplicated: false };
}

export async function readJsonRequestBody(
  req: VercelLikeRequest
): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return null;
      }
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        return JSON.parse(req.body.toString('utf8'));
      } catch {
        return null;
      }
    }
    return req.body;
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 1024 * 1024; // 1 MB limit

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes <= maxBytes) {
        chunks.push(buf);
      }
    });
    req.on('end', () => {
      if (chunks.length === 0 || totalBytes > maxBytes) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

export function sendJsonResponse(
  res: VercelLikeResponse,
  statusCode: number,
  data: unknown
): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const statusRes = res.status(statusCode);
    if (typeof statusRes?.json === 'function') {
      statusRes.json(data);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}
