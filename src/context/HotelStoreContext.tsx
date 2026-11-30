import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { ROOMS_DATA } from '@/src/data/roomsData';
import {
  GALLERY_PHOTOS,
  HOTEL_SERVICES_DATA,
} from '@/src/data/hotelSectionsData';
import {
  HOTEL_ADDRESS,
  HOTEL_CONFIG,
  HOTEL_DESCRIPTION,
  HOTEL_EMAIL,
  HOTEL_MAPS_EMBED_URL,
  HOTEL_NAME,
  HOTEL_PHONE,
  HOTEL_WHATSAPP,
} from '@/src/config/hotelConfig';
import { hotelApiService } from '@/src/services/hotelApiService';
import {
  auth,
  checkFirestoreConnection,
  deleteEnquiryFromFirestore,
  deleteGalleryPhotoFromFirestore,
  deleteReviewFromFirestore,
  deleteRoomFromFirestore,
  deleteServiceFromFirestore,
  formatFirebaseAuthError,
  formatFriendlyFirestoreError,
  googleAuthProvider,
  saveBookingToFirestore,
  saveEnquiryToFirestore,
  saveGalleryPhotoToFirestore,
  saveHotelSettingsToFirestore,
  saveReviewToFirestore,
  saveRoomToFirestore,
  saveServiceToFirestore,
  seedInitialCatalogToFirestore,
  subscribeToAllReviewsAsAdmin,
  subscribeToApprovedReviews,
  subscribeToBookingsAsAdmin,
  subscribeToEnquiriesAsAdmin,
  subscribeToGallery,
  subscribeToHotelSettings,
  subscribeToRooms,
  subscribeToServices,
  updateBookingStatusInFirestore,
  updateEnquiryStatusInFirestore,
  updateReviewStatusInFirestore,
  verifyOwnerAuthorization,
} from '@/src/lib/firebase';
import type {
  AdminGalleryPhoto,
  AdminRoomCategory,
  AdminServiceItem,
  AdminSession,
  BookingNotificationSummary,
  BookingRecord,
  BookingStatus,
  EnquiryRecord,
  EnquiryStatus,
  HotelSettingsInfo,
  NotificationConfigStatus,
  ReviewStatus,
  RoomAvailabilityStatus,
  RoomRatingSummary,
  RoomReview,
} from '@/src/types/hotel';

function extractBundledStem(src: string): string {
  const withoutQuery = src.split('?')[0].split('#')[0];
  const file = withoutQuery.split('/').pop() || '';
  const withoutExt = file.replace(/\.(jpe?g|png|webp|gif|svg|avif|mp4)$/i, '');
  const withoutHash = withoutExt.replace(/-[A-Za-z0-9_-]{8}$/, '');
  return withoutHash.split('.')[0].toLowerCase();
}

const BUNDLED_ASSET_MAP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  const register = (url: string) => {
    if (!url || url.startsWith('data:') || url.startsWith('http')) return;
    const stem = extractBundledStem(url);
    if (stem && !map.has(stem)) {
      map.set(stem, url);
    }
  };
  for (const room of ROOMS_DATA) {
    for (const p of room.photos) register(p.src);
  }
  for (const g of GALLERY_PHOTOS) {
    register(g.src);
  }
  register(HOTEL_CONFIG.heroPosterSrc);
  register(HOTEL_CONFIG.heroVideoSrc);
  return map;
})();

function resolveBundledAssetSrc(src: string): string {
  if (!src) return src;
  if (src.startsWith('data:') || src.startsWith('http://') || src.startsWith('https://')) {
    return src;
  }
  if (src.includes('/src/assets/images/') || src.includes('/assets/')) {
    const stem = extractBundledStem(src);
    const resolved = BUNDLED_ASSET_MAP.get(stem);
    if (resolved) return resolved;
  }
  return src;
}

function buildInitialRooms(): AdminRoomCategory[] {
  return ROOMS_DATA.map((room, index) => ({
    ...room,
    isActive: true,
    availabilityStatus: index === 3 ? 'Occupied' : 'Available',
    totalUnits: index === 5 ? 1 : 4,
  }));
}

function buildInitialSettings(): HotelSettingsInfo {
  return {
    hotelName: HOTEL_NAME,
    hotelLogoUrl: '',
    description: HOTEL_DESCRIPTION,
    address: HOTEL_ADDRESS,
    phone: HOTEL_PHONE,
    whatsapp: HOTEL_WHATSAPP,
    email: HOTEL_EMAIL,
    googleMapsUrl: HOTEL_MAPS_EMBED_URL,
    checkInTime: '3:00 PM',
    checkOutTime: '12:00 PM',
    socialLinks: {
      instagram: 'https://www.instagram.com/REDAPPLE8058/',
      facebook: 'https://www.facebook.com/share/1ADo3NCahS/',
      twitter: 'https://x.com',
    },
  };
}

