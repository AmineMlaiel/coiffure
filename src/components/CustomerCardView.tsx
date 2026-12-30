import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Gift,
  History,
  Instagram,
  Phone,
  RefreshCw,
  Scissors,
  Send,
  User,
} from 'lucide-react';
import { CustomerCardBundle, dataService } from '../lib/dataService';
import { Translations } from '../lib/i18n';
import {
  daysSinceDate,
  formatNumericDate,
  formatShortDate,
  generateSlotsForDate,
  getTunisToday,
  getUpcomingDates,
  sanitizePhoneForTel,
} from '../lib/schedule';
import {
  AppointmentStatus,
  DISH_DEFAULT_SERVICES,
  LanguageCode,
  SlotLock,
  VALIDATION,
} from '../types';
import { BrandMark } from './BrandMark';
import { GoogleWalletButton } from './GoogleWalletButton';
import { PWAInstallButton } from './PWAInstallButton';
import { SaveCardPassButton } from './SaveCardPassButton';

type CardTab = 'card' | 'appointments' | 'history' | 'profile';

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
  const [activeTab, setActiveTab] = useState<CardTab>('card');
  const [copiedLink, setCopiedLink] = useState(false);

  // Booking state inside the same personal card
  const upcomingDates = useMemo(() => getUpcomingDates(14), []);
  const [selectedDate, setSelectedDate] = useState<string>(upcomingDates[0]);
  const [selectedService, setSelectedService] = useState<string>(DISH_DEFAULT_SERVICES[0].name);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [dateLocks, setDateLocks] = useState<SlotLock[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingFeedback, setBookingFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile correction state
  const [corrOpen, setCorrOpen] = useState(false);
  const [corrName, setCorrName] = useState('');
  const [corrPhone, setCorrPhone] = useState('');
  const [corrNote, setCorrNote] = useState('');
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrSent, setCorrSent] = useState(false);

  const loadBundle = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    const cacheKey = `dish_offline_card_${isDemo ? 'demo' : 'live'}_${cardToken}`;
    try {
      const data = await dataService.getCustomerCardBundle(isDemo, cardToken);
      if (!data) {
        setNotFound(true);
        setBundle(null);
      } else {
        setBundle(data);
        setCorrName(data.customer.fullName);
        setCorrPhone(data.customer.phoneNumber);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {
          // ignore storage quota errors
        }
      }
    } catch {
      // Offline fallback: load last cached snapshot of this customer's card
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as CustomerCardBundle;
          setBundle(parsed);
          setCorrName(parsed.customer.fullName);
          setCorrPhone(parsed.customer.phoneNumber);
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
    loadBundle();
  }, [loadBundle]);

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
    if (activeTab === 'appointments') {
      loadLocksForSelectedDate();
    }
  }, [activeTab, loadLocksForSelectedDate]);

  const personalUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/card/${cardToken}`;
    const base = `${window.location.origin}/card/${cardToken}`;
    return isDemo ? `${base}?demo=1` : base;
  }, [cardToken, isDemo]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(personalUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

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

  const handleSubmitBooking = async () => {
    if (!bundle || !selectedTime) return;
    setBookingBusy(true);
    setBookingFeedback(null);
    try {
      await dataService.bookCustomerAppointment(
        isDemo,
        bundle.customer,
        selectedDate,
        selectedTime,
        bundle.availability.appointmentDuration || 30,
        selectedService
      );
      setSelectedTime(null);
      setBookingFeedback({ type: 'ok', text: t.booking.slotReservedSuccess });
      await Promise.all([loadBundle(), loadLocksForSelectedDate()]);
    } catch (err) {
      setBookingFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to book this slot.',
      });
      await loadLocksForSelectedDate();
    } finally {
      setBookingBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!bundle) return;
    const unreadIds = bundle.notifications.filter((n) => !n.read).map((n) => n.notificationId);
    if (unreadIds.length === 0) return;
    await dataService.markNotificationsRead(isDemo, cardToken, unreadIds);
    await loadBundle();
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle) return;
    setCorrBusy(true);
    try {
      await dataService.submitCorrectionRequest(isDemo, bundle.customer, corrName, corrPhone, corrNote);
      setCorrSent(true);
      setCorrNote('');
      setCorrOpen(false);
    } finally {
      setCorrBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Scissors className="w-7 h-7 text-[#C6A255] mx-auto animate-spin" />
          <p className="text-sm text-zinc-400">Loading your Dish Barbershop card...</p>
        </div>
      </div>
    );
  }

  if (notFound || !bundle) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#121215] border border-zinc-800 rounded-2xl p-6 text-center space-y-4">
          <Scissors className="w-8 h-8 text-[#C6A255] mx-auto" />
          <h2 className="font-display text-xl text-zinc-100">Digital Card Not Found</h2>
          <p className="text-sm text-zinc-400">
            This personal card link does not exist or may belong to a different mode (Demo vs. Live).
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors"
          >
            Return to Dish Barbershop
          </button>
        </div>
      </div>
    );
  }

  const { customer, visits, rewards, appointments, notifications, settings } = bundle;
  const stampsRequired = settings.stampsRequired || VALIDATION.STAMPS_REQUIRED;
  const remainingForFree = Math.max(0, stampsRequired - customer.currentStamps);
  const daysInactive = daysSinceDate(customer.lastHaircutDate);
  const show15DayReminder = daysInactive !== null && daysInactive >= VALIDATION.INACTIVE_DAYS_THRESHOLD;

  // Determine live next upcoming appointment from the customer's appointments list
  const todayStr = getTunisToday();
  const nextAppt = appointments
    .filter((a) => (a.status === 'pending' || a.status === 'confirmed') && a.date >= todayStr)
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))[0] || null;

  const rewardStatusText =
    customer.availableFreeHaircuts > 0
      ? `${t.card.freeHaircutReady} (${customer.availableFreeHaircuts})`
      : customer.totalRewardsRedeemed > 0 && customer.currentStamps === 0
      ? t.card.rewardRedeemed
      : t.card.notYetEarned;

  const unreadCount = notifications.filter((n) => !n.read).length + (show15DayReminder ? 1 : 0);

  const statusColorClass = (status: AppointmentStatus) => {
    switch (status) {
      case 'confirmed':
        return 'text-sky-400';
      case 'pending':
        return 'text-amber-400';
      case 'completed':
        return 'text-emerald-400';
      case 'cancelled':
      case 'rejected':
        return 'text-rose-400';
      default:
        return 'text-zinc-400';
    }
  };

  // Signature Premium Black & Gold Loyalty Card component (always visible on My Card & desktop left column)
  const DigitalCardWidget = (
    <section
      aria-label="Personal Digital Loyalty Card"
      className="card-metallic gold-shimmer-border rounded-3xl p-5 sm:p-6 space-y-5 relative overflow-hidden"
    >
      {/* Top Row: Shop Logo & Member ID */}
      <div className="flex items-start justify-between gap-3">
        <BrandMark shopName={settings.shopName} sinceYear={settings.sinceYear} />
        <div className="text-end">
          <div className="text-[11px] text-zinc-400">{t.card.customerId}</div>
          <div className="font-mono text-sm font-semibold text-[#F4E3B2] tabular-nums">
            {customer.customerId}
          </div>
        </div>
      </div>

      {/* Customer Identity + Personal QR */}
      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-xl sm:text-2xl text-white tracking-wide truncate">
            {customer.fullName}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 font-mono tabular-nums">
            {customer.phoneNumber}
          </p>
          <div className="pt-1 text-xs font-medium flex items-center gap-1.5">
            <Gift className={`w-3.5 h-3.5 shrink-0 ${customer.availableFreeHaircuts > 0 ? 'text-[#DFC070]' : 'text-zinc-500'}`} />
            <span className={customer.availableFreeHaircuts > 0 ? 'text-[#F4E3B2] font-semibold' : 'text-zinc-400'}>
              {rewardStatusText}
            </span>
          </div>
        </div>

        <div className="bg-white p-2 rounded-2xl shrink-0 shadow-md">
          <QRCodeSVG
            value={personalUrl}
            size={84}
            level="M"
            bgColor="#FFFFFF"
            fgColor="#0A0A0B"
          />
        </div>
      </div>

      {/* 5 Visual Stamp Positions */}
      <div className="pt-3 border-t border-white/10 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-300 font-medium">{t.card.loyaltyTitle}</span>
          <span className="font-mono text-[#F4E3B2] tabular-nums font-semibold">
            {customer.currentStamps} / {stampsRequired}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2.5">
          {Array.from({ length: stampsRequired }).map((_, idx) => {
            const filled = idx < customer.currentStamps;
            return (
              <div
                key={idx}
                aria-label={`Stamp ${idx + 1}: ${filled ? 'Earned' : 'Empty'}`}
                className={`aspect-square rounded-2xl flex flex-col items-center justify-center transition-all ${
                  filled
                    ? 'bg-gradient-to-br from-[#DFC070] to-[#9E7C36] text-[#0A0A0B] shadow-md'
                    : 'bg-white/[0.03] border border-dashed border-zinc-700 text-zinc-600'
                }`}
              >
                {filled ? (
                  <Scissors className="w-5 h-5 stroke-[2.2]" />
                ) : (
                  <span className="font-mono text-xs tabular-nums">{idx + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        {customer.availableFreeHaircuts > 0 ? (
          <div className="rounded-xl bg-[#C6A255]/15 border border-[#C6A255]/40 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F4E3B2]">
              {t.card.freeHaircutReady} — {customer.availableFreeHaircuts} available
            </span>
            <Gift className="w-4 h-4 text-[#DFC070] shrink-0" />
          </div>
        ) : (
          <p className="text-xs text-zinc-400">
            <span className="font-mono text-zinc-200 tabular-nums">{remainingForFree}</span>{' '}
            {t.card.remainingForFree}
          </p>
        )}
      </div>

      {/* Card Key Stats Strip (Unboxed clean metadata grid) */}
      <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/10 text-xs">
        <div>
          <div className="text-zinc-500">{t.card.paidHaircuts}</div>
          <div className="font-mono text-base font-semibold text-white tabular-nums mt-0.5">
            {customer.totalPaidHaircuts}
          </div>
        </div>
        <div>
          <div className="text-zinc-500">{t.card.lastHaircut}</div>
          <div className="font-mono text-xs sm:text-sm font-medium text-zinc-200 tabular-nums mt-1">
            {customer.lastHaircutDate ? formatNumericDate(customer.lastHaircutDate) : t.card.noHaircutsYet}
          </div>
        </div>
        <div>
          <div className="text-zinc-500">{t.card.nextAppointment}</div>
          {nextAppt ? (
            <div className="mt-0.5">
              <div className="font-mono text-xs sm:text-sm font-medium text-zinc-100 tabular-nums">
                {nextAppt.date.slice(5)} · {nextAppt.startTime}
              </div>
              <div className={`text-[11px] font-medium ${statusColorClass(nextAppt.status)}`}>
                {t.status[nextAppt.status]}
              </div>
            </div>
          ) : (
            <div className="text-xs text-zinc-400 mt-1">{t.card.noUpcomingAppointment}</div>
          )}
        </div>
      </div>

      {/* Primary Quick Actions right on the card */}
      <div className="grid grid-cols-2 gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => setActiveTab('appointments')}
          className="min-h-[44px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs sm:text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap px-3"
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span>{t.card.bookAppointment}</span>
        </button>
        <button
          type="button"
          onClick={handleCopyLink}
          className="min-h-[44px] rounded-xl bg-white/[0.06] border border-white/10 text-zinc-100 font-medium text-xs sm:text-sm hover:bg-white/[0.11] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap px-3"
        >
          {copiedLink ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
          <span>{copiedLink ? t.card.linkCopied : t.card.copyCardLink}</span>
        </button>
      </div>

      {/* 100% Free Offline Card Save Options (PNG Pass + Home Screen App + optional Google Wallet if configured) */}
      <div className="space-y-2 pt-1">
        <SaveCardPassButton
          customer={customer}
          settings={settings}
          personalUrl={personalUrl}
        />
        <PWAInstallButton />
        <GoogleWalletButton
          customer={customer}
          settings={settings}
          personalUrl={personalUrl}
          isDemo={isDemo}
        />
      </div>

      <p className="text-[11px] text-zinc-500 text-center">{t.card.showQrToBarber}</p>
    </section>
  );

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 pb-24 lg:pb-12">
      {/* Compact Sticky Top Header (Mobile <= 56px, total sticky with bottom nav < 15% of viewport) */}
      <header className="sticky top-0 z-30 h-14 bg-[#0A0A0B]/90 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="font-display tracking-[0.12em] text-xs sm:text-sm">{settings.shopName}</span>
        </button>

        {/* Desktop 4-section nav links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
          {(
            [
              ['card', t.nav.myCard],
              ['appointments', t.nav.appointments],
              ['history', t.nav.history],
              ['profile', t.nav.profile],
            ] as [CardTab, string][]
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tabKey
                  ? 'text-[#F4E3B2] border-b-2 border-[#C6A255]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {isDemo && demoCustomersList && onSwitchDemoCustomer && (
            <select
              aria-label="Switch Demo Customer Card"
              value={cardToken}
              onChange={(e) => onSwitchDemoCustomer(e.target.value)}
              className="max-w-[165px] h-9 rounded-lg bg-[#16161A] border border-[#C6A255]/40 px-2.5 text-xs text-[#F4E3B2] focus:outline-none"
            >
              {demoCustomersList.map((dc) => (
                <option key={dc.cardToken} value={dc.cardToken}>
                  Demo: {dc.fullName}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={loadBundle}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
            aria-label="Refresh card data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Container (Expands cleanly to 2-column desktop layout) */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {isDemo && (
          <div className="text-xs text-[#DFC070] flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-3">
            <span>Demo Mode — Sample customer card using fictional data.</span>
            <span className="font-mono text-zinc-400 tabular-nums">{customer.customerId}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Always shows the Personal Card on Desktop, and shows on Mobile when activeTab === 'card' */}
          <div className={`lg:col-span-5 space-y-5 ${activeTab !== 'card' ? 'hidden lg:block' : 'block'}`}>
            {DigitalCardWidget}
          </div>

          {/* Right Column: Active Card Section */}
          <div className="lg:col-span-7 space-y-6">
            {/* ================= TAB 1: MY CARD (Overview + Notifications) ================= */}
            {activeTab === 'card' && (
              <div className="space-y-6">
                {/* 15-Day Haircut Reminder Banner if applicable */}
                {show15DayReminder && (
                  <div className="bg-[#161410] border border-[#C6A255]/35 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-[#DFC070]">
                        15-Day Haircut Reminder · {daysInactive} days since last cut
                      </div>
                      <p className="text-sm text-zinc-200">{t.card.inactivityReminder}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('appointments')}
                      className="min-h-[44px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs hover:bg-[#DFC070] transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.card.bookAppointment}
                    </button>
                  </div>
                )}

                {/* Loyalty Progress Summary */}
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base sm:text-lg text-zinc-100 tracking-wide">
                      Loyalty Summary
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="text-xs text-[#DFC070] hover:underline"
                    >
                      View full history
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
                    <div>
                      <div className="text-xs text-zinc-500">Current Stamps</div>
                      <div className="font-mono text-2xl font-semibold text-[#F4E3B2] tabular-nums mt-1">
                        {customer.currentStamps}/{stampsRequired}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Free Available</div>
                      <div className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
                        {customer.availableFreeHaircuts}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Lifetime Paid</div>
                      <div className="font-mono text-2xl font-semibold text-zinc-200 tabular-nums mt-1">
                        {customer.totalPaidHaircuts}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Rewards Used</div>
                      <div className="font-mono text-2xl font-semibold text-zinc-200 tabular-nums mt-1">
                        {customer.totalRewardsRedeemed}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Visible In-App Notification Center */}
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#C6A255]" />
                      <h2 className="font-display text-base sm:text-lg text-zinc-100 tracking-wide">
                        {t.card.notificationsTitle}
                      </h2>
                      {unreadCount > 0 && (
                        <span className="font-mono text-xs text-[#DFC070] tabular-nums">
                          ({unreadCount} new)
                        </span>
                      )}
                    </div>
                    {notifications.some((n) => !n.read) && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
                      >
                        {t.card.markAllRead}
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-3">{t.card.noNotifications}</p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/80">
                      {notifications.slice(0, 8).map((notif) => (
                        <li key={notif.notificationId} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className={`text-sm leading-relaxed ${notif.read ? 'text-zinc-400' : 'text-zinc-100 font-medium'}`}>
                              {notif.message}
                            </p>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                              {formatNumericDate(notif.createdAt)} · {notif.read ? 'Read' : 'New'}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  <p className="text-[11px] text-zinc-500 pt-2 border-t border-zinc-800/70">
                    All updates appear live inside your personal digital card. Appointment confirmations are completed via a direct phone call from Dish Barbershop.
                  </p>
                </section>
              </div>
            )}

            {/* ================= TAB 2: APPOINTMENTS (Inside Same Personal Card) ================= */}
            {activeTab === 'appointments' && (
              <div className="space-y-6">
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl text-zinc-100 tracking-wide">
                      {t.booking.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1">{t.booking.subtitle}</p>
                  </div>

                  {/* Step 1: Horizontal Date Picker */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-zinc-300">{t.booking.selectDate}</div>
                    <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
                      {upcomingDates.map((d) => {
                        const active = selectedDate === d;
                        const label = formatShortDate(d);
                        const [weekday, dayNum, month] = label.split(' ');
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              setSelectedDate(d);
                              setBookingFeedback(null);
                            }}
                            className={`min-w-[68px] min-h-[64px] rounded-xl px-2.5 py-2 flex flex-col items-center justify-center transition-colors shrink-0 border ${
                              active
                                ? 'bg-[#C6A255] text-zinc-950 border-[#C6A255] font-semibold'
                                : 'bg-[#0A0A0B] text-zinc-300 border-zinc-800 hover:border-zinc-600'
                            }`}
                          >
                            <span className={`text-[11px] ${active ? 'text-zinc-900' : 'text-zinc-500'}`}>
                              {weekday}
                            </span>
                            <span className="font-mono text-base font-bold tabular-nums leading-tight">
                              {dayNum}
                            </span>
                            <span className={`text-[10px] ${active ? 'text-zinc-900' : 'text-zinc-500'}`}>
                              {month}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Optional Service Selector */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-zinc-300">{t.booking.selectService}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {DISH_DEFAULT_SERVICES.slice(0, 6).map((svc) => {
                        const svcLabel = lang === 'fr' ? svc.nameFr : lang === 'ar' ? svc.nameAr : svc.name;
                        const active = selectedService === svc.name;
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => setSelectedService(svc.name)}
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-start flex items-center justify-between gap-2 transition-colors ${
                              active
                                ? 'bg-[#C6A255]/15 border-[#C6A255] text-[#F4E3B2]'
                                : 'bg-[#0A0A0B] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            <span className="text-xs font-medium truncate">{svcLabel}</span>
                            <span className="font-mono text-xs tabular-nums text-[#DFC070] shrink-0">
                              {svc.priceLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 3: Available Time Slots */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-300">{t.booking.selectTime}</span>
                      <span className="text-xs text-zinc-500 font-mono tabular-nums">
                        {availableSlotsCount} open · {bundle.availability.appointmentDuration} min
                      </span>
                    </div>

                    {loadingSlots ? (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <div key={i} className="h-11 rounded-xl bg-zinc-800/40 animate-pulse" />
                        ))}
                      </div>
                    ) : slotsForSelectedDate.length === 0 ? (
                      <p className="text-sm text-zinc-400 bg-[#0A0A0B] border border-zinc-800 rounded-xl p-4">
                        {t.booking.closedDay}
                      </p>
                    ) : availableSlotsCount === 0 ? (
                      <p className="text-sm text-zinc-400 bg-[#0A0A0B] border border-zinc-800 rounded-xl p-4">
                        {t.booking.noSlotsDay}
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {slotsForSelectedDate.map((slot) => {
                          const disabled = slot.isPast || slot.isTaken;
                          const isSelected = selectedTime === slot.startTime;
                          return (
                            <button
                              key={slot.slotKey}
                              type="button"
                              disabled={disabled}
                              onClick={() => setSelectedTime(slot.startTime)}
                              className={`min-h-[44px] rounded-xl font-mono text-sm tabular-nums transition-colors border ${
                                disabled
                                  ? 'bg-zinc-900/50 border-zinc-800/60 text-zinc-600 line-through cursor-not-allowed'
                                  : isSelected
                                  ? 'bg-[#C6A255] border-[#C6A255] text-zinc-950 font-semibold'
                                  : 'bg-[#0A0A0B] border-zinc-800 text-zinc-100 hover:border-[#C6A255]/70'
                              }`}
                            >
                              {slot.startTime}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {bookingFeedback && (
                    <div
                      className={`text-xs rounded-xl px-4 py-3 border ${
                        bookingFeedback.type === 'ok'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                      }`}
                    >
                      {bookingFeedback.text}
                    </div>
                  )}

                  <div className="pt-2 space-y-3">
                    <button
                      type="button"
                      disabled={!selectedTime || bookingBusy}
                      onClick={handleSubmitBooking}
                      className="w-full min-h-[48px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <Clock className="w-4 h-4" />
                      <span>
                        {bookingBusy
                          ? t.booking.submitting
                          : selectedTime
                          ? `${t.booking.submitRequest} (${selectedDate} · ${selectedTime})`
                          : t.booking.submitRequest}
                      </span>
                    </button>
                    <p className="text-xs text-zinc-500">{t.booking.pendingNotice}</p>
                  </div>
                </section>

                {/* Customer's Appointments List */}
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                  <h3 className="font-display text-base sm:text-lg text-zinc-100 tracking-wide">
                    {t.booking.yourAppointments}
                  </h3>
                  {appointments.length === 0 ? (
                    <p className="text-sm text-zinc-500">{t.booking.noAppointments}</p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/80">
                      {appointments.map((appt) => (
                        <li key={appt.appointmentId} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                          <div className="space-y-0.5 min-w-0">
                            <div className="text-sm font-medium text-zinc-100 font-mono tabular-nums">
                              {formatShortDate(appt.date)} · {appt.startTime}–{appt.endTime}
                            </div>
                            <div className="text-xs text-zinc-400">
                              {appt.serviceName || 'Haircut'} ·{' '}
                              <span className={`font-medium ${statusColorClass(appt.status)}`}>
                                {t.status[appt.status]}
                              </span>
                            </div>
                          </div>
                          <div className="text-xs text-zinc-500 font-mono shrink-0">
                            {appt.bookingSource === 'manual' ? 'By Shop' : 'Online'}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {/* ================= TAB 3: HAIRCUT & REWARD HISTORY ================= */}
            {activeTab === 'history' && (
              <div className="space-y-6">
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg text-zinc-100 tracking-wide">
                      {t.history.title}
                    </h2>
                    <span className="text-xs text-zinc-400 font-mono tabular-nums">
                      {visits.filter((v) => !v.voided).length} visits
                    </span>
                  </div>

                  {visits.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-4">{t.history.noHistory}</p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/80">
                      {visits.map((visit) => (
                        <li
                          key={visit.visitId}
                          className={`py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 ${
                            visit.voided ? 'opacity-50' : ''
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="text-sm font-medium text-zinc-100">
                              {visit.visitType === 'free_haircut'
                                ? t.history.freeHaircut
                                : visit.serviceName || t.history.paidHaircut}
                              {visit.voided && (
                                <span className="ms-2 text-xs text-rose-400">({t.history.voided})</span>
                              )}
                            </div>
                            <div className="text-xs text-zinc-400 font-mono tabular-nums">
                              {formatNumericDate(visit.visitDate)}
                              {visit.priceTnd !== null && visit.priceTnd > 0 ? ` · ${visit.priceTnd} DT` : ''}
                            </div>
                          </div>
                          <div className="text-end shrink-0">
                            {visit.voided ? (
                              <span className="text-xs text-rose-400">Reversed</span>
                            ) : visit.visitType === 'free_haircut' ? (
                              <span className="text-xs font-medium text-[#DFC070]">{t.history.rewardUsed}</span>
                            ) : (
                              <span className="text-xs font-medium text-emerald-400 font-mono">
                                {t.history.stampAdded}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                  <h3 className="font-display text-base text-zinc-100 tracking-wide">
                    {t.history.rewardsHistory}
                  </h3>
                  {rewards.length === 0 ? (
                    <p className="text-sm text-zinc-500">
                      Collect {stampsRequired} paid haircuts to earn your first free haircut reward.
                    </p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/80">
                      {rewards.map((rew) => (
                        <li key={rew.rewardId} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                          <div className="space-y-0.5">
                            <div className="text-sm font-medium text-zinc-100">One Free Haircut</div>
                            <div className="text-xs text-zinc-400 font-mono tabular-nums">
                              {t.history.earnedOn} {formatNumericDate(rew.earnedAt)}
                              {rew.redeemedAt ? ` · ${t.history.redeemedOn} ${formatNumericDate(rew.redeemedAt)}` : ''}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-medium ${
                              rew.status === 'available'
                                ? 'text-[#DFC070]'
                                : rew.status === 'redeemed'
                                ? 'text-emerald-400'
                                : 'text-zinc-500'
                            }`}
                          >
                            {rew.status === 'available'
                              ? 'Available'
                              : rew.status === 'redeemed'
                              ? 'Redeemed'
                              : 'Voided'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}

            {/* ================= TAB 4: MY PROFILE & SHOP MENU ================= */}
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-5">
                  <h2 className="font-display text-lg text-zinc-100 tracking-wide">{t.profile.title}</h2>

                  <dl className="divide-y divide-zinc-800/80 text-sm">
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-zinc-400">{t.profile.fullName}</dt>
                      <dd className="text-zinc-100 font-medium">{customer.fullName}</dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-zinc-400">{t.card.customerId}</dt>
                      <dd className="text-[#F4E3B2] font-mono tabular-nums">{customer.customerId}</dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-zinc-400">{t.profile.phoneNumber}</dt>
                      <dd className="text-zinc-100 font-mono tabular-nums">{customer.phoneNumber}</dd>
                    </div>
                    <div className="py-3 flex flex-col gap-1.5">
                      <dt className="text-zinc-400">{t.profile.personalUrl}</dt>
                      <dd className="flex items-center gap-2">
                        <span className="text-xs font-mono text-zinc-300 truncate bg-[#0A0A0B] border border-zinc-800 rounded-lg px-3 py-2 flex-1">
                          {personalUrl}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="min-h-[40px] px-3 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedLink ? 'Copied' : 'Copy'}
                        </button>
                      </dd>
                    </div>
                  </dl>

                  {corrSent && (
                    <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-4 py-3 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t.profile.correctionSent}</span>
                    </div>
                  )}

                  {!corrOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCorrOpen(true);
                        setCorrSent(false);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium hover:bg-zinc-700 transition-colors"
                    >
                      {t.profile.requestCorrection}
                    </button>
                  ) : (
                    <form onSubmit={handleSubmitCorrection} className="space-y-3 pt-3 border-t border-zinc-800">
                      <p className="text-xs text-zinc-400">{t.profile.correctionDesc}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          maxLength={VALIDATION.FULL_NAME_MAX}
                          value={corrName}
                          onChange={(e) => setCorrName(e.target.value)}
                          placeholder="Corrected Full Name"
                          className="min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                        />
                        <input
                          type="tel"
                          required
                          maxLength={VALIDATION.PHONE_MAX}
                          value={corrPhone}
                          onChange={(e) => setCorrPhone(e.target.value)}
                          placeholder="Corrected Phone Number"
                          className="min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm font-mono text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                        />
                      </div>
                      <input
                        type="text"
                        maxLength={VALIDATION.NOTE_MAX}
                        value={corrNote}
                        onChange={(e) => setCorrNote(e.target.value)}
                        placeholder="Optional note for the barber"
                        className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={corrBusy}
                          className="min-h-[44px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center gap-2"
                        >
                          <Send className="w-4 h-4" />
                          <span>{t.profile.submitCorrection}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCorrOpen(false)}
                          className="min-h-[44px] px-4 rounded-xl text-zinc-400 text-sm hover:text-zinc-100 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </section>

                {/* Dish Barbershop Services & Contact (from Shop Poster) */}
                <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                  <h3 className="font-display text-base text-zinc-100 tracking-wide">
                    {t.profile.shopMenu}
                  </h3>
                  <ul className="divide-y divide-zinc-800/70 text-sm">
                    {DISH_DEFAULT_SERVICES.map((svc) => (
                      <li key={svc.id} className="py-2.5 flex items-center justify-between gap-4">
                        <span className="text-zinc-200">
                          {lang === 'fr' ? svc.nameFr : lang === 'ar' ? svc.nameAr : svc.name}
                        </span>
                        <span className="font-mono text-[#DFC070] tabular-nums font-medium">
                          {svc.priceLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center gap-4 text-xs">
                    <a
                      href={`tel:${sanitizePhoneForTel(settings.shopPhone)}`}
                      className="min-h-[40px] inline-flex items-center gap-2 text-zinc-200 hover:text-[#DFC070] font-mono tabular-nums"
                    >
                      <Phone className="w-4 h-4 text-[#C6A255]" />
                      <span>{settings.shopPhone}</span>
                    </a>
                    <span className="text-zinc-600">·</span>
                    <span className="inline-flex items-center gap-1.5 text-zinc-300 font-mono">
                      <Instagram className="w-4 h-4 text-[#C6A255]" />
                      <span>{settings.shopInstagram}</span>
                    </span>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation, 4 exact destinations, 64px height) */}
      <nav
        aria-label="Customer Card Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0F0F12]/95 backdrop-blur-md border-t border-zinc-800 grid grid-cols-4 items-center px-2"
      >
        {(
          [
            ['card', t.nav.myCard, CreditCard],
            ['appointments', t.nav.appointments, Calendar],
            ['history', t.nav.history, History],
            ['profile', t.nav.profile, User],
          ] as [CardTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([tabKey, label, Icon]) => {
          const active = activeTab === tabKey;
          return (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#DFC070]' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium truncate max-w-full px-1">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
