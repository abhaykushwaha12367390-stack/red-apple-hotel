import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AdminGalleryCategory,
  AdminGalleryPhoto,
  AdminRoomCategory,
  AdminServiceItem,
  BookingRecord,
  BookingStatus,
  EnquiryRecord,
  EnquiryStatus,
  HotelSettingsInfo,
  ReviewStatus,
  RoomAvailabilityStatus,
  RoomReview,
} from '@/src/types/hotel';
import type { ServiceIconKey } from '@/src/data/hotelSectionsData';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance() {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 20 },
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Permission denied by Firestore rules. Please sign in with your authorized Google owner account.';
      }
      return parsed.error;
    }
  } catch {
    // Raw message
  }
  if (raw.toLowerCase().includes('permission')) {
    return 'Permission denied by Firestore rules. Please sign in with your authorized Google owner account.';
  }
  return raw || 'Cloud Firestore request failed.';
}

export const AUTHORIZED_OWNER_EMAIL = 'abhaykushwaha12367390@gmail.com';

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  const host =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'this domain';

  if (
    code === 'auth/unauthorized-domain' ||
    rawMessage.includes('auth/unauthorized-domain')
  ) {
    return `Domain "${host}" is not yet authorized in Firebase Authentication. Add "redapplehotel.in" and "www.redapplehotel.in" under Firebase Console → Authentication → Settings → Authorized domains (Project: ${firebaseConfig.projectId}).`;
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return 'Invalid email address or password. Please verify your credentials and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled in Firebase Authentication. Enable the Email/Password provider in Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/user-disabled') {
    return 'This Firebase user account has been disabled.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many unsuccessful attempts. Please wait a few minutes or use Forgot Password.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google Sign-In popup was closed before completing authentication.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Google Sign-In popup was blocked by your browser. Allow pop-ups or sign in using Email & Password above.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Firebase Authentication. Please check your internet connection and try again.';
  }
  return rawMessage || 'Authentication failed. Please try again.';
}

export async function verifyOwnerAuthorization(
  user: User | null
): Promise<{ authorized: boolean; error?: string }> {
  if (!user || !user.email) {
    return {
      authorized: false,
      error: 'Please sign in with the authorized hotel owner account.',
    };
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  if (normalizedEmail === AUTHORIZED_OWNER_EMAIL && user.emailVerified) {
    return { authorized: true };
  }

  try {
    const adminDocSnap = await getDocFromServer(doc(db, 'admins', user.uid));
    if (adminDocSnap.exists()) {
      return { authorized: true };
    }
  } catch {
    // Non-owner reads against admins/{uid} are denied if document does not exist or rules restrict access
  }

  if (normalizedEmail === AUTHORIZED_OWNER_EMAIL && !user.emailVerified) {
    return {
      authorized: false,
      error: `Owner email ${user.email} is not yet marked verified in Firebase Authentication. Verify this email address or sign in with Google to satisfy Firestore security rules.`,
    };
  }

  return {
    authorized: false,
    error: `Access denied for ${user.email}. Only the authorized RED APPLE HOTEL owner account (${AUTHORIZED_OWNER_EMAIL}) can access the Admin Portal.`,
  };
}

let inFlightConnectionCheck: Promise<{
  connected: boolean;
  error?: string;
}> | null = null;

export async function checkFirestoreConnection(): Promise<{
  connected: boolean;
  error?: string;
}> {
  if (inFlightConnectionCheck) {
    return inFlightConnectionCheck;
  }

  inFlightConnectionCheck = (async () => {
    const hasRequiredConfig = Boolean(
      firebaseConfig.apiKey &&
        firebaseConfig.projectId &&
        firebaseConfig.firestoreDatabaseId
    );
    if (!hasRequiredConfig) {
      console.error('Please check your Firebase configuration.');
      return {
        connected: false,
        error: 'Missing required Firebase project or Firestore database configuration.',
      };
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        return { connected: true };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        const isOfflineError =
          msg.toLowerCase().includes('the client is offline') ||
          msg.toLowerCase().includes('unavailable') ||
          msg.toLowerCase().includes('could not reach');

        if (isOfflineError && attempt === 1) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }

        if (isOfflineError) {
          console.warn(
            'Cloud Firestore backend could not be reached yet; retrying via live listeners:',
            msg
          );
          return {
            connected: false,
            error:
              'Cloud Firestore is temporarily unreachable. Check your internet connection—changes will sync once online.',
          };
        }

        return {
          connected: false,
          error: formatFriendlyFirestoreError(error),
        };
      }
    }

    return {
      connected: false,
      error: 'Cloud Firestore connection check timed out.',
    };
  })().finally(() => {
    inFlightConnectionCheck = null;
  });

  return inFlightConnectionCheck;
}