function normalizeHotelSettings(
  stored: Partial<HotelSettingsInfo> | null | undefined
): HotelSettingsInfo {
  const defaults = buildInitialSettings();
  if (!stored) return defaults;

  const isPlaceholderName =
    !stored.hotelName?.trim() ||
    stored.hotelName.trim().toUpperCase() === 'YOUR HOTEL NAME';
  const isPlaceholderPhone =
    !stored.phone?.trim() ||
    stored.phone.trim() === '+00 000 000 0000' ||
    /^0+$/.test(stored.phone.replace(/[^\d]/g, ''));
  const isPlaceholderWhatsapp =
    !stored.whatsapp?.trim() ||
    /^0+$/.test(stored.whatsapp.replace(/[^\d]/g, ''));
  const trimmedAddress = stored.address?.trim() || '';
  const isPlaceholderAddress =
    !trimmedAddress ||
    trimmedAddress.startsWith('Your Hotel Street Address') ||
    trimmedAddress ===
      'FLOOR. T.A. 102, Tughlakabad Extension Opposite of Khana Khazana' ||
    trimmedAddress ===
      'Reception 4thFLOOR use lift. T.A. 102, Tughlakabad Extension Opposite of Khana Khazana';
  const normalizedEmail = stored.email?.trim().toLowerCase() || '';
  const isPlaceholderEmail =
    !normalizedEmail ||
    normalizedEmail === 'reservations@yourhotelname.com' ||
    normalizedEmail === 'reservations@redapplehotel.com' ||
    normalizedEmail === 'yogeshjee1987.com';

  const storedIg = stored.socialLinks?.instagram?.trim() || '';
  const isPlaceholderIg =
    !storedIg ||
    storedIg === 'https://instagram.com' ||
    storedIg === 'https://www.instagram.com' ||
    storedIg === 'https://instagram.com/';
  const storedFb = stored.socialLinks?.facebook?.trim() || '';
  const isPlaceholderFb =
    !storedFb ||
    storedFb === 'https://facebook.com' ||
    storedFb === 'https://www.facebook.com' ||
    storedFb === 'https://facebook.com/';

  return {
    ...defaults,
    ...stored,
    hotelName: isPlaceholderName
      ? defaults.hotelName
      : stored.hotelName || defaults.hotelName,
    hotelLogoUrl: stored.hotelLogoUrl ?? defaults.hotelLogoUrl,
    description: stored.description?.trim()
      ? stored.description
      : defaults.description,
    phone: isPlaceholderPhone
      ? defaults.phone
      : stored.phone || defaults.phone,
    whatsapp: isPlaceholderWhatsapp
      ? defaults.whatsapp
      : stored.whatsapp || defaults.whatsapp,
    address: isPlaceholderAddress
      ? defaults.address
      : stored.address || defaults.address,
    email: isPlaceholderEmail
      ? defaults.email
      : stored.email || defaults.email,
    googleMapsUrl: stored.googleMapsUrl ?? defaults.googleMapsUrl,
    checkInTime: stored.checkInTime?.trim()
      ? stored.checkInTime
      : defaults.checkInTime,
    checkOutTime: stored.checkOutTime?.trim()
      ? stored.checkOutTime
      : defaults.checkOutTime,
    socialLinks: {
      ...defaults.socialLinks,
      ...stored.socialLinks,
      instagram: isPlaceholderIg ? defaults.socialLinks.instagram : storedIg,
      facebook: isPlaceholderFb ? defaults.socialLinks.facebook : storedFb,
      twitter: stored.socialLinks?.twitter?.trim()
        ? stored.socialLinks.twitter
        : defaults.socialLinks.twitter,
    },
  };
}

function normalizeRoomsList(
  list: AdminRoomCategory[]
): AdminRoomCategory[] {
  const defaults = buildInitialRooms();
  return list.map((room) => {
    const defaultRoom = defaults.find((d) => d.id === room.id);
    const resolvedPhotos = (room.photos || [])
      .filter((photo) => !photo.src.includes('dlx_room_bed_1794603126021'))
      .map((photo) => ({
        ...photo,
        src: resolveBundledAssetSrc(photo.src),
      }));

    if (!defaultRoom) {
      return {
        ...room,
        photos: resolvedPhotos,
      };
    }

    const usesLegacyUsdPricing =
      room.currencySymbol === '$' ||
      [220, 310, 420, 490, 580, 950].includes(room.pricePerNight);

    return {
      ...room,
      currencySymbol: usesLegacyUsdPricing
        ? defaultRoom.currencySymbol
        : room.currencySymbol,
      pricePerNight: usesLegacyUsdPricing
        ? defaultRoom.pricePerNight
        : room.pricePerNight,
      photos: resolvedPhotos.length > 0 ? resolvedPhotos : defaultRoom.photos,
    };
  });
}

function normalizeGalleryList(
  list: AdminGalleryPhoto[]
): AdminGalleryPhoto[] {
  return list.map((photo) => ({
    ...photo,
    src: resolveBundledAssetSrc(photo.src),
  }));
}

function calculateStayNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 1;
  }
  return Math.max(1, Math.min(365, Math.round((end - start) / 86400000)));
}

export interface AddBookingInput {
  existingBookingId?: string;
  guestName: string;
  mobileNumber: string;
  emailAddress?: string;
  roomId: string;
  roomName: string;
  pricePerNight: number;
  currencySymbol: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  specialRequests?: string;
  arrivalWindow?: string;
  idDocumentType?: string;
  idDocumentMasked?: string;
  hasPrivateIdAttachment?: boolean;
}

export interface AddBookingResult {
  booking: BookingRecord;
  emailDelivered: boolean;
  emailError?: string;
}

export interface AddEnquiryInput {
  customerName: string;
  phoneNumber: string;
  email: string;
  subject: string;
  message: string;
  roomContext?: string;
}

export interface SubmitRoomReviewInput {
  roomId: string;
  roomName: string;
  guestName: string;
  rating: number;
  comment?: string;
}

export interface StoreActionResult {
  ok: boolean;
  error?: string;
  reason?: string;
}

const REVIEW_GUARD_STORAGE_KEY = 'red_apple_review_guard_v1';
const REVIEW_COOLDOWN_MS = 45_000;
const REVIEW_PER_ROOM_WINDOW_MS = 86_400_000;

function hashShortString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

interface ReviewGuardState {
  lastSubmittedAt: number;
  roomSubmissions: Record<string, number>;
}

function readReviewGuard(): ReviewGuardState {
  try {
    const raw = window.localStorage.getItem(REVIEW_GUARD_STORAGE_KEY);
    if (!raw) return { lastSubmittedAt: 0, roomSubmissions: {} };
    const parsed = JSON.parse(raw) as Partial<ReviewGuardState>;
    return {
      lastSubmittedAt:
        typeof parsed.lastSubmittedAt === 'number' ? parsed.lastSubmittedAt : 0,
      roomSubmissions:
        parsed.roomSubmissions && typeof parsed.roomSubmissions === 'object'
          ? parsed.roomSubmissions
          : {},
    };
  } catch {
    return { lastSubmittedAt: 0, roomSubmissions: {} };
  }
}

