import { DayKey, WeeklyAvailability } from '../types';

export const TUNIS_TZ = 'Africa/Tunis';

const DAY_INDEX_TO_KEY: DayKey[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export const ORDERED_WEEK_DAYS: DayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export const DAY_LABELS: Record<DayKey, { short: string; full: string }> = {
  monday: { short: 'Mon', full: 'Monday' },
  tuesday: { short: 'Tue', full: 'Tuesday' },
  wednesday: { short: 'Wed', full: 'Wednesday' },
  thursday: { short: 'Thu', full: 'Thursday' },
  friday: { short: 'Fri', full: 'Friday' },
  saturday: { short: 'Sat', full: 'Saturday' },
  sunday: { short: 'Sun', full: 'Sunday' },
};

/**
 * Returns YYYY-MM-DD in Africa/Tunis timezone.
 */
export function getTunisToday(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TUNIS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

/**
 * Returns current HH:mm in Africa/Tunis timezone.
 */
export function getTunisCurrentTime(): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: TUNIS_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(new Date());
}

export function addDaysToDateStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getDayKeyForDate(dateStr: string): DayKey {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return DAY_INDEX_TO_KEY[dt.getUTCDay()];
}

export function getMondayOfWeek(referenceDateStr: string, weekOffset = 0): string {
  const [y, m, d] = referenceDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysToDateStr(referenceDateStr, diffToMonday + weekOffset * 7);
}

export function getWeekDates(mondayStr: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysToDateStr(mondayStr, i));
}

export function getUpcomingDates(count = 14): string[] {
  const today = getTunisToday();
  return Array.from({ length: count }, (_, i) => addDaysToDateStr(today, i));
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(dt);
}

export function formatNumericDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function daysSinceDate(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const today = getTunisToday();
  const [y1, m1, d1] = dateStr.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function makeSlotKey(date: string, startTime: string): string {
  return `${date}_${startTime.replace(':', '-')}`;
}

export function isSlotInPast(date: string, startTime: string): boolean {
  const today = getTunisToday();
  if (date < today) return true;
  if (date > today) return false;
  const nowMin = timeToMinutes(getTunisCurrentTime());
  return timeToMinutes(startTime) <= nowMin;
}

export interface GeneratedSlot {
  slotKey: string;
  date: string;
  startTime: string;
  endTime: string;
  isPast: boolean;
  isExtra?: boolean;
}

export function generateSlotsForDate(
  date: string,
  availability: WeeklyAvailability
): GeneratedSlot[] {
  const dayKey = getDayKeyForDate(date);
  const baseDay = availability.days[dayKey];
  const override = availability.dateOverrides?.[date];

  if (override?.closed) {
    return [];
  }

  const isEnabled = override?.openingTime ? true : baseDay?.enabled;
  if (!isEnabled) {
    // Still allow explicit extraSlots if barber opened individual slots on a normally closed day
    if (override?.extraSlots && override.extraSlots.length > 0) {
      const duration = availability.appointmentDuration || 30;
      return [...override.extraSlots]
        .sort()
        .map((startTime) => {
          const endTime = minutesToTime(timeToMinutes(startTime) + duration);
          return {
            slotKey: makeSlotKey(date, startTime),
            date,
            startTime,
            endTime,
            isPast: isSlotInPast(date, startTime),
            isExtra: true,
          };
        });
    }
    return [];
  }

  const openMin = timeToMinutes(override?.openingTime || baseDay.openingTime);
  const closeMin = timeToMinutes(override?.closingTime || baseDay.closingTime);
  const duration = Math.max(10, availability.appointmentDuration || 30);
  const breaks = baseDay.breaks || [];

  const slotsMap = new Map<string, GeneratedSlot>();

  for (let current = openMin; current + duration <= closeMin; current += duration) {
    const slotEnd = current + duration;
    const overlapsBreak = breaks.some((b) => {
      const bStart = timeToMinutes(b.start);
      const bEnd = timeToMinutes(b.end);
      return current < bEnd && slotEnd > bStart;
    });
    if (overlapsBreak) continue;

    const startTime = minutesToTime(current);
    const endTime = minutesToTime(slotEnd);
    slotsMap.set(startTime, {
      slotKey: makeSlotKey(date, startTime),
      date,
      startTime,
      endTime,
      isPast: isSlotInPast(date, startTime),
    });
  }

  if (override?.extraSlots) {
    for (const extraStart of override.extraSlots) {
      if (!slotsMap.has(extraStart)) {
        const endTime = minutesToTime(timeToMinutes(extraStart) + duration);
        slotsMap.set(extraStart, {
          slotKey: makeSlotKey(date, extraStart),
          date,
          startTime: extraStart,
          endTime,
          isPast: isSlotInPast(date, extraStart),
          isExtra: true,
        });
      }
    }
  }

  return Array.from(slotsMap.values()).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/**
 * Generates an unpredictable 32-character alphanumeric capability token.
 */
export function generateSecureCardToken(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(30);
  crypto.getRandomValues(bytes);
  let token = 'c_';
  for (let i = 0; i < bytes.length; i++) {
    token += alphabet[bytes[i] % alphabet.length];
  }
  return token;
}

export function generateCustomerId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const num = ((bytes[0] << 8) | bytes[1]) % 9000 + 1000;
  return `DSH-${num}`;
}

export function generateDocId(prefix: string): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let out = `${prefix}_`;
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function sanitizePhoneForTel(phone: string): string {
  return phone.replace(/[^+\d]/g, '');
}

export function formatWhatsAppUrl(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 8) {
    digits = `216${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * Extracts strictly 8 Tunisian local digits from inputs like "50 123 456", "50123456",
 * "+216 50 123 456", or "0021650123456". Returns null if not exactly 8 local digits.
 */
export function extractTunisian8Digits(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('216') && digits.length === 11) {
    digits = digits.slice(3);
  }
  if (digits.length === 8) {
    return digits;
  }
  return null;
}

export function formatTunisianPhone(digits8: string): string {
  const clean = digits8.replace(/\D/g, '').slice(0, 8);
  if (clean.length <= 2) return clean;
  if (clean.length <= 5) return `${clean.slice(0, 2)} ${clean.slice(2)}`;
  return `${clean.slice(0, 2)} ${clean.slice(2, 5)} ${clean.slice(5, 8)}`;
}

/**
 * Normalizes a phone number into a canonical numeric key (6..20 digits) so formatting
 * variations like "50 123 456", "+216 50 123 456", and "0021650123456" map to the exact same key.
 */
export function normalizePhoneKey(phone: string): string {
  const local8 = extractTunisian8Digits(phone);
  if (local8) {
    return `216${local8}`;
  }
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 8) {
    digits = `216${digits}`;
  }
  return digits;
}

/**
 * Resolves the public phone-accessible app origin.
 * AI Studio's private developer preview host ("ais-dev-*") is auth-gated and inaccessible
 * when scanned from a customer's phone; convert it to the public shared host ("ais-pre-*").
 */
export function getPublicAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (/^https:\/\/ais-dev-/i.test(origin)) {
    return origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
  }
  return origin;
}

