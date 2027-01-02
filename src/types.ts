export type LanguageCode = 'en' | 'fr' | 'ar';

export type VisitType = 'paid_haircut' | 'free_haircut';
export type RewardStatus = 'available' | 'redeemed' | 'voided';
export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled' | 'rejected' | 'completed';
export type BookingSource = 'customer' | 'manual';
export type SlotLockStatus = 'pending' | 'confirmed' | 'blocked' | 'completed';

export type NotificationType =
  | 'stamp_confirmed'
  | 'reward_unlocked'
  | 'reward_redeemed'
  | 'appointment_submitted'
  | 'appointment_confirmed'
  | 'appointment_cancelled'
  | 'appointment_rejected'
  | 'appointment_completed'
  | 'profile_updated'
  | 'inactivity_reminder';

export interface ServiceItem {
  id: string;
  name: string;
  nameFr: string;
  nameAr: string;
  priceLabel: string;
  priceTnd: number;
  durationMin: number;
}

export interface ShopSettings {
  shopName: string;
  sinceYear: string;
  shopLogo: string;
  shopAddress: string;
  shopPhone: string;
  shopInstagram: string;
  timezone: string;
  currency: string;
  stampsRequired: number;
  bookingNotice: string;
  updatedAt?: string;
}

export interface BreakWindow {
  start: string; // HH:mm
  end: string;   // HH:mm
}

export interface DayAvailability {
  enabled: boolean;
  openingTime: string; // HH:mm
  closingTime: string; // HH:mm
  breaks: BreakWindow[];
}

export interface DateOverride {
  closed?: boolean;
  openingTime?: string;
  closingTime?: string;
  extraSlots?: string[]; // e.g. ["18:30", "19:00"]
  note?: string;
}

export type DayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface WeeklyAvailability {
  appointmentDuration: number; // minutes, e.g. 30
  days: Record<DayKey, DayAvailability>;
  dateOverrides: Record<string, DateOverride>; // keyed by YYYY-MM-DD
  updatedAt?: string;
}

export interface Customer {
  customerId: string;
  cardToken: string;
  fullName: string;
  phoneNumber: string;
  phoneKey?: string | null;
  createdAt: string;
  totalPaidHaircuts: number;
  currentStamps: number; // 0..5 (resets to 0 when 5th stamp unlocks free haircut)
  availableFreeHaircuts: number;
  totalRewardsEarned: number;
  totalRewardsRedeemed: number;
  lastHaircutDate: string | null;
  nextAppointmentDate: string | null;
  nextAppointmentTime: string | null;
  nextAppointmentStatus: AppointmentStatus | null;
}

export interface Visit {
  visitId: string;
  customerId: string;
  cardToken: string;
  customerName: string;
  visitType: VisitType;
  stampEarned: number; // 1 for paid, 0 for free
  priceTnd: number | null;
  serviceName: string | null;
  visitDate: string; // YYYY-MM-DD
  confirmedBy: string;
  voided: boolean;
  voidReason: string | null;
  createdAt: string;
}

export interface Reward {
  rewardId: string;
  customerId: string;
  cardToken: string;
  customerName: string;
  status: RewardStatus;
  earnedAt: string; // YYYY-MM-DD
  redeemedAt: string | null;
  createdAt: string;
}

export interface Appointment {
  appointmentId: string;
  slotKey: string; // YYYY-MM-DD_HH-MM
  customerId: string | null;
  cardToken: string | null;
  customerName: string;
  phoneNumber: string;
  serviceName: string | null;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  status: AppointmentStatus;
  bookingSource: BookingSource;
  notes: string | null;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
}

export interface SlotLock {
  slotKey: string;
  date: string;
  startTime: string;
  endTime: string;
  status: SlotLockStatus;
  appointmentId: string | null;
  blockReason: string | null;
  createdAt: string;
}