function writeReviewGuard(state: ReviewGuardState): void {
  try {
    window.localStorage.setItem(
      REVIEW_GUARD_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

interface HotelStoreContextValue {
  // Auth
  adminSession: AdminSession | null;
  authLoading: boolean;
  authError: string | null;
  firebaseAdminEmail: string | null;
  isFirebaseAdminConnected: boolean;
  firestoreConnected: boolean | null;
  signInAdminWithEmail: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string }>;
  sendAdminPasswordReset: (
    email: string
  ) => Promise<{ success: boolean; error?: string }>;
  signInAdminWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  logoutAdmin: () => void;

  // Loading & Error States
  catalogLoading: boolean;
  adminSyncLoading: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  syncCatalogNow: () => Promise<StoreActionResult>;

  // Synchronized Data
  rooms: AdminRoomCategory[];
  activePublicRooms: AdminRoomCategory[];
  bookings: BookingRecord[];
  galleryPhotos: AdminGalleryPhoto[];
  services: AdminServiceItem[];
  activePublicServices: AdminServiceItem[];
  hotelInfo: HotelSettingsInfo;
  enquiries: EnquiryRecord[];

  // Notifications
  notificationConfig: NotificationConfigStatus | null;
  notificationLogs: BookingNotificationSummary[];
  refreshNotifications: () => Promise<void>;
  retryBookingNotifications: (
    bookingId: string
  ) => Promise<BookingNotificationSummary | null>;

  // Room CRUD (Firestore-synced)
  saveRoom: (
    room: AdminRoomCategory,
    isNew: boolean
  ) => Promise<StoreActionResult>;
  deleteRoom: (roomId: string) => Promise<StoreActionResult>;
  toggleRoomActive: (roomId: string) => Promise<StoreActionResult>;
  setRoomAvailability: (
    roomId: string,
    status: RoomAvailabilityStatus
  ) => Promise<StoreActionResult>;

  // Booking Actions (Firestore-synced)
  addBooking: (input: AddBookingInput) => Promise<AddBookingResult>;
  updateBookingStatus: (
    bookingId: string,
    nextStatus: BookingStatus
  ) => Promise<StoreActionResult>;

  // Gallery Actions (Firestore-synced)
  addGalleryPhoto: (
    photo: Omit<AdminGalleryPhoto, 'id'>
  ) => Promise<StoreActionResult>;
  updateGalleryPhoto: (photo: AdminGalleryPhoto) => Promise<StoreActionResult>;
  deleteGalleryPhoto: (photoId: string) => Promise<StoreActionResult>;

  // Services Actions (Firestore-synced)
  saveService: (
    service: AdminServiceItem,
    isNew: boolean
  ) => Promise<StoreActionResult>;
  deleteService: (serviceId: string) => Promise<StoreActionResult>;
  toggleServiceEnabled: (serviceId: string) => Promise<StoreActionResult>;

  // Hotel Information Settings (Firestore-synced)
  updateHotelInfo: (nextInfo: HotelSettingsInfo) => Promise<StoreActionResult>;

  // Enquiries Actions (Firestore-synced)
  addEnquiry: (
    input: AddEnquiryInput
  ) => Promise<{ ok: boolean; record?: EnquiryRecord; error?: string }>;
  updateEnquiryStatus: (
    enquiryId: string,
    status: EnquiryStatus
  ) => Promise<StoreActionResult>;
  deleteEnquiry: (enquiryId: string) => Promise<StoreActionResult>;

  // Customer Ratings & Reviews (Firestore-synced)
  reviews: RoomReview[];
  roomRatingsMap: Record<string, RoomRatingSummary>;
  submitRoomReview: (input: SubmitRoomReviewInput) => Promise<StoreActionResult>;
  updateReviewStatus: (
    reviewId: string,
    status: ReviewStatus
  ) => Promise<StoreActionResult>;
  deleteReview: (reviewId: string) => Promise<StoreActionResult>;
}

const HotelStoreContext = createContext<HotelStoreContextValue | null>(null);

export function HotelStoreProvider({ children }: { children: ReactNode }) {
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseAdminEmail, setFirebaseAdminEmail] = useState<string | null>(
    null
  );
  const [firestoreConnected, setFirestoreConnected] = useState<boolean | null>(
    null
  );
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [adminSyncLoading, setAdminSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [rooms, setRooms] = useState<AdminRoomCategory[]>(() =>
    normalizeRoomsList(buildInitialRooms())
  );
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [galleryPhotos, setGalleryPhotos] = useState<AdminGalleryPhoto[]>(() =>
    normalizeGalleryList(GALLERY_PHOTOS)
  );
  const [services, setServices] = useState<AdminServiceItem[]>(
    HOTEL_SERVICES_DATA
  );
  const [hotelInfo, setHotelInfo] = useState<HotelSettingsInfo>(
    buildInitialSettings
  );
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [approvedReviews, setApprovedReviews] = useState<RoomReview[]>([]);
  const [reviews, setReviews] = useState<RoomReview[]>([]);

  const [notificationConfig, setNotificationConfig] =
    useState<NotificationConfigStatus | null>(null);
  const [notificationLogs, setNotificationLogs] = useState<
    BookingNotificationSummary[]
  >([]);

  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;
  const galleryRef = useRef(galleryPhotos);
  galleryRef.current = galleryPhotos;
  const servicesRef = useRef(services);
  servicesRef.current = services;
  const hotelInfoRef = useRef(hotelInfo);
  hotelInfoRef.current = hotelInfo;
  const seededOnceRef = useRef(false);

  // Purge any stale legacy browser demo keys and verify live Cloud Firestore connectivity on mount
  useEffect(() => {
    hotelApiService.clearLegacyDemoStorage();
    let mounted = true;
    void checkFirestoreConnection().then((status) => {
      if (!mounted) return;
      setFirestoreConnected(status.connected);
      if (!status.connected && status.error) {
        setSyncError((prev) => prev || status.error || null);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  const refreshNotifications = useCallback(async () => {
    const [cfg, logs] = await Promise.all([
      hotelApiService.fetchNotificationConfigStatus(),
      hotelApiService.fetchNotificationLogs(),
    ]);
    if (cfg) setNotificationConfig(cfg);
    setNotificationLogs(logs);
  }, []);

  useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications]);

  // Real-time public Firestore listeners for rooms, gallery, services & hotel settings
  useEffect(() => {
    const initialDone = {
      rooms: false,
      gallery: false,
      services: false,
      settings: false,
    };
    const markDone = (key: keyof typeof initialDone) => {
      initialDone[key] = true;
      if (
        initialDone.rooms &&
        initialDone.gallery &&
        initialDone.services &&
        initialDone.settings
      ) {
        setCatalogLoading(false);
      }
    };

    const unsubRooms = subscribeToRooms(
      (remoteRooms, hasDocs) => {
        setFirestoreConnected(true);
        if (hasDocs && remoteRooms.length > 0) {
          setRooms(normalizeRoomsList(remoteRooms));
        }
        markDone('rooms');
      },
      (err) => {
        setSyncError(formatFriendlyFirestoreError(err));
        markDone('rooms');
      }
    );

    const unsubGallery = subscribeToGallery(
      (remoteGallery, hasDocs) => {
        if (hasDocs) {
          setGalleryPhotos(normalizeGalleryList(remoteGallery));
        }
        markDone('gallery');
      },
      (err) => {
        setSyncError(formatFriendlyFirestoreError(err));
        markDone('gallery');
      }
    );

    const unsubServices = subscribeToServices(
      (remoteServices, hasDocs) => {
        if (hasDocs) {
          setServices(remoteServices);
        }
        markDone('services');
      },
      (err) => {
        setSyncError(formatFriendlyFirestoreError(err));
        markDone('services');
      }
    );

    const unsubSettings = subscribeToHotelSettings(
      (remoteSettings) => {
        if (remoteSettings) {
          const { catalogInitialized: _init, ...cleanSettings } =
            remoteSettings;
          setHotelInfo(normalizeHotelSettings(cleanSettings));
        }
        markDone('settings');
      },
      (err) => {
        setSyncError(formatFriendlyFirestoreError(err));
        markDone('settings');
      }
    );

    const unsubApprovedReviews = subscribeToApprovedReviews(
      (remoteReviews) => {
        setApprovedReviews(remoteReviews);
      },
      (err) => {
        console.warn('Public reviews listener error:', err);
      }
    );

    return () => {
      unsubRooms();
      unsubGallery();
      unsubServices();
      unsubSettings();
      unsubApprovedReviews();
    };
  }, []);

  // Enforce verified Firebase Google Owner Authentication & stream Cloud Firestore admin data
  useEffect(() => {
    let active = true;
    let unsubscribeBookings: (() => void) | null = null;
    let unsubscribeEnquiries: (() => void) | null = null;
    let unsubscribeAdminReviews: (() => void) | null = null;

    const cleanupAdminListeners = () => {
      if (unsubscribeBookings) {
        unsubscribeBookings();
        unsubscribeBookings = null;
      }
      if (unsubscribeEnquiries) {
        unsubscribeEnquiries();
        unsubscribeEnquiries = null;
      }
      if (unsubscribeAdminReviews) {
        unsubscribeAdminReviews();
        unsubscribeAdminReviews = null;
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      cleanupAdminListeners();

      if (!user) {
        if (!active) return;
        setAdminSession(null);
        setFirebaseAdminEmail(null);
        setBookings([]);
        setEnquiries([]);
        setReviews([]);
        setAdminSyncLoading(false);
        setAuthLoading(false);
        return;
      }

      void (async () => {
        const authCheck = await verifyOwnerAuthorization(user);
        if (!active) return;

        if (!authCheck.authorized) {
          await signOut(auth).catch(() => {});
          if (!active) return;
          setAdminSession(null);
          setFirebaseAdminEmail(null);
          setBookings([]);
          setEnquiries([]);
          setReviews([]);
          setAuthError(
            authCheck.error ||
              'Access denied. Please sign in with the authorized hotel owner Google account.'
          );
          setAdminSyncLoading(false);
          setAuthLoading(false);
          return;
        }

        const userEmail = user.email || '';
        const usesGoogleProvider = user.providerData.some(
          (provider) => provider.providerId === 'google.com'
        );
        setAuthError(null);
        setFirebaseAdminEmail(userEmail);
        setAdminSession({
          email: userEmail,
          role: 'Hotel Owner',
          loggedInAt: new Date().toISOString(),
          authMode: usesGoogleProvider ? 'firebase-google' : 'firebase-email',
        });
        setAuthLoading(false);
        setAdminSyncLoading(true);
        setSyncError(null);

        let bookingsReady = false;
        let enquiriesReady = false;
        const finishAdminLoading = () => {
          if (bookingsReady && enquiriesReady) {
            setAdminSyncLoading(false);
          }
        };

        unsubscribeBookings = subscribeToBookingsAsAdmin(
          (remoteBookings) => {
            setFirestoreConnected(true);
            setBookings(hotelApiService.filterGenuineRecords(remoteBookings));
            bookingsReady = true;
            finishAdminLoading();
          },
          (err) => {
            setSyncError(formatFriendlyFirestoreError(err));
            bookingsReady = true;
            finishAdminLoading();
          }
        );

        unsubscribeEnquiries = subscribeToEnquiriesAsAdmin(
          (remoteEnquiries) => {
            setFirestoreConnected(true);
            setEnquiries(hotelApiService.filterGenuineRecords(remoteEnquiries));
            enquiriesReady = true;
            finishAdminLoading();
          },
          (err) => {
            setSyncError(formatFriendlyFirestoreError(err));
            enquiriesReady = true;
            finishAdminLoading();
          }
        );

        unsubscribeAdminReviews = subscribeToAllReviewsAsAdmin(
          (remoteReviews) => {
            setReviews(remoteReviews);
          },
          (err) => {
            setSyncError(formatFriendlyFirestoreError(err));
          }
        );

        if (!seededOnceRef.current) {
          seededOnceRef.current = true;
          void seedInitialCatalogToFirestore({
            rooms: roomsRef.current,
            galleryPhotos: galleryRef.current,
            services: servicesRef.current,
            hotelInfo: hotelInfoRef.current,
          }).catch((err) => {
            setSyncError(formatFriendlyFirestoreError(err));
          });
        }
      })();
    });

    return () => {
      active = false;
      unsubscribeAuth();
      cleanupAdminListeners();
    };
  }, []);

  const requireFirebaseAdmin = useCallback((): StoreActionResult | null => {
    if (!auth.currentUser || !firebaseAdminEmail) {
      const msg =
        'Cloud Firestore sync requires signing in with your authorized Google owner account.';
      setSyncError(msg);
      return { ok: false, error: msg, reason: msg };
    }
    return null;
  }, [firebaseAdminEmail]);

  const signInAdminWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        const msg = 'Please enter both your Email Address and Password.';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      try {
        const cred = await signInWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        const authCheck = await verifyOwnerAuthorization(cred.user);
        if (!authCheck.authorized) {
          await signOut(auth).catch(() => {});
          const denyMsg =
            authCheck.error ||
            'Only the authorized hotel owner account can sign in.';
          setAuthError(denyMsg);
          return { success: false, error: denyMsg };
        }

        const userEmail = cred.user.email || trimmedEmail;
        setFirebaseAdminEmail(userEmail);
        setAdminSession({
          email: userEmail,
          role: 'Hotel Owner',
          loggedInAt: new Date().toISOString(),
          authMode: 'firebase-email',
        });
        setSyncError(null);
        setAuthError(null);
        return { success: true };
      } catch (err) {
        const msg = formatFirebaseAuthError(err);
        setAuthError(msg);
        return { success: false, error: msg };
      }
    },
    []
  );

  const sendAdminPasswordReset = useCallback(async (email: string) => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return {
        success: false,
        error: 'Please enter a valid Email Address first to receive a password reset link.',
      };
    }

    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: formatFirebaseAuthError(err),
      };
    }
  }, []);

  const signInAdminWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const authCheck = await verifyOwnerAuthorization(cred.user);
      if (!authCheck.authorized) {
        await signOut(auth).catch(() => {});
        const denyMsg =
          authCheck.error ||
          'Only the authorized hotel owner Google account can sign in.';
        setAuthError(denyMsg);
        return { success: false, error: denyMsg };
      }

      const userEmail = cred.user.email || '';
      setFirebaseAdminEmail(userEmail);
      setAdminSession({
        email: userEmail,
        role: 'Hotel Owner',
        loggedInAt: new Date().toISOString(),
        authMode: 'firebase-google',
      });
      setSyncError(null);
      setAuthError(null);
      return { success: true };
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      return { success: false, error: msg };
    }
  }, []);

  const logoutAdmin = useCallback(() => {
    hotelApiService.clearLegacyDemoStorage();
    void signOut(auth).catch(() => {});
    setAdminSession(null);
    setFirebaseAdminEmail(null);
    setBookings([]);
    setEnquiries([]);
    setReviews([]);
    setAuthError(null);
    setSyncError(null);
  }, []);

  const syncCatalogNow = useCallback(async (): Promise<StoreActionResult> => {
    const authFail = requireFirebaseAdmin();
    if (authFail) return authFail;

    try {
      await Promise.all([
        ...roomsRef.current.map((room, index) => saveRoomToFirestore(room, index)),
        ...galleryRef.current.map((photo, index) =>
          saveGalleryPhotoToFirestore(photo, index)
        ),
        ...servicesRef.current.map((svc, index) =>
          saveServiceToFirestore(svc, index)
        ),
        saveHotelSettingsToFirestore(hotelInfoRef.current, true),
      ]);
      setSyncError(null);
      return { ok: true };
    } catch (err) {
      const msg = formatFriendlyFirestoreError(err);
      setSyncError(msg);
      return { ok: false, error: msg };
    }
  }, [requireFirebaseAdmin]);

  const saveRoom = useCallback(
    async (
      room: AdminRoomCategory,
      isNew: boolean
    ): Promise<StoreActionResult> => {
      const normalizedName = room.name.trim().toLowerCase();
      const duplicate = rooms.some(
        (existing) =>
          existing.id !== room.id &&
          existing.name.trim().toLowerCase() === normalizedName
      );

      if (duplicate) {
        return {
          ok: false,
          error: `A room named "${room.name.trim()}" already exists.`,
        };
      }

      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const existingIdx = rooms.findIndex((r) => r.id === room.id);
      const sortOrder = isNew ? 0 : existingIdx >= 0 ? existingIdx : rooms.length;

      try {
        await saveRoomToFirestore(room, sortOrder);
        setRooms((prev) =>
          isNew
            ? [room, ...prev]
            : prev.map((existing) => (existing.id === room.id ? room : existing))
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [rooms, requireFirebaseAdmin]
  );

  const deleteRoom = useCallback(
    async (roomId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await deleteRoomFromFirestore(roomId);
        setRooms((prev) => prev.filter((room) => room.id !== roomId));
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const toggleRoomActive = useCallback(
    async (roomId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const idx = rooms.findIndex((r) => r.id === roomId);
      if (idx === -1) return { ok: false, error: 'Room not found.' };
      const updated: AdminRoomCategory = {
        ...rooms[idx],
        isActive: !rooms[idx].isActive,
      };

      try {
        await saveRoomToFirestore(updated, idx);
        setRooms((prev) =>
          prev.map((room) => (room.id === roomId ? updated : room))
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [rooms, requireFirebaseAdmin]
  );

  const setRoomAvailability = useCallback(
    async (
      roomId: string,
      status: RoomAvailabilityStatus
    ): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const idx = rooms.findIndex((r) => r.id === roomId);
      if (idx === -1) return { ok: false, error: 'Room not found.' };
      const updated: AdminRoomCategory = {
        ...rooms[idx],
        availabilityStatus: status,
      };

      try {
        await saveRoomToFirestore(updated, idx);
        setRooms((prev) =>
          prev.map((room) => (room.id === roomId ? updated : room))
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [rooms, requireFirebaseAdmin]
  );

  const addBooking = useCallback(
    async (input: AddBookingInput): Promise<AddBookingResult> => {
      const nights = calculateStayNights(input.checkIn, input.checkOut);
      const estimatedAmount = Math.max(0, nights * input.pricePerNight);
      const existingBooking = input.existingBookingId
        ? bookings.find((b) => b.id === input.existingBookingId)
        : undefined;
      const isRetryForExisting = Boolean(input.existingBookingId);
      const bookingId =
        isRetryForExisting && input.existingBookingId
          ? input.existingBookingId
          : `BK-${Date.now().toString(36).toUpperCase()}`;

      const skipWhatsapp =
        existingBooking?.whatsappNotificationStatus === 'sent';
      const skipEmail = existingBooking?.emailNotificationStatus === 'sent';

      const newRecord: BookingRecord = {
        id: bookingId,
        guestName: input.guestName,
        mobileNumber: input.mobileNumber,
        emailAddress: input.emailAddress,
        roomId: input.roomId,
        roomName: input.roomName,
        pricePerNight: input.pricePerNight,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        nights,
        estimatedAmount,
        currencySymbol: input.currencySymbol || '₹',
        adults: input.adults,
        children: input.children,
        guestsCount: input.adults + input.children,
        bookingDate:
          existingBooking?.bookingDate ||
          new Date().toISOString().split('T')[0],
        status: existingBooking?.status || 'Pending',
        specialRequests: input.specialRequests,
        arrivalWindow: input.arrivalWindow,
        idDocumentType: input.idDocumentType,
        idDocumentMasked: input.idDocumentMasked,
        hasPrivateIdAttachment: input.hasPrivateIdAttachment,
        whatsappNotificationStatus: skipWhatsapp ? 'sent' : 'pending',
        emailNotificationStatus: skipEmail ? 'sent' : 'pending',
      };

      // Step 1: Save booking into Firestore database BEFORE triggering notifications (skip duplicate insert on retry).
      if (!isRetryForExisting) {
        try {
          await saveBookingToFirestore(newRecord);
        } catch (err) {
          throw new Error(formatFriendlyFirestoreError(err));
        }

        setBookings((prev) => [newRecord, ...prev]);
      } else {
        setBookings((prev) =>
          prev.some((item) => item.id === bookingId)
            ? prev.map((item) => (item.id === bookingId ? newRecord : item))
            : [newRecord, ...prev]
        );
      }

      // Step 2: Dispatch Formspree email & owner WhatsApp notifications and verify Formspree delivery.
      const idempotencyKey = isRetryForExisting
        ? `${bookingId}-retry-${Date.now()}`
        : `${bookingId}-initial`;
      const notifyRes = await hotelApiService.sendBookingNotifications(
        newRecord,
        idempotencyKey,
        { skipWhatsapp, skipEmail }
      );

      if (notifyRes.log) {
        const waStatus = notifyRes.log.whatsapp.status;
        const emailStatus = notifyRes.log.email.status;
        const updatedRecord: BookingRecord = {
          ...newRecord,
          whatsappNotificationStatus: waStatus,
          emailNotificationStatus: emailStatus,
        };
        setBookings((prev) =>
          prev.map((item) => (item.id === bookingId ? updatedRecord : item))
        );
        void refreshNotifications();

        const emailDelivered = emailStatus === 'sent';
        return {
          booking: updatedRecord,
          emailDelivered,
          emailError: emailDelivered
            ? undefined
            : notifyRes.log.email.errorMessage ||
              notifyRes.error ||
              'Unable to deliver your reservation email right now. Please try again.',
        };
      }

      const failedRecord: BookingRecord = {
        ...newRecord,
        whatsappNotificationStatus: skipWhatsapp ? 'sent' : 'failed',
        emailNotificationStatus: skipEmail ? 'sent' : 'failed',
      };
      setBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? failedRecord : item))
      );

      return {
        booking: failedRecord,
        emailDelivered: false,
        emailError:
          notifyRes.error ||
          'Reservation notification service could not be reached. Please check your connection and try again.',
      };
    },
    [bookings, refreshNotifications]
  );

  const retryBookingNotifications = useCallback(
    async (bookingId: string): Promise<BookingNotificationSummary | null> => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) return null;

      const res = await hotelApiService.retryBookingNotifications(target, {
        skipWhatsapp: target.whatsappNotificationStatus === 'sent',
        skipEmail: target.emailNotificationStatus === 'sent',
      });
      if (res.log) {
        const waStatus = res.log.whatsapp.status;
        const emailStatus = res.log.email.status;
        setBookings((prev) =>
          prev.map((item) =>
            item.id === bookingId
              ? {
                  ...item,
                  whatsappNotificationStatus: waStatus,
                  emailNotificationStatus: emailStatus,
                }
              : item
          )
        );
        if (auth.currentUser) {
          void updateBookingStatusInFirestore(bookingId, {
            whatsappNotificationStatus: waStatus,
            emailNotificationStatus: emailStatus,
          }).catch(() => {});
        }
        await refreshNotifications();
        return res.log;
      }
      return null;
    },
    [bookings, refreshNotifications]
  );

  const updateBookingStatus = useCallback(
    async (
      bookingId: string,
      nextStatus: BookingStatus
    ): Promise<StoreActionResult> => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) {
        return { ok: false, reason: 'Booking record not found.' };
      }

      if (nextStatus === 'Confirmed') {
        const room = rooms.find((r) => r.id === target.roomId);
        if (!room) {
          return {
            ok: false,
            reason: 'The requested room no longer exists in the catalog.',
          };
        }
        if (!room.isActive || room.availabilityStatus === 'Maintenance') {
          return {
            ok: false,
            reason: `${room.name} is currently inactive or under maintenance.`,
          };
        }

        const overlappingConfirmed = bookings.filter(
          (existing) =>
            existing.id !== target.id &&
            existing.roomId === target.roomId &&
            existing.status === 'Confirmed' &&
            existing.checkIn < target.checkOut &&
            existing.checkOut > target.checkIn
        );

        const availableCapacity = Math.max(1, room.totalUnits || 1);
        if (overlappingConfirmed.length >= availableCapacity) {
          return {
            ok: false,
            reason: `Availability conflict: ${room.name} already has ${overlappingConfirmed.length} confirmed booking(s) overlapping ${target.checkIn} to ${target.checkOut} (capacity: ${availableCapacity}).`,
          };
        }
      }

      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await updateBookingStatusInFirestore(bookingId, {
          status: nextStatus,
        });
        setBookings((prev) =>
          prev.map((item) =>
            item.id === bookingId ? { ...item, status: nextStatus } : item
          )
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, reason: msg, error: msg };
      }
    },
    [bookings, rooms, requireFirebaseAdmin]
  );

  const addGalleryPhoto = useCallback(
    async (photo: Omit<AdminGalleryPhoto, 'id'>): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const next: AdminGalleryPhoto = {
        ...photo,
        id: `gal-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
      };

      try {
        await saveGalleryPhotoToFirestore(next, 0);
        setGalleryPhotos((prev) => [next, ...prev]);
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const updateGalleryPhoto = useCallback(
    async (photo: AdminGalleryPhoto): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const idx = galleryPhotos.findIndex((p) => p.id === photo.id);
      try {
        await saveGalleryPhotoToFirestore(
          photo,
          idx >= 0 ? idx : galleryPhotos.length
        );
        setGalleryPhotos((prev) =>
          prev.map((item) => (item.id === photo.id ? photo : item))
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [galleryPhotos, requireFirebaseAdmin]
  );

  const deleteGalleryPhoto = useCallback(
    async (photoId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await deleteGalleryPhotoFromFirestore(photoId);
        setGalleryPhotos((prev) => prev.filter((item) => item.id !== photoId));
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const saveService = useCallback(
    async (
      service: AdminServiceItem,
      isNew: boolean
    ): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const existingIdx = services.findIndex((s) => s.id === service.id);
      const sortOrder = isNew
        ? 0
        : existingIdx >= 0
        ? existingIdx
        : services.length;

      try {
        await saveServiceToFirestore(service, sortOrder);
        setServices((prev) =>
          isNew
            ? [service, ...prev]
            : prev.map((item) => (item.id === service.id ? service : item))
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [services, requireFirebaseAdmin]
  );

  const deleteService = useCallback(
    async (serviceId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await deleteServiceFromFirestore(serviceId);
        setServices((prev) => prev.filter((item) => item.id !== serviceId));
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const toggleServiceEnabled = useCallback(
    async (serviceId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      const idx = services.findIndex((s) => s.id === serviceId);
      if (idx === -1) return { ok: false, error: 'Service not found.' };
      const updated: AdminServiceItem = {
        ...services[idx],
        available: !services[idx].available,
      };

      try {
        await saveServiceToFirestore(updated, idx);
        setServices((prev) =>
          prev.map((item) => (item.id === serviceId ? updated : item))
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [services, requireFirebaseAdmin]
  );

  const updateHotelInfo = useCallback(
    async (nextInfo: HotelSettingsInfo): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await saveHotelSettingsToFirestore(nextInfo, true);
        setHotelInfo(nextInfo);
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const addEnquiry = useCallback(
    async (
      input: AddEnquiryInput
    ): Promise<{ ok: boolean; record?: EnquiryRecord; error?: string }> => {
      const record: EnquiryRecord = {
        id: `ENQ-${Date.now().toString(36).toUpperCase()}`,
        customerName: input.customerName,
        phoneNumber: input.phoneNumber,
        email: input.email,
        subject: input.subject,
        message: input.message,
        roomContext: input.roomContext,
        enquiryDate: new Date().toISOString().split('T')[0],
        status: 'Unread',
      };
      try {
        await saveEnquiryToFirestore(record);
        setEnquiries((prev) => [record, ...prev]);
        return { ok: true, record };
      } catch (err) {
        return {
          ok: false,
          error: formatFriendlyFirestoreError(err),
        };
      }
    },
    []
  );

  const updateEnquiryStatus = useCallback(
    async (
      enquiryId: string,
      status: EnquiryStatus
    ): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await updateEnquiryStatusInFirestore(enquiryId, status);
        setEnquiries((prev) =>
          prev.map((item) =>
            item.id === enquiryId ? { ...item, status } : item
          )
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const deleteEnquiry = useCallback(
    async (enquiryId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await deleteEnquiryFromFirestore(enquiryId);
        setEnquiries((prev) => prev.filter((item) => item.id !== enquiryId));
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const submitRoomReview = useCallback(
    async (input: SubmitRoomReviewInput): Promise<StoreActionResult> => {
      const cleanName = input.guestName.trim().replace(/\s+/g, ' ');
      const cleanComment = (input.comment || '').trim();
      const ratingInt = Math.round(input.rating);

      if (cleanName.length < 2 || cleanName.length > 100) {
        return {
          ok: false,
          error: 'Please enter your name (at least 2 characters).',
        };
      }
      if (!Number.isInteger(ratingInt) || ratingInt < 1 || ratingInt > 5) {
        return {
          ok: false,
          error: 'Please choose a star rating from 1 to 5.',
        };
      }
      if (cleanComment.length > 1200) {
        return {
          ok: false,
          error: 'Review text must be 1,200 characters or fewer.',
        };
      }

      const now = Date.now();
      const guard = readReviewGuard();
      if (now - guard.lastSubmittedAt < REVIEW_COOLDOWN_MS) {
        const waitSeconds = Math.ceil(
          (REVIEW_COOLDOWN_MS - (now - guard.lastSubmittedAt)) / 1000
        );
        return {
          ok: false,
          error: `Please wait ${waitSeconds} seconds before submitting another review.`,
        };
      }

      const lastRoomSubmit = guard.roomSubmissions[input.roomId] || 0;
      if (now - lastRoomSubmit < REVIEW_PER_ROOM_WINDOW_MS) {
        return {
          ok: false,
          error: `You have already submitted a review for ${input.roomName} recently.`,
        };
      }

      const reviewDate = new Date().toISOString().split('T')[0];
      const roomSlug = input.roomId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 24);
      const guestHash = hashShortString(cleanName.toLowerCase());
      const reviewId = `REV-${roomSlug}-${guestHash}-${reviewDate}`.slice(0, 64);
      const submissionFingerprint = `fp-${hashShortString(
        `${input.roomId}:${cleanName.toLowerCase()}:${reviewDate}`
      )}`;

      const reviewRecord: RoomReview = {
        id: reviewId,
        roomId: input.roomId,
        roomName: input.roomName,
        guestName: cleanName,
        rating: ratingInt,
        comment: cleanComment,
        reviewDate,
        status: 'Pending',
        submissionFingerprint,
      };

      try {
        await saveReviewToFirestore(reviewRecord);
        writeReviewGuard({
          lastSubmittedAt: now,
          roomSubmissions: {
            ...guard.roomSubmissions,
            [input.roomId]: now,
          },
        });
        return { ok: true };
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        if (
          rawMsg.toLowerCase().includes('already') ||
          rawMsg.toLowerCase().includes('permission') ||
          rawMsg.toLowerCase().includes('insufficient')
        ) {
          return {
            ok: false,
            error:
              'A review under this name has already been submitted for this room today.',
          };
        }
        return {
          ok: false,
          error: formatFriendlyFirestoreError(err),
        };
      }
    },
    []
  );

  const updateReviewStatus = useCallback(
    async (
      reviewId: string,
      status: ReviewStatus
    ): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await updateReviewStatusInFirestore(reviewId, status);
        setReviews((prev) =>
          prev.map((item) =>
            item.id === reviewId ? { ...item, status } : item
          )
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const deleteReview = useCallback(
    async (reviewId: string): Promise<StoreActionResult> => {
      const authFail = requireFirebaseAdmin();
      if (authFail) return authFail;

      try {
        await deleteReviewFromFirestore(reviewId);
        setReviews((prev) => prev.filter((item) => item.id !== reviewId));
        setApprovedReviews((prev) =>
          prev.filter((item) => item.id !== reviewId)
        );
        setSyncError(null);
        return { ok: true };
      } catch (err) {
        const msg = formatFriendlyFirestoreError(err);
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [requireFirebaseAdmin]
  );

  const roomRatingsMap = useMemo<Record<string, RoomRatingSummary>>(() => {
    const grouped = new Map<string, RoomReview[]>();
    for (const review of approvedReviews) {
      if (review.status !== 'Approved') continue;
      const list = grouped.get(review.roomId) || [];
      list.push(review);
      grouped.set(review.roomId, list);
    }

    const summary: Record<string, RoomRatingSummary> = {};
    for (const room of rooms) {
      const list = grouped.get(room.id) || [];
      const totalReviews = list.length;
      const averageRating =
        totalReviews > 0
          ? Math.round(
              (list.reduce((sum, item) => sum + item.rating, 0) /
                totalReviews) *
                10
            ) / 10
          : 0;
      summary[room.id] = {
        roomId: room.id,
        averageRating,
        totalReviews,
        approvedReviews: list,
      };
    }

    for (const [roomId, list] of grouped.entries()) {
      if (!summary[roomId]) {
        const totalReviews = list.length;
        const averageRating =
          totalReviews > 0
            ? Math.round(
                (list.reduce((sum, item) => sum + item.rating, 0) /
                  totalReviews) *
                  10
              ) / 10
            : 0;
        summary[roomId] = {
          roomId,
          averageRating,
          totalReviews,
          approvedReviews: list,
        };
      }
    }

    return summary;
  }, [approvedReviews, rooms]);

  const activePublicRooms = useMemo(
    () => rooms.filter((room) => room.isActive),
    [rooms]
  );

  const activePublicServices = useMemo(
    () => services.filter((service) => service.available),
    [services]
  );

  const value: HotelStoreContextValue = {
    adminSession,
    authLoading,
    authError,
    firebaseAdminEmail,
    isFirebaseAdminConnected: Boolean(firebaseAdminEmail),
    firestoreConnected,
    signInAdminWithEmail,
    sendAdminPasswordReset,
    signInAdminWithGoogle,
    logoutAdmin,
    catalogLoading,
    adminSyncLoading,
    syncError,
    clearSyncError,
    syncCatalogNow,
    rooms,
    activePublicRooms,
    bookings,
    galleryPhotos,
    services,
    activePublicServices,
    hotelInfo,
    enquiries,
    notificationConfig,
    notificationLogs,
    refreshNotifications,
    retryBookingNotifications,
    saveRoom,
    deleteRoom,
    toggleRoomActive,
    setRoomAvailability,
    addBooking,
    updateBookingStatus,
    addGalleryPhoto,
    updateGalleryPhoto,
    deleteGalleryPhoto,
    saveService,
    deleteService,
    toggleServiceEnabled,
    updateHotelInfo,
    addEnquiry,
    updateEnquiryStatus,
    deleteEnquiry,
    reviews,
    roomRatingsMap,
    submitRoomReview,
    updateReviewStatus,
    deleteReview,
  };

  return (
    <HotelStoreContext.Provider value={value}>
      {children}
    </HotelStoreContext.Provider>
  );
}

export function useHotelStore(): HotelStoreContextValue {
  const ctx = useContext(HotelStoreContext);
  if (!ctx) {
    throw new Error('useHotelStore must be used inside HotelStoreProvider');
  }
  return ctx;
}