/**
 * Persist a sanitized booking request to Cloud Firestore (Bookings collection).
 * Strictly excludes raw ID document numbers or uploaded file bytes.
 */
export async function saveBookingToFirestore(
  booking: BookingRecord
): Promise<void> {
  const path = `bookings/${booking.id}`;
  try {
    const docPayload: Record<string, unknown> = {
      id: booking.id,
      guestName: booking.guestName.slice(0, 120),
      mobileNumber: booking.mobileNumber.slice(0, 30),
      roomId: booking.roomId,
      roomName: booking.roomName.slice(0, 120),
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      nights: booking.nights,
      estimatedAmount: booking.estimatedAmount,
      currencySymbol: booking.currencySymbol,
      adults: booking.adults,
      children: booking.children,
      guestsCount: booking.guestsCount,
      bookingDate: booking.bookingDate,
      status: 'Pending',
      createdAt: serverTimestamp(),
    };

    if (typeof booking.pricePerNight === 'number') {
      docPayload.pricePerNight = booking.pricePerNight;
    }
    if (booking.emailAddress) {
      docPayload.emailAddress = booking.emailAddress.slice(0, 160);
    }
    if (booking.specialRequests) {
      docPayload.specialRequests = booking.specialRequests.slice(0, 1000);
    }
    if (booking.arrivalWindow) {
      docPayload.arrivalWindow = booking.arrivalWindow.slice(0, 80);
    }
    if (booking.idDocumentType) {
      docPayload.idDocumentType = booking.idDocumentType.slice(0, 60);
    }
    if (booking.idDocumentMasked) {
      docPayload.idDocumentMasked = booking.idDocumentMasked.slice(0, 40);
    }
    if (typeof booking.hasPrivateIdAttachment === 'boolean') {
      docPayload.hasPrivateIdAttachment = booking.hasPrivateIdAttachment;
    }

    await setDoc(doc(db, 'bookings', booking.id), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBookingStatusInFirestore(
  bookingId: string,
  updates: {
    status?: BookingStatus;
    whatsappNotificationStatus?: 'pending' | 'sent' | 'failed' | 'not_configured';
    emailNotificationStatus?: 'pending' | 'sent' | 'failed' | 'not_configured';
  }
): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveEnquiryToFirestore(
  enquiry: EnquiryRecord
): Promise<void> {
  const path = `enquiries/${enquiry.id}`;
  try {
    const docPayload: Record<string, unknown> = {
      id: enquiry.id,
      customerName: enquiry.customerName.slice(0, 120),
      phoneNumber: enquiry.phoneNumber.slice(0, 40),
      email: enquiry.email.slice(0, 160),
      subject: enquiry.subject.slice(0, 200),
      message: enquiry.message.slice(0, 2000),
      enquiryDate: enquiry.enquiryDate,
      status: 'Unread',
      createdAt: serverTimestamp(),
    };
    if (enquiry.roomContext) {
      docPayload.roomContext = enquiry.roomContext.slice(0, 120);
    }
    await setDoc(doc(db, 'enquiries', enquiry.id), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEnquiryStatusInFirestore(
  enquiryId: string,
  status: EnquiryStatus
): Promise<void> {
  const path = `enquiries/${enquiryId}`;
  try {
    await updateDoc(doc(db, 'enquiries', enquiryId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEnquiryFromFirestore(
  enquiryId: string
): Promise<void> {
  const path = `enquiries/${enquiryId}`;
  try {
    await deleteDoc(doc(db, 'enquiries', enquiryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToBookingsAsAdmin(
  onData: (bookings: BookingRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BookingRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: String(d.id || snap.id),
          guestName: String(d.guestName || ''),
          mobileNumber: String(d.mobileNumber || ''),
          emailAddress: d.emailAddress ? String(d.emailAddress) : undefined,
          roomId: String(d.roomId || ''),
          roomName: String(d.roomName || ''),
          pricePerNight:
            typeof d.pricePerNight === 'number' ? d.pricePerNight : undefined,
          checkIn: String(d.checkIn || ''),
          checkOut: String(d.checkOut || ''),
          nights: Number(d.nights) || 1,
          estimatedAmount: Number(d.estimatedAmount) || 0,
          currencySymbol: String(d.currencySymbol || '₹'),
          adults: Number(d.adults) || 1,
          children: Number(d.children) || 0,
          guestsCount: Number(d.guestsCount) || 1,
          bookingDate: String(d.bookingDate || ''),
          status: (d.status as BookingStatus) || 'Pending',
          specialRequests: d.specialRequests ? String(d.specialRequests) : undefined,
          arrivalWindow: d.arrivalWindow ? String(d.arrivalWindow) : undefined,
          idDocumentType: d.idDocumentType ? String(d.idDocumentType) : undefined,
          idDocumentMasked: d.idDocumentMasked
            ? String(d.idDocumentMasked)
            : undefined,
          hasPrivateIdAttachment: Boolean(d.hasPrivateIdAttachment),
          whatsappNotificationStatus: d.whatsappNotificationStatus,
          emailNotificationStatus: d.emailNotificationStatus,
        };
      });
      onData(items);
    },
    (err) => {
      console.error('Firestore bookings listener error:', err);
      onError(err);
    }
  );
}

export function subscribeToEnquiriesAsAdmin(
  onData: (enquiries: EnquiryRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'enquiries';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: EnquiryRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: String(d.id || snap.id),
          customerName: String(d.customerName || ''),
          phoneNumber: String(d.phoneNumber || ''),
          email: String(d.email || ''),
          subject: String(d.subject || ''),
          message: String(d.message || ''),
          roomContext: d.roomContext ? String(d.roomContext) : undefined,
          enquiryDate: String(d.enquiryDate || ''),
          status: (d.status as EnquiryStatus) || 'Unread',
        };
      });
      onData(items);
    },
    (err) => {
      console.error('Firestore enquiries listener error:', err);
      onError(err);
    }
  );
}

// ============================================================
// Public Catalog & Hotel Settings Firestore Sync
// ============================================================

function serializeRoomFields(
  room: AdminRoomCategory,
  sortOrder?: number
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: room.name.trim().slice(0, 120),
    categoryLabel: (room.categoryLabel || 'Hotel Room').trim().slice(0, 80),
    shortDescription: room.shortDescription.trim().slice(0, 500),
    fullDescription: (room.fullDescription || room.shortDescription)
      .trim()
      .slice(0, 2000),
    pricePerNight: Math.max(1, Number(room.pricePerNight) || 999),
    originalPrice:
      typeof room.originalPrice === 'number' &&
      Number.isFinite(room.originalPrice) &&
      room.originalPrice >= 0
        ? Math.min(10000000, Math.round(room.originalPrice))
        : 0,
    currencySymbol: (room.currencySymbol || '₹').trim().slice(0, 6),
    roomSize: (room.roomSize || '').trim().slice(0, 60),
    bedType: (room.bedType || '').trim().slice(0, 80),
    maxGuests: (room.maxGuests || '').trim().slice(0, 60),
    bathroomInfo: (room.bathroomInfo || '').trim().slice(0, 300),
    acAvailability: (room.acAvailability || '').trim().slice(0, 200),
    smartTv: (room.smartTv || '').trim().slice(0, 200),
    wifi: (room.wifi || '').trim().slice(0, 200),
    roomService: (room.roomService || '').trim().slice(0, 200),
    cardFacilities: room.cardFacilities
      .map((s) => s.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 20),
    otherFacilities: room.otherFacilities
      .map((s) => s.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 30),
    amenities: room.amenities
      .map((s) => s.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 40),
    photos: room.photos.slice(0, 25).map((photo) => ({
      src: String(photo.src || '').slice(0, 900000),
      alt: String(photo.alt || '').slice(0, 300),
      caption: String(photo.caption || '').slice(0, 200),
    })),
    isActive: Boolean(room.isActive),
    availabilityStatus: room.availabilityStatus,
    totalUnits: Math.max(1, Number(room.totalUnits) || 1),
    updatedAt: serverTimestamp(),
  };

  if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
    payload.sortOrder = Math.max(0, Math.round(sortOrder));
  }
  return payload;
}

export function subscribeToRooms(
  onData: (rooms: Array<AdminRoomCategory & { sortOrder?: number }>, hasDocs: boolean) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'rooms'),
    (snapshot) => {
      if (snapshot.empty) {
        onData([], false);
        return;
      }
      const items = snapshot.docs.map((snap) => {
        const d = snap.data();
        const rawPhotos = Array.isArray(d.photos) ? d.photos : [];
        return {
          id: String(d.id || snap.id),
          name: String(d.name || ''),
          categoryLabel: String(d.categoryLabel || ''),
          shortDescription: String(d.shortDescription || ''),
          fullDescription: String(d.fullDescription || ''),
          pricePerNight: Number(d.pricePerNight) || 999,
          originalPrice:
            typeof d.originalPrice === 'number' ? d.originalPrice : undefined,
          currencySymbol: String(d.currencySymbol || '₹'),
          roomSize: String(d.roomSize || ''),
          bedType: String(d.bedType || ''),
          maxGuests: String(d.maxGuests || ''),
          bathroomInfo: String(d.bathroomInfo || ''),
          acAvailability: String(d.acAvailability || ''),
          smartTv: String(d.smartTv || ''),
          wifi: String(d.wifi || ''),
          roomService: String(d.roomService || ''),
          cardFacilities: Array.isArray(d.cardFacilities)
            ? d.cardFacilities.map(String)
            : [],
          otherFacilities: Array.isArray(d.otherFacilities)
            ? d.otherFacilities.map(String)
            : [],
          amenities: Array.isArray(d.amenities) ? d.amenities.map(String) : [],
          photos: rawPhotos.map((p: Record<string, unknown>) => ({
            src: String(p?.src || ''),
            alt: String(p?.alt || ''),
            caption: String(p?.caption || ''),
          })),
          isActive: d.isActive !== false,
          availabilityStatus:
            (d.availabilityStatus as RoomAvailabilityStatus) || 'Available',
          totalUnits: Number(d.totalUnits) || 1,
          sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 999,
        };
      });
      items.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
      onData(items, true);
    },
    (err) => {
      console.error('Firestore rooms listener error:', err);
      onError(err);
    }
  );
}

export async function saveRoomToFirestore(
  room: AdminRoomCategory,
  sortOrder?: number
): Promise<void> {
  const path = `rooms/${room.id}`;
  const docRef = doc(db, 'rooms', room.id);
  try {
    const existingSnap = await getDoc(docRef);
    const fields = serializeRoomFields(room, sortOrder);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        id: room.id,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, fields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRoomFromFirestore(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToGallery(
  onData: (photos: AdminGalleryPhoto[], hasDocs: boolean) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'gallery'),
    (snapshot) => {
      if (snapshot.empty) {
        onData([], false);
        return;
      }
      const items = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: String(d.id || snap.id),
          category: (d.category as AdminGalleryCategory) || 'Rooms',
          title: String(d.title || ''),
          description: String(d.description || ''),
          src: String(d.src || ''),
          alt: String(d.alt || ''),
          sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 999,
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder);
      onData(
        items.map(({ sortOrder: _sortOrder, ...photo }) => photo),
        true
      );
    },
    (err) => {
      console.error('Firestore gallery listener error:', err);
      onError(err);
    }
  );
}

export async function saveGalleryPhotoToFirestore(
  photo: AdminGalleryPhoto,
  sortOrder?: number
): Promise<void> {
  const path = `gallery/${photo.id}`;
  const docRef = doc(db, 'gallery', photo.id);
  try {
    const existingSnap = await getDoc(docRef);
    const fields: Record<string, unknown> = {
      category: photo.category,
      title: photo.title.trim().slice(0, 160),
      description: (photo.description || '').trim().slice(0, 500),
      src: String(photo.src || '').slice(0, 900000),
      alt: (photo.alt || photo.title).trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    };
    if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
      fields.sortOrder = Math.max(0, Math.round(sortOrder));
    }
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        id: photo.id,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, fields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGalleryPhotoFromFirestore(
  photoId: string
): Promise<void> {
  const path = `gallery/${photoId}`;
  try {
    await deleteDoc(doc(db, 'gallery', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToServices(
  onData: (services: AdminServiceItem[], hasDocs: boolean) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'services'),
    (snapshot) => {
      if (snapshot.empty) {
        onData([], false);
        return;
      }
      const items = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: String(d.id || snap.id),
          title: String(d.title || ''),
          description: String(d.description || ''),
          iconKey: (d.iconKey as ServiceIconKey) || 'room-service',
          available: d.available !== false,
          availabilityNote: d.availabilityNote
            ? String(d.availabilityNote)
            : undefined,
          customImageSrc: d.customImageSrc ? String(d.customImageSrc) : undefined,
          sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 999,
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder);
      onData(
        items.map(({ sortOrder: _sortOrder, ...svc }) => svc),
        true
      );
    },
    (err) => {
      console.error('Firestore services listener error:', err);
      onError(err);
    }
  );
}

export async function saveServiceToFirestore(
  service: AdminServiceItem,
  sortOrder?: number
): Promise<void> {
  const path = `services/${service.id}`;
  const docRef = doc(db, 'services', service.id);
  try {
    const existingSnap = await getDoc(docRef);
    const fields: Record<string, unknown> = {
      title: service.title.trim().slice(0, 120),
      description: (service.description || '').trim().slice(0, 500),
      iconKey: service.iconKey,
      available: Boolean(service.available),
      availabilityNote: (service.availabilityNote || '').trim().slice(0, 160),
      customImageSrc: (service.customImageSrc || '').trim().slice(0, 900000),
      updatedAt: serverTimestamp(),
    };
    if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
      fields.sortOrder = Math.max(0, Math.round(sortOrder));
    }
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        id: service.id,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, fields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteServiceFromFirestore(
  serviceId: string
): Promise<void> {
  const path = `services/${serviceId}`;
  try {
    await deleteDoc(doc(db, 'services', serviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToHotelSettings(
  onData: (settings: (HotelSettingsInfo & { catalogInitialized?: boolean }) | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const docRef = doc(db, 'settings', 'hotel');
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const d = snapshot.data();
      const social = (d.socialLinks || {}) as Record<string, unknown>;
      onData({
        hotelName: String(d.hotelName || 'RED APPLE HOTEL'),
        hotelLogoUrl: String(d.hotelLogoUrl || ''),
        description: String(d.description || ''),
        address: String(d.address || ''),
        phone: String(d.phone || ''),
        whatsapp: String(d.whatsapp || ''),
        email: String(d.email || ''),
        googleMapsUrl: String(d.googleMapsUrl || ''),
        checkInTime: String(d.checkInTime || '3:00 PM'),
        checkOutTime: String(d.checkOutTime || '12:00 PM'),
        socialLinks: {
          instagram: String(social.instagram || ''),
          facebook: String(social.facebook || ''),
          twitter: String(social.twitter || ''),
        },
        catalogInitialized: Boolean(d.catalogInitialized),
      });
    },
    (err) => {
      console.error('Firestore settings listener error:', err);
      onError(err);
    }
  );
}

export async function saveHotelSettingsToFirestore(
  settings: HotelSettingsInfo,
  catalogInitialized = true
): Promise<void> {
  const path = 'settings/hotel';
  const docRef = doc(db, 'settings', 'hotel');
  try {
    const existingSnap = await getDoc(docRef);
    const fields: Record<string, unknown> = {
      hotelName: settings.hotelName.trim().slice(0, 120) || 'RED APPLE HOTEL',
      hotelLogoUrl: (settings.hotelLogoUrl || '').trim().slice(0, 900000),
      description: (settings.description || '').trim().slice(0, 1000),
      address: (settings.address || '').trim().slice(0, 300),
      phone: (settings.phone || '').trim().slice(0, 40),
      whatsapp: (settings.whatsapp || '').trim().slice(0, 40),
      email: (settings.email || '').trim().slice(0, 160),
      googleMapsUrl: (settings.googleMapsUrl || '').trim().slice(0, 1000),
      checkInTime: (settings.checkInTime || '3:00 PM').trim().slice(0, 40),
      checkOutTime: (settings.checkOutTime || '12:00 PM').trim().slice(0, 40),
      socialLinks: {
        instagram: (settings.socialLinks?.instagram || '').trim().slice(0, 300),
        facebook: (settings.socialLinks?.facebook || '').trim().slice(0, 300),
        twitter: (settings.socialLinks?.twitter || '').trim().slice(0, 300),
      },
      catalogInitialized,
      updatedAt: serverTimestamp(),
    };
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        id: 'hotel',
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, fields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialCatalogToFirestore(input: {
  rooms: AdminRoomCategory[];
  galleryPhotos: AdminGalleryPhoto[];
  services: AdminServiceItem[];
  hotelInfo: HotelSettingsInfo;
}): Promise<boolean> {
  if (!auth.currentUser) return false;
  const settingsRef = doc(db, 'settings', 'hotel');
  try {
    const [settingsSnap, roomsSnap] = await Promise.all([
      getDocFromServer(settingsRef),
      getDocs(collection(db, 'rooms')),
    ]);
    if (
      settingsSnap.exists() &&
      settingsSnap.data()?.catalogInitialized &&
      !roomsSnap.empty
    ) {
      return false;
    }

    const batch = writeBatch(db);
    let writeCount = 0;

    for (let i = 0; i < input.rooms.length; i++) {
      const room = input.rooms[i];
      const ref = doc(db, 'rooms', room.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        batch.set(ref, {
          id: room.id,
          ...serializeRoomFields(room, i),
          createdAt: serverTimestamp(),
        });
        writeCount++;
      }
    }

    for (let i = 0; i < input.galleryPhotos.length; i++) {
      const photo = input.galleryPhotos[i];
      const ref = doc(db, 'gallery', photo.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        batch.set(ref, {
          id: photo.id,
          category: photo.category,
          title: photo.title.trim().slice(0, 160),
          description: (photo.description || '').trim().slice(0, 500),
          src: String(photo.src || '').slice(0, 900000),
          alt: (photo.alt || photo.title).trim().slice(0, 240),
          sortOrder: i,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        writeCount++;
      }
    }

    for (let i = 0; i < input.services.length; i++) {
      const svc = input.services[i];
      const ref = doc(db, 'services', svc.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        batch.set(ref, {
          id: svc.id,
          title: svc.title.trim().slice(0, 120),
          description: (svc.description || '').trim().slice(0, 500),
          iconKey: svc.iconKey,
          available: Boolean(svc.available),
          availabilityNote: (svc.availabilityNote || '').trim().slice(0, 160),
          customImageSrc: (svc.customImageSrc || '').trim().slice(0, 900000),
          sortOrder: i,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        writeCount++;
      }
    }

    if (!settingsSnap.exists()) {
      batch.set(settingsRef, {
        id: 'hotel',
        hotelName: input.hotelInfo.hotelName.trim().slice(0, 120) || 'RED APPLE HOTEL',
        hotelLogoUrl: (input.hotelInfo.hotelLogoUrl || '').trim().slice(0, 900000),
        description: (input.hotelInfo.description || '').trim().slice(0, 1000),
        address: (input.hotelInfo.address || '').trim().slice(0, 300),
        phone: (input.hotelInfo.phone || '').trim().slice(0, 40),
        whatsapp: (input.hotelInfo.whatsapp || '').trim().slice(0, 40),
        email: (input.hotelInfo.email || '').trim().slice(0, 160),
        googleMapsUrl: (input.hotelInfo.googleMapsUrl || '').trim().slice(0, 1000),
        checkInTime: (input.hotelInfo.checkInTime || '3:00 PM').trim().slice(0, 40),
        checkOutTime: (input.hotelInfo.checkOutTime || '12:00 PM').trim().slice(0, 40),
        socialLinks: {
          instagram: (input.hotelInfo.socialLinks?.instagram || '').trim().slice(0, 300),
          facebook: (input.hotelInfo.socialLinks?.facebook || '').trim().slice(0, 300),
          twitter: (input.hotelInfo.socialLinks?.twitter || '').trim().slice(0, 300),
        },
        catalogInitialized: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      writeCount++;
    } else {
      batch.update(settingsRef, {
        catalogInitialized: true,
        updatedAt: serverTimestamp(),
      });
      writeCount++;
    }

    if (writeCount > 0) {
      await batch.commit();
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/hotel');
  }
}

// ============================================================
// Room Ratings & Guest Reviews Firestore Sync
// ============================================================

function mapReviewDoc(
  id: string,
  d: Record<string, unknown>
): RoomReview {
  const createdTs = d.createdAt as { toMillis?: () => number } | undefined;
  const createdAtMs =
    createdTs && typeof createdTs.toMillis === 'function'
      ? createdTs.toMillis()
      : undefined;

  const rawRating = Math.round(Number(d.rating) || 5);
  const clampedRating = Math.max(1, Math.min(5, rawRating));

  return {
    id: String(d.id || id),
    roomId: String(d.roomId || ''),
    roomName: String(d.roomName || ''),
    guestName: String(d.guestName || 'Guest'),
    rating: clampedRating,
    comment: String(d.comment || ''),
    reviewDate: String(d.reviewDate || ''),
    status: (d.status as ReviewStatus) || 'Pending',
    submissionFingerprint: d.submissionFingerprint
      ? String(d.submissionFingerprint)
      : undefined,
    createdAtMs,
  };
}

export async function saveReviewToFirestore(
  review: RoomReview
): Promise<void> {
  const path = `reviews/${review.id}`;
  try {
    const ratingInt = Math.max(1, Math.min(5, Math.round(review.rating)));
    const payload: Record<string, unknown> = {
      id: review.id,
      roomId: review.roomId.slice(0, 64),
      roomName: review.roomName.trim().slice(0, 120),
      guestName: review.guestName.trim().slice(0, 100),
      rating: ratingInt,
      comment: (review.comment || '').trim().slice(0, 1200),
      reviewDate: review.reviewDate,
      status: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (review.submissionFingerprint) {
      payload.submissionFingerprint = review.submissionFingerprint.slice(0, 120);
    }
    await setDoc(doc(db, 'reviews', review.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReviewStatusInFirestore(
  reviewId: string,
  status: ReviewStatus
): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReviewFromFirestore(
  reviewId: string
): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToApprovedReviews(
  onData: (reviews: RoomReview[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'reviews'),
    where('status', '==', 'Approved')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((snap) =>
        mapReviewDoc(snap.id, snap.data() as Record<string, unknown>)
      );
      items.sort(
        (a, b) =>
          (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0) ||
          b.reviewDate.localeCompare(a.reviewDate)
      );
      onData(items);
    },
    (err) => {
      console.error('Firestore approved reviews listener error:', err);
      onError(err);
    }
  );
}

export function subscribeToAllReviewsAsAdmin(
  onData: (reviews: RoomReview[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((snap) =>
        mapReviewDoc(snap.id, snap.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (err) => {
      console.error('Firestore admin reviews listener error:', err);
      onError(err);
    }
  );
}