export interface CustomerNotification {
  notificationId: string;
  cardToken: string;
  type: NotificationType;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface CorrectionRequest {
  requestId: string;
  cardToken: string;
  customerId: string;
  currentName: string;
  requestedName: string;
  requestedPhone: string;
  note: string | null;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface AuditLog {
  logId: string;
  action: string;
  actorEmail: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const VALIDATION = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  TIME_PATTERN: /^[0-9]{2}:[0-9]{2}$/,
  FULL_NAME_MIN: 2,
  FULL_NAME_MAX: 80,
  PHONE_MIN: 6,
  PHONE_MAX: 24,
  NOTE_MAX: 240,
  BLOCK_REASON_MAX: 120,
  VOID_REASON_MAX: 200,
  STAMPS_REQUIRED: 5,
  INACTIVE_DAYS_THRESHOLD: 21,
} as const;

export const DISH_DEFAULT_SERVICES: ServiceItem[] = [
  { id: 'haircut', name: 'Haircut', nameFr: 'Coupe Cheveux', nameAr: 'تحجيمة شعر', priceLabel: '15 DT', priceTnd: 15, durationMin: 30 },
  { id: 'beard_brushing', name: 'Beard + Brushing', nameFr: 'Barbe + Brushing', nameAr: 'لحية + بروشينغ', priceLabel: '10 DT', priceTnd: 10, durationMin: 20 },
  { id: 'full_pack', name: 'Hair + Beard + Brushing', nameFr: 'Cheveux + Barbe + Brushing', nameAr: 'شعر + لحية + بروشينغ', priceLabel: '20 / 25 DT', priceTnd: 25, durationMin: 45 },
  { id: 'beard', name: 'Beard Trim', nameFr: 'Barbe', nameAr: 'تحديد لحية', priceLabel: '5 DT', priceTnd: 5, durationMin: 15 },
  { id: 'brushing', name: 'Brushing', nameFr: 'Brushing', nameAr: 'بروشينغ', priceLabel: '5 / 10 DT', priceTnd: 10, durationMin: 15 },
  { id: 'soin', name: 'Facial Care (Soin)', nameFr: 'Soin Visage', nameAr: 'سوان وجه (Soin)', priceLabel: '50 DT', priceTnd: 50, durationMin: 45 },
  { id: 'keratin', name: 'Keratin / Protein', nameFr: 'Kératine / Protéine', nameAr: 'كيراتين / بروتين', priceLabel: 'From 70 DT', priceTnd: 70, durationMin: 60 },
];

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: 'DISH BARBERSHOP',
  sinceYear: 'SINCE 1983',
  shopLogo: '/assets/aistudio/image_d7a2f23d.png',
  shopAddress: 'Tunis, Tunisia',
  shopPhone: '+216 50 785 436',
  shopInstagram: '@HAMMA.HMIDA',
  timezone: 'Africa/Tunis',
  currency: 'TND',
  stampsRequired: 5,
  bookingNotice: 'Booking reserves your slot temporarily. Dish Barbershop will call you to confirm your appointment.',
};

export const DEFAULT_WEEKLY_AVAILABILITY: WeeklyAvailability = {
  appointmentDuration: 30,
  days: {
    monday: { enabled: true, openingTime: '09:00', closingTime: '18:00', breaks: [{ start: '13:00', end: '14:00' }] },
    tuesday: { enabled: true, openingTime: '09:00', closingTime: '18:00', breaks: [{ start: '13:00', end: '14:00' }] },
    wednesday: { enabled: true, openingTime: '09:00', closingTime: '18:00', breaks: [{ start: '13:00', end: '14:00' }] },
    thursday: { enabled: true, openingTime: '09:00', closingTime: '18:00', breaks: [{ start: '13:00', end: '14:00' }] },
    friday: { enabled: true, openingTime: '09:00', closingTime: '18:00', breaks: [{ start: '13:00', end: '14:00' }] },
    saturday: { enabled: true, openingTime: '09:00', closingTime: '19:00', breaks: [{ start: '13:00', end: '14:00' }] },
    sunday: { enabled: false, openingTime: '10:00', closingTime: '15:00', breaks: [] },
  },
  dateOverrides: {},
};
