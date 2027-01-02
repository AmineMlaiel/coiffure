import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Gift,
  PhoneCall,
  QrCode,
  RotateCw,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { CustomerCardBundle, dataService } from '../lib/dataService';
import { db } from '../lib/firebase';
import { Translations } from '../lib/i18n';
import {
  formatShortDate,
  generateSlotsForDate,
  getDayKeyForDate,
  getPublicAppOrigin,
  getTunisToday,
  getUpcomingDates,
} from '../lib/schedule';
import {
  AppointmentStatus,
  DISH_DEFAULT_SERVICES,
  DayKey,
  LanguageCode,
  SlotLock,
  VALIDATION,
} from '../types';
import { BrandMark } from './BrandMark';
import { GoogleWalletButton } from './GoogleWalletButton';

const TUNISIAN_DAY_LABELS: Record<DayKey, string> = {
  monday: 'الإثنين',
  tuesday: 'الثلاثاء',
  wednesday: 'الأربعاء',
  thursday: 'الخميس',
  friday: 'الجمعة',
  saturday: 'السبت',
  sunday: 'الأحد',
};

const TUNISIAN_MONTHS = [
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function formatTunisianDateParts(dateStr: string) {
  const [, mStr, dStr] = dateStr.split('-');
  const dayKey = getDayKeyForDate(dateStr);
  const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return {
    weekday: TUNISIAN_DAY_LABELS[dayKey],
    dayNum: dStr,
    month: TUNISIAN_MONTHS[monthIdx],
  };
}

interface BookingPopupState {
  customerName: string;
  date: string;
  time: string;
  serviceName: string;
  countdown: number;
}

interface CustomerCardViewProps {
  cardToken: string;
  isDemo: boolean;
  lang: LanguageCode;
  t: Translations;
  onBackHome: () => void;
  onSwitchDemoCustomer?: (newToken: string) => void;
  demoCustomersList?: { cardToken: string; fullName: string; customerId: string }[];
}

export const CustomerCardView: React.FC<CustomerCardViewProps> = ({
  cardToken,
  isDemo,
  lang,
  t,
  onBackHome,
  onSwitchDemoCustomer,
  demoCustomersList,
}) => {
  const [bundle, setBundle] = useState<CustomerCardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // 3D Flip State (Front = 5 Stamps, Back = Barber Scan QR Code)
  const [isFlipped, setIsFlipped] = useState(false);
  const [liveStampBanner, setLiveStampBanner] = useState<string | null>(null);
  const [justEarnedIndex, setJustEarnedIndex] = useState<number | null>(null);
  const prevStampSnapshotRef = useRef<{ stamps: number; free: number } | null>(null);

  // Single Appointment Panel toggle on mobile (?book=1 opens it directly from Google Wallet)
  const [bookingOpen, setBookingOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('book') === '1';
  });

  // Appointment Booking State
  const upcomingDates = useMemo(() => getUpcomingDates(14), []);
  const [selectedDate, setSelectedDate] = useState<string>(upcomingDates[0]);
  const [selectedService, setSelectedService] = useState<string>(DISH_DEFAULT_SERVICES[0].nameAr);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [dateLocks, setDateLocks] = useState<SlotLock[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingPopup, setBookingPopup] = useState<BookingPopupState | null>(null);

  const loadBundle = useCallback(async () => {
    const cacheKey = `dish_offline_card_${isDemo ? 'demo' : 'live'}_${cardToken}`;
    try {
      const data = await dataService.getCustomerCardBundle(isDemo, cardToken);
      if (!data) {
        setNotFound(true);
        setBundle(null);
      } else {
        setBundle(data);
        setNotFound(false);
        if (!prevStampSnapshotRef.current) {
          prevStampSnapshotRef.current = {
            stamps: data.customer.currentStamps,
            free: data.customer.availableFreeHaircuts,
          };
        }
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {
          // ignore quota errors
        }
      }
    } catch {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          setBundle(JSON.parse(cached) as CustomerCardBundle);
        } else {
          setNotFound(true);
        }
      } catch {
        setNotFound(true);
      }
    } finally {
      setLoading(false);
    }
  }, [isDemo, cardToken]);

  useEffect(() => {
    setLoading(true);
    setIsFlipped(false);
    prevStampSnapshotRef.current = null;
    loadBundle();
  }, [loadBundle]);

  // Real-time Firestore listener: the exact second the barber scans the QR on the back
  // and awards +1 stamp, the card updates live and flips back to the front to show the new stamp!
  useEffect(() => {
    if (isDemo || !cardToken) return;

    const unsub = onSnapshot(
      doc(db, 'customers', cardToken),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const nextStamps = Number(data.currentStamps || 0);
        const nextFree = Number(data.availableFreeHaircuts || 0);
        const nextPaid = Number(data.totalPaidHaircuts || 0);
        const nextRedeemed = Number(data.totalRewardsRedeemed || 0);
        const nextFullName = String(data.fullName || '');

        const prev = prevStampSnapshotRef.current;
        if (prev && (nextStamps !== prev.stamps || nextFree !== prev.free)) {
          if (nextFree > prev.free) {
            setLiveStampBanner('Free Haircut Unlocked! Show your card on your next visit.');
            setJustEarnedIndex(4);
            setIsFlipped(false);
          } else if (nextStamps > prev.stamps) {
            setLiveStampBanner(`+1 Stamp added (${nextStamps}/5)`);
            setJustEarnedIndex(nextStamps - 1);
            setIsFlipped(false);
          } else if (nextFree < prev.free) {
            setLiveStampBanner('Free Haircut redeemed. Thank you!');
            setJustEarnedIndex(null);
            setIsFlipped(false);
          }
          setTimeout(() => setLiveStampBanner(null), 5000);
          setTimeout(() => setJustEarnedIndex(null), 1600);
        }

        prevStampSnapshotRef.current = { stamps: nextStamps, free: nextFree };

        setBundle((current) => {
          if (!current) return current;
          return {
            ...current,
            customer: {
              ...current.customer,
              fullName: nextFullName || current.customer.fullName,
              currentStamps: nextStamps,
              availableFreeHaircuts: nextFree,
              totalPaidHaircuts: nextPaid,
              totalRewardsRedeemed: nextRedeemed,
              lastHaircutDate: data.lastHaircutDate ? String(data.lastHaircutDate) : current.customer.lastHaircutDate,
            },
          };
        });
      },
      () => {
        // Ignore transient offline errors; cached snapshot remains visible
      }
    );

    return () => unsub();
  }, [isDemo, cardToken]);

  const loadLocksForSelectedDate = useCallback(async () => {
    if (!selectedDate) return;
    setLoadingSlots(true);
    setSelectedTime(null);
    try {
      const locks = await dataService.getSlotLocksForDate(isDemo, selectedDate);
      setDateLocks(locks);
    } finally {
      setLoadingSlots(false);
    }
  }, [isDemo, selectedDate]);

  useEffect(() => {
    loadLocksForSelectedDate();
  }, [loadLocksForSelectedDate]);

  const personalUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/card/${cardToken}`;
    const base = `${getPublicAppOrigin()}/card/${cardToken}`;
    return isDemo ? `${base}?demo=1` : base;
  }, [cardToken, isDemo]);

  const slotsForSelectedDate = useMemo(() => {
    if (!bundle) return [];
    const generated = generateSlotsForDate(selectedDate, bundle.availability);
    const lockedSet = new Set(dateLocks.map((l) => l.slotKey));
    return generated.map((slot) => ({
      ...slot,
      isTaken: lockedSet.has(slot.slotKey),
    }));
  }, [bundle, selectedDate, dateLocks]);

  const availableSlotsCount = useMemo(
    () => slotsForSelectedDate.filter((s) => !s.isPast && !s.isTaken).length,
    [slotsForSelectedDate]
  );

  const returnToCardView = useCallback(() => {
    setBookingPopup(null);
    setBookingOpen(false);
    setIsFlipped(false);
    if (typeof window !== 'undefined') {
      const cleanPath = `/card/${cardToken}${isDemo ? '?demo=1' : ''}`;
      if (window.location.pathname + window.location.search !== cleanPath) {
        window.history.replaceState({}, '', cleanPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [cardToken, isDemo]);

  // Countdown auto-redirect back to the customer's own digital card after booking
  useEffect(() => {
    if (!bookingPopup) return;
    if (bookingPopup.countdown <= 0) {
      returnToCardView();
      return;
    }
    const timer = setTimeout(() => {
      setBookingPopup((prev) => (prev ? { ...prev, countdown: prev.countdown - 1 } : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [bookingPopup, returnToCardView]);

  const handleSubmitBooking = async () => {
    if (!bundle || !selectedTime) return;
    setBookingBusy(true);
    setBookingError(null);
    const bookedDate = selectedDate;
    const bookedTime = selectedTime;
    const bookedService = selectedService;
    try {
      await dataService.bookCustomerAppointment(
        isDemo,
        bundle.customer,
        bookedDate,
        bookedTime,
        bundle.availability.appointmentDuration || 30,
        bookedService
      );
      setSelectedTime(null);
      await Promise.all([loadBundle(), loadLocksForSelectedDate()]);
      setBookingPopup({
        customerName: bundle.customer.fullName,
        date: bookedDate,
        time: bookedTime,
        serviceName: bookedService,
        countdown: 5,
      });
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'ما نجمناش نسجّلو الوقت هذا، جرّب وقت آخر.'
      );
      await loadLocksForSelectedDate();
    } finally {
      setBookingBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Scissors className="w-7 h-7 text-[#C6A255] mx-auto animate-spin" />
          <p className="text-sm text-zinc-400">Loading your card...</p>
        </div>
      </div>
    );
  }

  if (notFound || !bundle) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#121215] border border-zinc-800 rounded-2xl p-6 text-center space-y-4">
          <Scissors className="w-8 h-8 text-[#C6A255] mx-auto" />
          <h2 className="font-display text-xl text-zinc-100">Card Not Found</h2>
          <p className="text-sm text-zinc-400">
            This personal card link does not exist or belongs to a different mode.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors"
          >
            Back to Dish Barbershop
          </button>
        </div>
      </div>
    );
  }

  const { customer, appointments, settings } = bundle;
  const stampsRequired = settings.stampsRequired || VALIDATION.STAMPS_REQUIRED;
  const remainingForFree = Math.max(0, stampsRequired - customer.currentStamps);
  const hasFreeCut = customer.availableFreeHaircuts > 0;

  const todayStr = getTunisToday();
  const nextAppt =
    appointments
      .filter((a) => (a.status === 'pending' || a.status === 'confirmed') && a.date >= todayStr)
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))[0] ||
    null;

  const statusColorClass = (status: AppointmentStatus) => {
    switch (status) {
      case 'confirmed':
        return 'text-sky-400';
      case 'pending':
        return 'text-amber-400';
      case 'completed':
        return 'text-emerald-400';
      default:
        return 'text-rose-400';
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col">
      {/* Minimal 56px Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#0A0A0B]/90 backdrop-blur-md border-b border-zinc-800/70 px-4 sm:px-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="font-display tracking-[0.14em] text-xs sm:text-sm">
            {settings.shopName}
          </span>
        </button>

        {isDemo && demoCustomersList && onSwitchDemoCustomer && (
          <select
            aria-label="Switch Demo Customer Card"
            value={cardToken}
            onChange={(e) => onSwitchDemoCustomer(e.target.value)}
            className="max-w-[175px] h-9 rounded-lg bg-[#16161A] border border-[#C6A255]/40 px-2.5 text-xs text-[#F4E3B2] focus:outline-none"
          >
            {demoCustomersList.map((dc) => (
              <option key={dc.cardToken} value={dc.cardToken}>
                Demo: {dc.fullName}
              </option>
            ))}
          </select>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 sm:py-10">
        {liveStampBanner && (
          <div
            role="status"
            className="mb-6 rounded-2xl bg-[#1A160E] border border-[#DFC070]/60 px-4 py-3 text-sm font-medium text-[#F4E3B2] flex items-center justify-center gap-2.5 shadow-lg"
          >
            <Sparkles className="w-4 h-4 text-[#DFC070] shrink-0" />
            <span>{liveStampBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* LEFT / PRIMARY COLUMN: Flippable 3D Loyalty Card + Single Appointment Button */}
          <div className={`lg:col-span-5 space-y-5 ${bookingOpen ? 'hidden lg:block' : 'block'}`}>
            {/* 3D Flippable Physical Loyalty Card */}
            <div className="card-flip-scene">
              <div
                onClick={() => setIsFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsFlipped((f) => !f);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={
                  isFlipped
                    ? 'Card back showing QR code. Tap to flip back to stamps.'
                    : 'Loyalty card front showing your 5 stamps. Tap to flip for QR code.'
                }
                className={`card-flip-inner cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFC070] rounded-[28px] ${
                  isFlipped ? 'is-flipped' : ''
                }`}
              >
                {/* ================= FRONT FACE: CLEAN BRAND + 5 SCULPTED STAMPS ================= */}
                <section className="card-flip-face card-metallic gold-shimmer-border rounded-[28px] p-6 sm:p-7 min-h-[380px] flex flex-col justify-between relative overflow-hidden">
                  {/* Top Bar: Shop Logo + Flip Trigger */}
                  <div className="flex items-start justify-between gap-3">
                    <BrandMark shopName={settings.shopName} sinceYear={settings.sinceYear} />
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#DFC070] pt-1 whitespace-nowrap shrink-0">
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Tap to flip</span>
                    </span>
                  </div>

                  {/* Customer Identity (Clean — Name & ID only) */}
                  <div className="pt-5 pb-4">
                    <h1 className="font-display text-2xl sm:text-[28px] text-white tracking-wide leading-tight truncate">
                      {customer.fullName}
                    </h1>
                    <p className="font-mono text-xs text-zinc-400 tabular-nums mt-1">
                      Member {customer.customerId}
                    </p>
                  </div>

                  {/* HERO: 5 ULTRA-CLEAR SCULPTED STAMP PLACES */}
                  <div className="py-4 border-y border-white/10 space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-300 font-medium tracking-wide">
                        Loyalty Stamps
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#F4E3B2] tabular-nums">
                        {customer.currentStamps} / {stampsRequired}
                      </span>
                    </div>

                    <div className="relative">
                      {/* Subtle engraved connector line behind the 5 medallions */}
                      <div
                        aria-hidden="true"
                        className="absolute left-5 right-5 top-1/2 -translate-y-1/2 h-[2px] bg-zinc-800/90"
                      />
                      <div
                        aria-hidden="true"
                        style={{
                          width:
                            customer.currentStamps <= 1
                              ? '0%'
                              : `${Math.min(100, ((customer.currentStamps - 1) / (stampsRequired - 1)) * 100)}%`,
                        }}
                        className="absolute left-5 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-[#C6A255] to-[#F4E3B2] transition-all duration-500"
                      />

                      <div className="relative grid grid-cols-5 gap-2.5 sm:gap-3">
                        {Array.from({ length: stampsRequired }).map((_, idx) => {
                          const filled = idx < customer.currentStamps;
                          const isFifth = idx === stampsRequired - 1;
                          const popAnim = justEarnedIndex === idx;

                          return (
                            <div
                              key={idx}
                              aria-label={`Stamp ${idx + 1}: ${filled ? 'Earned' : 'Empty'}`}
                              className={`aspect-square rounded-full flex flex-col items-center justify-center relative transition-all duration-300 ${
                                popAnim ? 'stamp-pop' : ''
                              } ${
                                filled
                                  ? 'bg-gradient-to-br from-[#F4E3B2] via-[#C6A255] to-[#8F6D2B] text-[#0A0A0B] shadow-[0_8px_22px_rgba(198,162,85,0.42)] ring-2 ring-[#F4E3B2]/60'
                                  : isFifth
                                  ? 'bg-[#12110E] border-2 border-dashed border-[#C6A255]/55 text-[#DFC070]/80'
                                  : 'bg-[#0C0C0F] border-2 border-dashed border-zinc-700/90 text-zinc-500'
                              }`}
                            >
                              {filled ? (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-1 rounded-full border border-[#0A0A0B]/20 pointer-events-none"
                                  />
                                  <Scissors className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.3]" />
                                </>
                              ) : isFifth ? (
                                <Gift className="w-4 h-4 sm:w-5 sm:h-5" />
                              ) : (
                                <span className="font-mono text-sm font-semibold tabular-nums">
                                  {idx + 1}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Clean Single-Line Reward Status Footer */}
                  <div className="pt-4">
                    {hasFreeCut ? (
                      <div className="rounded-2xl bg-[#C6A255]/18 border border-[#DFC070]/50 px-4 py-3 flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-[#F4E3B2]">
                          {customer.availableFreeHaircuts} Free Haircut Ready
                        </span>
                        <Gift className="w-4 h-4 text-[#DFC070] shrink-0" />
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-zinc-300 text-center">
                        <span className="font-mono font-semibold text-[#F4E3B2] tabular-nums">
                          {remainingForFree}
                        </span>{' '}
                        more paid haircut{remainingForFree === 1 ? '' : 's'} for a{' '}
                        <span className="text-white font-semibold">Free Haircut</span>
                      </p>
                    )}
                  </div>
                </section>

                {/* ================= BACK FACE: LARGE SCANNABLE QR CODE FOR BARBER ================= */}
                <section className="card-flip-face card-flip-back card-metallic gold-shimmer-border rounded-[28px] p-6 sm:p-7 min-h-[380px] flex flex-col items-center justify-between text-center overflow-hidden">
                  <div className="w-full flex items-center justify-between gap-3">
                    <span className="font-display text-xs tracking-[0.18em] text-[#DFC070]">
                      {settings.shopName}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-300 whitespace-nowrap shrink-0">
                      <RotateCw className="w-3.5 h-3.5 text-[#DFC070]" />
                      <span>Tap to flip back</span>
                    </span>
                  </div>

                  <div className="my-3 bg-white p-4 rounded-3xl shadow-2xl inline-flex flex-col items-center gap-2">
                    <QRCodeSVG
                      value={personalUrl}
                      size={172}
                      level="M"
                      bgColor="#FFFFFF"
                      fgColor="#0A0A0B"
                    />
                    <span className="font-mono text-xs font-bold text-zinc-900 tracking-wider tabular-nums">
                      {customer.customerId}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-medium text-white">{customer.fullName}</p>
                    <p className="text-xs text-zinc-400">
                      Show this QR to your barber after your haircut to get your stamp instantly.
                    </p>
                  </div>
                </section>
              </div>
            </div>

            {/* Subtle Explicit Flip Button (Accessible helper below card) */}
            <button
              type="button"
              onClick={() => setIsFlipped((f) => !f)}
              className="w-full min-h-[44px] rounded-xl bg-[#121215] border border-zinc-800 hover:border-[#C6A255]/60 text-zinc-200 text-xs sm:text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"
            >
              {isFlipped ? (
                <>
                  <RotateCw className="w-4 h-4 text-[#DFC070]" />
                  <span>Flip to My Stamps</span>
                </>
              ) : (
                <>
                  <QrCode className="w-4 h-4 text-[#DFC070]" />
                  <span>Flip Card for Barber QR Code</span>
                </>
              )}
            </button>

            {/* Next Upcoming Appointment (Only shown if customer has one) */}
            {nextAppt && (
              <div className="rounded-2xl bg-[#121215] border border-zinc-800/90 px-4 py-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                <div className="space-y-0.5">
                  <div className="text-zinc-400 text-xs">Your next appointment</div>
                  <div className="font-mono text-zinc-100 font-medium tabular-nums">
                    {formatShortDate(nextAppt.date)} · {nextAppt.startTime}
                  </div>
                </div>
                <span className={`font-semibold text-xs ${statusColorClass(nextAppt.status)}`}>
                  {t.status[nextAppt.status]}
                </span>
              </div>
            )}

            {/* ONLY ACTION LINK ON THE CARD: Book Appointment (Mobile opens booking view) */}
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              className="lg:hidden w-full min-h-[52px] rounded-2xl bg-[#C6A255] text-zinc-950 font-bold text-base hover:bg-[#DFC070] transition-colors inline-flex items-center justify-center gap-2 shadow-lg"
            >
              <Calendar className="w-4 h-4" />
              <span>احجز موعدك</span>
            </button>

            {/* 1-Tap Save to Google Wallet (Luxury Pass with Client Name, Big Stamps & Barber QR) */}
            <GoogleWalletButton
              customer={customer}
              settings={settings}
              personalUrl={personalUrl}
              isDemo={isDemo}
            />
          </div>

          {/* RIGHT COLUMN: TUNISIAN ARABIC + TLSCONTACT-STYLE APPOINTMENT BOOKING */}
          <div className={`lg:col-span-7 space-y-5 ${bookingOpen ? 'block' : 'hidden lg:block'}`}>
            {bookingOpen && (
              <button
                type="button"
                onClick={returnToCardView}
                className="lg:hidden min-h-[42px] inline-flex items-center gap-2 text-sm text-[#DFC070] font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>ارجع لكارطتك</span>
              </button>
            )}

            <section
              dir="rtl"
              className="bg-[#121215] border border-zinc-800/90 rounded-3xl p-5 sm:p-7 space-y-6"
            >
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-zinc-100">
                  احجز موعدك
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                  اختار النهار، الخدمة، والوقت الفارغ بالأخضر. الحجّام يكلّمك يأكّد معاك.
                </p>
              </div>

              {/* 1. Date Picker (Tunisian Arabic Days) */}
              <div className="space-y-2.5">
                <div className="text-xs sm:text-sm font-semibold text-zinc-200">
                  1. اختار النهار
                </div>
                <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
                  {upcomingDates.map((d, idx) => {
                    const active = selectedDate === d;
                    const parts = formatTunisianDateParts(d);
                    const daySlots = generateSlotsForDate(d, bundle.availability);
                    const isClosedDay = daySlots.length === 0;
                    const topLabel = idx === 0 ? 'اليوم' : idx === 1 ? 'غدوة' : parts.weekday;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d);
                          setBookingError(null);
                        }}
                        className={`min-w-[74px] min-h-[70px] rounded-xl px-2.5 py-2 flex flex-col items-center justify-center transition-all shrink-0 border ${
                          active
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-400 font-bold shadow-[0_0_18px_rgba(16,185,129,0.3)]'
                            : isClosedDay
                            ? 'bg-[#0C0C0F] text-zinc-600 border-zinc-800/70'
                            : 'bg-[#0A0A0B] text-zinc-200 border-zinc-800 hover:border-emerald-500/60'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-medium ${
                            active ? 'text-zinc-950' : isClosedDay ? 'text-zinc-600' : 'text-zinc-400'
                          }`}
                        >
                          {topLabel}
                        </span>
                        <span className="font-mono text-base font-bold tabular-nums leading-tight mt-0.5">
                          {parts.dayNum}
                        </span>
                        <span
                          className={`text-[10px] ${
                            active ? 'text-zinc-900' : isClosedDay ? 'text-zinc-600' : 'text-zinc-500'
                          }`}
                        >
                          {isClosedDay ? 'مسكّر' : parts.month}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Tunisian Arabic Service Selector */}
              <div className="space-y-2.5">
                <div className="text-xs sm:text-sm font-semibold text-zinc-200">
                  2. اختار الخدمة
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DISH_DEFAULT_SERVICES.slice(0, 6).map((svc) => {
                    const active = selectedService === svc.nameAr;
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setSelectedService(svc.nameAr)}
                        className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-all ${
                          active
                            ? 'bg-[#C6A255]/18 border-[#C6A255] text-[#F4E3B2] shadow-[0_0_0_1px_rgba(198,162,85,0.25)]'
                            : 'bg-[#0A0A0B] border-zinc-800 text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <span className="text-sm font-semibold truncate">{svc.nameAr}</span>
                        <span
                          dir="ltr"
                          className="font-mono text-xs font-semibold tabular-nums text-[#DFC070] shrink-0"
                        >
                          {svc.priceLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. TLScontact-Style Time Slots Grid */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-zinc-200">
                    3. اختار الوقت
                  </span>
                  <span className="text-xs font-semibold text-emerald-400">
                    {availableSlotsCount} أوقات متاحة
                  </span>
                </div>

                {/* TLScontact Color Legend */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs text-zinc-300 bg-[#0A0A0B] border border-zinc-800/90 rounded-xl px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-emerald-500/30 border border-emerald-400 inline-block" />
                    <span>متاح</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-emerald-500 border border-white inline-block" />
                    <span>اختيارك</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-rose-900/80 border border-rose-500/60 inline-block" />
                    <span>محجوز</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-zinc-800 border border-zinc-700 inline-block" />
                    <span>فات وقتو</span>
                  </span>
                </div>

                {loadingSlots ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="h-12 rounded-xl bg-zinc-800/40 animate-pulse" />
                    ))}
                  </div>
                ) : slotsForSelectedDate.length === 0 ? (
                  <p className="text-sm text-zinc-400 bg-[#0A0A0B] border border-zinc-800 rounded-xl p-4 text-center">
                    المحل مسكّر النهار هذا، اختار نهار آخر.
                  </p>
                ) : availableSlotsCount === 0 ? (
                  <p className="text-sm text-rose-300 bg-rose-950/25 border border-rose-500/30 rounded-xl p-4 text-center">
                    الأوقات الكل محجوزة النهار هذا، اختار نهار آخر.
                  </p>
                ) : (
                  <div dir="ltr" className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {slotsForSelectedDate.map((slot) => {
                      const isTaken = slot.isTaken;
                      const isPast = slot.isPast && !isTaken;
                      const disabled = isTaken || isPast;
                      const isSelected = selectedTime === slot.startTime;
                      return (
                        <button
                          key={slot.slotKey}
                          type="button"
                          disabled={disabled}
                          onClick={() => setSelectedTime(slot.startTime)}
                          className={`min-h-[48px] rounded-xl font-mono text-sm tabular-nums transition-all border flex flex-col items-center justify-center ${
                            isTaken
                              ? 'bg-rose-950/65 border-rose-500/45 text-rose-300/60 line-through cursor-not-allowed'
                              : isPast
                              ? 'bg-zinc-900/65 border-zinc-800/70 text-zinc-600 line-through cursor-not-allowed'
                              : isSelected
                              ? 'bg-emerald-500 border-emerald-200 text-zinc-950 font-bold shadow-[0_0_20px_rgba(16,185,129,0.45)] ring-2 ring-white/80'
                              : 'bg-emerald-500/20 border-emerald-500/70 text-emerald-100 font-semibold hover:bg-emerald-500/35 hover:border-emerald-400'
                          }`}
                        >
                          <span>{slot.startTime}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {bookingError && (
                <div className="text-xs sm:text-sm rounded-xl px-4 py-3 border bg-rose-500/10 border-rose-500/35 text-rose-200">
                  {bookingError}
                </div>
              )}

              <button
                type="button"
                disabled={!selectedTime || bookingBusy}
                onClick={handleSubmitBooking}
                className="w-full min-h-[54px] rounded-2xl bg-emerald-500 text-zinc-950 font-bold text-base hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 shadow-lg"
              >
                <Clock className="w-5 h-5" />
                <span>
                  {bookingBusy
                    ? 'جاري تسجيل الموعد...'
                    : selectedTime
                    ? `أكّد الموعد (${selectedTime})`
                    : 'اختار وقت بالأخضر باش تأكّد'}
                </span>
              </button>
            </section>
          </div>
        </div>
      </main>

      {/* BIG TUNISIAN ARABIC CONFIRMATION POPUP MODAL + AUTO REDIRECT TO CLIENT CARD */}
      {bookingPopup && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          dir="rtl"
        >
          <div className="max-w-md w-full bg-[#131418] border-2 border-emerald-500/60 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-[0_24px_80px_rgba(16,185,129,0.22)]">
            <div className="w-18 h-18 mx-auto rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.35)]">
              <Check className="w-9 h-9 stroke-[2.8]" />
            </div>

            <div className="space-y-2.5">
              <h3 className="text-2xl sm:text-[26px] font-bold text-white leading-snug">
                يعطيك الصحة يا {bookingPopup.customerName}!
              </h3>
              <p className="text-base text-emerald-100/90 leading-relaxed">
                موعدك تسجّل بنجاح. الحجّام تو يكلّمك في أقرب وقت باش يأكّد معاك الموعد.
              </p>
            </div>

            <div className="bg-[#0A0A0C] border border-zinc-800 rounded-2xl p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">الخدمة</span>
                <span className="font-semibold text-zinc-100">{bookingPopup.serviceName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">النهار والوقت</span>
                <span dir="ltr" className="font-mono font-bold text-emerald-400 tabular-nums">
                  {bookingPopup.date} · {bookingPopup.time}
                </span>
              </div>
            </div>

            <div className="inline-flex items-center justify-center gap-2 text-xs text-[#DFC070]">
              <PhoneCall className="w-4 h-4 shrink-0" />
              <span>خلّي تليفونك قريب، الحجّام باش يكلّمك يأكّدلك</span>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={returnToCardView}
                className="w-full min-h-[52px] rounded-2xl bg-[#C6A255] text-zinc-950 font-bold text-base hover:bg-[#DFC070] transition-colors"
              >
                ارجع لكارطتك توّا
              </button>
              <p className="text-xs text-zinc-400">
                باش نرجعوك لكارطتك أوتوماتيك بعد{' '}
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {bookingPopup.countdown}
                </span>{' '}
                ثواني...
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
