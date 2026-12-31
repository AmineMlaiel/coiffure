import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Gift,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Scissors,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminDashboardBundle, dataService } from '../lib/dataService';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  isBootstrappedAdmin,
  signInBarberWithGoogle,
  signOutBarber,
} from '../lib/firebase';
import { Translations } from '../lib/i18n';
import {
  DAY_LABELS,
  daysSinceDate,
  formatNumericDate,
  formatShortDate,
  formatWhatsAppUrl,
  generateSlotsForDate,
  getTunisToday,
  ORDERED_WEEK_DAYS,
  sanitizePhoneForTel,
} from '../lib/schedule';
import {
  Appointment,
  AppointmentStatus,
  Customer,
  DISH_DEFAULT_SERVICES,
  DayKey,
  Reward,
  ShopSettings,
  VALIDATION,
  Visit,
  WeeklyAvailability,
} from '../types';
import { BrandMark } from './BrandMark';
import { CustomerDetailDrawer } from './CustomerDetailDrawer';
import { QrScannerModal, ShopQrModal } from './QrModal';
import { WeeklySchedulePanel } from './WeeklySchedulePanel';
import { walletClient } from '../lib/walletClient';

type AdminSection =
  | 'overview'
  | 'customers'
  | 'rewards'
  | 'appointments'
  | 'schedule'
  | 'availability'
  | 'inactive'
  | 'audit';

interface AdminDashboardProps {
  isDemo: boolean;
  onToggleDemo: (demo: boolean) => void;
  authReady: boolean;
  authUser: FirebaseUser | null;
  t: Translations;
  onBackHome: () => void;
  onOpenCustomerCard: (cardToken: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isDemo,
  onToggleDemo,
  authReady,
  authUser,
  t,
  onBackHome,
  onOpenCustomerCard,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [bundle, setBundle] = useState<AdminDashboardBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Modals & Drawers
  const [shopQrOpen, setShopQrOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedCustomerToken, setSelectedCustomerToken] = useState<string | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);

  // Customer management filters & batch confirmation
  const [searchQuery, setSearchQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState<'all' | 'close' | 'reward' | 'inactive'>('all');
  const [batchTokens, setBatchTokens] = useState<Set<string>>(new Set());
  const [batchBusy, setBatchBusy] = useState(false);

  // Appointment filter
  const [apptFilter, setApptFilter] = useState<'all' | AppointmentStatus>('pending');
  const [completedStampPrompt, setCompletedStampPrompt] = useState<Appointment | null>(null);

  // Manual appointment modal state
  const today = getTunisToday();
  const [manDate, setManDate] = useState(today);
  const [manTime, setManTime] = useState('');
  const [manCustomerToken, setManCustomerToken] = useState('');
  const [manName, setManName] = useState('');
  const [manPhone, setManPhone] = useState('');
  const [manService, setManService] = useState(DISH_DEFAULT_SERVICES[0].name);
  const [manNotes, setManNotes] = useState('');
  const [manError, setManError] = useState<string | null>(null);

  // Availability & Settings editors
  const [editSettings, setEditSettings] = useState<ShopSettings | null>(null);
  const [editAvail, setEditAvail] = useState<WeeklyAvailability | null>(null);
  const [overrideDate, setOverrideDate] = useState(today);
  const [overrideExtraTime, setOverrideExtraTime] = useState('18:30');
  const [savingSettings, setSavingSettings] = useState(false);

  const isAuthorizedAdmin = isDemo || isBootstrappedAdmin(authUser);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const loadData = useCallback(async () => {
    if (!isAuthorizedAdmin) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await dataService.getAdminDashboardBundle(isDemo);
      setBundle(data);
      setEditSettings(data.settings);
      setEditAvail(JSON.parse(JSON.stringify(data.availability)));
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load dashboard data. Tap Refresh to retry.'
      );
    } finally {
      setLoading(false);
    }
  }, [isDemo, isAuthorizedAdmin]);

  useEffect(() => {
    if (isDemo || (authReady && isAuthorizedAdmin)) {
      loadData();
    }
  }, [isDemo, authReady, isAuthorizedAdmin, loadData]);

  // Real-time Firestore listeners in Live Mode so new customer registrations & appointments
  // submitted from phones appear immediately in the Barber Dashboard without refreshing.
  useEffect(() => {
    if (isDemo || !authReady || !isAuthorizedAdmin) return;

    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        void loadData();
      }, 350);
    };

    let firstAppt = true;
    let firstCust = true;
    let firstLock = true;

    const unsubAppts = onSnapshot(
      query(collection(db, 'appointments'), orderBy('createdAt', 'desc'), limit(300)),
      () => {
        if (firstAppt) {
          firstAppt = false;
          return;
        }
        scheduleRefresh();
      },
      () => {
        // Ignore transient permission/network listener errors; manual refresh stays available
      }
    );

    const unsubCusts = onSnapshot(
      query(collection(db, 'customers'), orderBy('createdAt', 'desc'), limit(300)),
      () => {
        if (firstCust) {
          firstCust = false;
          return;
        }
        scheduleRefresh();
      },
      () => {}
    );

    const unsubLocks = onSnapshot(
      query(collection(db, 'slotLocks'), limit(400)),
      () => {
        if (firstLock) {
          firstLock = false;
          return;
        }
        scheduleRefresh();
      },
      () => {}
    );

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubAppts();
      unsubCusts();
      unsubLocks();
    };
  }, [isDemo, authReady, isAuthorizedAdmin, loadData]);

  // Derived KPI metrics (8 required KPIs)
  const kpis = useMemo(() => {
    if (!bundle) {
      return {
        totalCustomers: 0,
        todaysPaidHaircuts: 0,
        availableRewards: 0,
        todaysAppointments: 0,
        pendingAppointments: 0,
        confirmedAppointments: 0,
        availableSlotsToday: 0,
        inactiveCustomers: 0,
      };
    }
    const todaysPaidHaircuts = bundle.visits.filter(
      (v) => !v.voided && v.visitType === 'paid_haircut' && v.visitDate === today
    ).length;
    const availableRewards = bundle.customers.reduce((sum, c) => sum + c.availableFreeHaircuts, 0);
    const todaysAppointments = bundle.appointments.filter(
      (a) => a.date === today && a.status !== 'cancelled' && a.status !== 'rejected'
    ).length;
    const pendingAppointments = bundle.appointments.filter((a) => a.status === 'pending').length;
    const confirmedAppointments = bundle.appointments.filter((a) => a.status === 'confirmed').length;

    const todaySlots = generateSlotsForDate(today, bundle.availability);
    const lockedToday = new Set(bundle.slotLocks.filter((l) => l.date === today).map((l) => l.slotKey));
    const availableSlotsToday = todaySlots.filter((s) => !s.isPast && !lockedToday.has(s.slotKey)).length;

    const inactiveCustomers = bundle.customers.filter((c) => {
      const d = daysSinceDate(c.lastHaircutDate);
      return d !== null && d >= VALIDATION.INACTIVE_DAYS_THRESHOLD;
    }).length;

    return {
      totalCustomers: bundle.customers.length,
      todaysPaidHaircuts,
      availableRewards,
      todaysAppointments,
      pendingAppointments,
      confirmedAppointments,
      availableSlotsToday,
      inactiveCustomers,
    };
  }, [bundle, today]);

  const filteredCustomers = useMemo(() => {
    if (!bundle) return [];
    const q = searchQuery.trim().toLowerCase();
    return bundle.customers.filter((c) => {
      if (q) {
        const matches =
          c.fullName.toLowerCase().includes(q) ||
          c.phoneNumber.toLowerCase().includes(q) ||
          c.customerId.toLowerCase().includes(q) ||
          c.cardToken.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (customerFilter === 'close') return c.currentStamps >= 4;
      if (customerFilter === 'reward') return c.availableFreeHaircuts > 0;
      if (customerFilter === 'inactive') {
        const d = daysSinceDate(c.lastHaircutDate);
        return d !== null && d >= VALIDATION.INACTIVE_DAYS_THRESHOLD;
      }
      return true;
    });
  }, [bundle, searchQuery, customerFilter]);

  const inactiveCustomersList = useMemo(() => {
    if (!bundle) return [];
    return bundle.customers
      .map((c) => ({ customer: c, days: daysSinceDate(c.lastHaircutDate) }))
      .filter((item): item is { customer: Customer; days: number } => item.days !== null && item.days >= VALIDATION.INACTIVE_DAYS_THRESHOLD)
      .sort((a, b) => b.days - a.days);
  }, [bundle]);

  const selectedCustomer = useMemo(
    () => bundle?.customers.find((c) => c.cardToken === selectedCustomerToken) || null,
    [bundle, selectedCustomerToken]
  );

  const registerUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/register';
    return `${window.location.origin}/register${isDemo ? '?demo=1' : ''}`;
  }, [isDemo]);

  const handleQrDetected = async (raw: string) => {
    if (!bundle) return;
    const cleaned = raw.trim();
    // Extract cardToken from full URL `/card/<token>` or match directly by token or customerId
    const cardMatch = cleaned.match(/\/card\/([a-zA-Z0-9_-]+)/);
    const lookupKey = (cardMatch ? cardMatch[1] : cleaned).toLowerCase();
    const found = bundle.customers.find(
      (c) =>
        c.cardToken.toLowerCase() === lookupKey ||
        c.customerId.toLowerCase() === lookupKey ||
        c.phoneNumber.replace(/\s+/g, '').includes(lookupKey.replace(/\s+/g, ''))
    );
    if (!found) {
      showToast(`No customer matched "${cleaned}".`);
      return;
    }

    setSelectedCustomerToken(found.cardToken);

    const alreadyStampedToday = bundle.visits.some(
      (v) =>
        !v.voided &&
        v.cardToken === found.cardToken &&
        v.visitType === 'paid_haircut' &&
        v.visitDate === today
    );

    if (found.availableFreeHaircuts > 0) {
      showToast(`${found.fullName} has a Free Haircut ready! Redeem or add a paid cut below.`);
      return;
    }

    if (alreadyStampedToday) {
      showToast(`${found.fullName} was already stamped today — confirm manually if this is a second cut.`);
      return;
    }

    await handleConfirmPaidHaircut(found);
  };

  const handleConfirmPaidHaircut = async (customer: Customer) => {
    const res = await dataService.confirmPaidHaircut(isDemo, customer, 'Haircut', 15);
    let walletNote = '';
    if (!isDemo) {
      const syncRes = await walletClient.syncCustomerPass(customer.cardToken);
      if (syncRes.synced) {
        walletNote = ' · Google Wallet updated!';
      } else if (syncRes.error) {
        walletNote = ` · Wallet sync error: ${syncRes.error}`;
      }
    }
    await loadData();
    showToast(
      res.unlockedReward
        ? `5/5 reached! Free Haircut unlocked for ${customer.fullName}${walletNote}`
        : `Paid haircut confirmed (+1 stamp) for ${customer.fullName}${walletNote}`
    );
  };

  const handleSyncCustomerWallet = async (customer: Customer) => {
    if (isDemo) {
      showToast('Switch to Live Mode to sync Google Wallet cards.');
      return;
    }
    const syncRes = await walletClient.syncCustomerPass(customer.cardToken);
    if (syncRes.synced) {
      showToast(`Google Wallet card updated for ${customer.fullName}!`);
    } else if (syncRes.reason === 'not_saved_yet') {
      showToast(`${customer.fullName} has not saved their card to Google Wallet yet.`);
    } else {
      showToast(syncRes.error || 'Could not sync Google Wallet card right now.');
    }
  };

  const handleBatchConfirm = async () => {
    if (!bundle || batchTokens.size === 0) return;
    setBatchBusy(true);
    try {
      const targets = bundle.customers.filter((c) => batchTokens.has(c.cardToken));
      let rewardsUnlocked = 0;
      for (const cust of targets) {
        const r = await dataService.confirmPaidHaircut(isDemo, cust, 'Haircut', 15);
        if (!isDemo) {
          void walletClient.syncCustomerPass(cust.cardToken);
        }
        if (r.unlockedReward) rewardsUnlocked++;
      }
      setBatchTokens(new Set());
      await loadData();
      showToast(
        `Batch confirmed ${targets.length} paid haircuts${
          rewardsUnlocked > 0 ? ` (${rewardsUnlocked} free reward unlocked)` : ''
        }.`
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const handleRedeemFreeHaircut = async (customer: Customer, reward?: Reward) => {
    await dataService.redeemFreeHaircut(isDemo, customer, reward);
    let walletNote = '';
    if (!isDemo) {
      const syncRes = await walletClient.syncCustomerPass(customer.cardToken);
      if (syncRes.synced) {
        walletNote = ' · Google Wallet updated!';
      }
    }
    await loadData();
    showToast(`Redeemed free haircut for ${customer.fullName} (0 stamps added)${walletNote}`);
  };

  const handleVoidVisit = async (visit: Visit, customer: Customer, reason: string) => {
    await dataService.voidMistakenVisit(isDemo, visit, customer, reason);
    let walletNote = '';
    if (!isDemo) {
      const syncRes = await walletClient.syncCustomerPass(customer.cardToken);
      if (syncRes.synced) {
        walletNote = ' · Google Wallet updated!';
      }
    }
    await loadData();
    showToast(`Corrected mistaken visit for ${customer.fullName}${walletNote}`);
  };

  const handleUpdateApptStatus = async (
    appt: Appointment,
    newStatus: 'confirmed' | 'rejected' | 'cancelled' | 'completed'
  ) => {
    await dataService.updateAppointmentStatus(isDemo, appt, newStatus);
    await loadData();
    if (newStatus === 'completed' && appt.cardToken) {
      setCompletedStampPrompt(appt);
    }
    showToast(`Appointment for ${appt.customerName} marked ${newStatus}.`);
  };

  // Manual booking slots for chosen date
  const manualAvailableSlots = useMemo(() => {
    if (!bundle) return [];
    const generated = generateSlotsForDate(manDate, bundle.availability);
    const locked = new Set(bundle.slotLocks.filter((l) => l.date === manDate).map((l) => l.slotKey));
    return generated.filter((s) => !locked.has(s.slotKey));
  }, [bundle, manDate]);

  // =========================================================================
  // Auth Gate for Live Private Barber Dashboard
  // =========================================================================
  if (!isDemo && (!authReady || !isAuthorizedAdmin)) {
    return (
      <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col">
        <header className="h-16 border-b border-zinc-800/80 px-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dish Barbershop</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleDemo(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-zinc-800 text-[#F4E3B2] text-xs font-medium hover:bg-zinc-700"
          >
            Try Demo Dashboard
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#121215] border border-zinc-800 rounded-2xl p-7 space-y-6">
            <BrandMark />
            <div className="space-y-2">
              <h1 className="font-display text-2xl text-zinc-100">{t.admin.dashboardTitle}</h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Sign in with your authorized Dish Barbershop Google account to manage customers, stamps, rewards, and appointments.
              </p>
            </div>

            {authUser && !isAuthorizedAdmin && (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-xs text-rose-200 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Unauthorized Account
                </div>
                <p>
                  Signed in as <span className="font-mono">{authUser.email}</span>, which is not authorized for this barber dashboard (authorized owner:{' '}
                  <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>).
                </p>
                <button
                  type="button"
                  onClick={() => signOutBarber()}
                  className="underline text-rose-100 font-medium"
                >
                  Sign out and switch account
                </button>
              </div>
            )}

            {authError && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={async () => {
                setAuthError(null);
                try {
                  await signInBarberWithGoogle();
                } catch (err) {
                  setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
                }
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center justify-center gap-2"
            >
              <UserCheck className="w-4 h-4" />
              {t.admin.signInGoogle}
            </button>

            <div className="pt-4 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
              <span>Want to explore with sample data first?</span>
              <button
                type="button"
                onClick={() => onToggleDemo(true)}
                className="text-[#DFC070] hover:underline font-medium"
              >
                Open Demo Mode
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const navItems: { key: AdminSection; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { key: 'overview', label: t.admin.overview, icon: LayoutDashboard },
    { key: 'customers', label: t.admin.customers, icon: Users, count: kpis.totalCustomers },
    { key: 'appointments', label: t.admin.appointments, icon: Calendar, count: kpis.pendingAppointments || undefined },
    { key: 'schedule', label: t.admin.weeklySchedule, icon: CalendarDays },
    { key: 'rewards', label: t.admin.rewards, icon: Gift, count: kpis.availableRewards || undefined },
    { key: 'inactive', label: t.admin.inactive, icon: Clock, count: kpis.inactiveCustomers || undefined },
    { key: 'availability', label: t.admin.availability, icon: SlidersHorizontal },
    { key: 'audit', label: t.admin.auditLog, icon: ClipboardList },
  ];

  const filteredAppointments = (bundle?.appointments || []).filter((a) =>
    apptFilter === 'all' ? true : a.status === apptFilter
  );

  const pendingCorrections = (bundle?.correctionRequests || []).filter((r) => r.status === 'pending');

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0E0E11] border-e border-zinc-800/80 shrink-0 sticky top-0 h-screen">
        <div className="p-5 border-b border-zinc-800/80">
          <button type="button" onClick={onBackHome} className="text-start">
            <BrandMark shopName={bundle?.settings.shopName} sinceYear={bundle?.settings.sinceYear} />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`w-full min-h-[42px] px-3.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-[#C6A255]/15 text-[#F4E3B2]'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#DFC070]' : 'text-zinc-500'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="font-mono text-xs tabular-nums text-zinc-400">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800/80 space-y-2.5">
          {isDemo ? (
            <>
              <div className="text-xs text-[#DFC070] font-medium">Demo Mode (Local Sandbox)</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    dataService.resetDemo();
                    loadData();
                    showToast('Demo dataset reset to original 10 customers.');
                  }}
                  className="min-h-[38px] px-2.5 rounded-lg bg-zinc-800 text-zinc-200 text-xs hover:bg-zinc-700 inline-flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => onToggleDemo(false)}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#C6A255] text-zinc-950 font-semibold text-xs hover:bg-[#DFC070]"
                >
                  Go Live
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-200 truncate">
                  {authUser?.displayName || 'Barber Admin'}
                </div>
                <div className="text-[11px] text-zinc-500 truncate font-mono">
                  {authUser?.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => signOutBarber()}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                title={t.admin.signOut}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#0A0A0B]/92 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
              aria-label="Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="truncate">
              <span className="text-xs text-zinc-500 hidden sm:inline">Dish Barbershop / </span>
              <span className="text-sm font-semibold text-zinc-100">
                {navItems.find((n) => n.key === section)?.label}
              </span>
              {isDemo && (
                <span className="ms-2 text-xs text-[#DFC070] font-mono">· Demo</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDemo && (
              <button
                type="button"
                onClick={() => onToggleDemo(false)}
                className="lg:hidden min-h-[38px] px-3 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-semibold whitespace-nowrap"
              >
                Go Live
              </button>
            )}
            <button
              type="button"
              onClick={() => setShopQrOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-[#16161A] border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-zinc-600 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#C6A255]" />
              <span className="hidden sm:inline">{t.admin.shopQr}</span>
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs hover:bg-[#DFC070] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4" />
              <span>{t.admin.scanQr}</span>
            </button>
            <button
              type="button"
              onClick={loadData}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/70"
              aria-label="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Mobile Horizontal Section Nav */}
        <div className="lg:hidden border-b border-zinc-800/80 px-4 py-2 overflow-x-auto flex gap-1.5 bg-[#0E0E11]">
          {navItems.map((item) => {
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#C6A255] text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {item.label}
                {item.count !== undefined ? ` (${item.count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Toast feedback */}
        {toast && (
          <div className="fixed bottom-5 end-5 z-50 bg-[#18181D] border border-[#C6A255]/50 text-zinc-100 text-xs sm:text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 max-w-sm">
            <CheckCircle2 className="w-4 h-4 text-[#DFC070] shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Optional Stamp Prompt after Marking an Appointment Completed (Never Automatic!) */}
        {completedStampPrompt && bundle && (
          <div className="mx-4 sm:mx-6 mt-5 bg-[#161410] border border-[#C6A255]/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-zinc-200">
              Appointment for <strong>{completedStampPrompt.customerName}</strong> was marked completed. Appointments never auto-stamp — confirm loyalty action manually?
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const cust = bundle.customers.find((c) => c.cardToken === completedStampPrompt.cardToken);
                  if (cust) await handleConfirmPaidHaircut(cust);
                  setCompletedStampPrompt(null);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs whitespace-nowrap"
              >
                Confirm Paid Cut (+1)
              </button>
              <button
                type="button"
                onClick={() => setCompletedStampPrompt(null)}
                className="min-h-[40px] px-3 rounded-xl text-zinc-400 text-xs hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {loadError && (
            <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 text-xs sm:text-sm text-rose-200 flex items-center justify-between gap-3">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={loadData}
                className="min-h-[36px] px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-semibold whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}
          {!bundle ? (
            <div className="py-20 text-center text-sm text-zinc-400">
              Loading Dish Barbershop dashboard...
            </div>
          ) : (
            <>
              {/* ======================= SECTION 1: OVERVIEW ======================= */}
              {section === 'overview' && (
                <div className="space-y-6">
                  {/* 8-KPI Grid */}
                  <section className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                    {[
                      { label: 'Total Customers', value: kpis.totalCustomers, target: 'customers' as AdminSection },
                      { label: "Today's Paid Cuts", value: kpis.todaysPaidHaircuts, target: 'customers' as AdminSection },
                      { label: 'Free Rewards Ready', value: kpis.availableRewards, target: 'rewards' as AdminSection, accent: true },
                      { label: "Today's Appointments", value: kpis.todaysAppointments, target: 'schedule' as AdminSection },
                      { label: 'Pending Requests', value: kpis.pendingAppointments, target: 'appointments' as AdminSection, warn: kpis.pendingAppointments > 0 },
                      { label: 'Confirmed Bookings', value: kpis.confirmedAppointments, target: 'appointments' as AdminSection },
                      { label: 'Available Slots Today', value: kpis.availableSlotsToday, target: 'schedule' as AdminSection },
                      { label: 'Inactive (15+ Days)', value: kpis.inactiveCustomers, target: 'inactive' as AdminSection },
                    ].map((kpi) => (
                      <button
                        key={kpi.label}
                        type="button"
                        onClick={() => setSection(kpi.target)}
                        className="bg-[#121215] border border-zinc-800/90 hover:border-zinc-700 rounded-2xl p-4 sm:p-5 text-start transition-colors"
                      >
                        <div className="text-xs text-zinc-400">{kpi.label}</div>
                        <div
                          className={`font-mono text-2xl sm:text-3xl font-semibold tabular-nums mt-2 ${
                            kpi.accent
                              ? 'text-[#F4E3B2]'
                              : kpi.warn
                              ? 'text-amber-400'
                              : 'text-white'
                          }`}
                        >
                          {kpi.value}
                        </div>
                      </button>
                    ))}
                  </section>

                  {/* Two-column Action Workspace: Pending Requests + Customers Close to Free Cut */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <section className="lg:col-span-7 bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="font-display text-lg text-zinc-100">
                          Pending Phone Confirmations
                        </h2>
                        <button
                          type="button"
                          onClick={() => setManualModalOpen(true)}
                          className="min-h-[38px] px-3 rounded-xl bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Manual Booking
                        </button>
                      </div>

                      {bundle.appointments.filter((a) => a.status === 'pending').length === 0 ? (
                        <p className="text-sm text-zinc-500 py-4">
                          No pending appointment requests right now.
                        </p>
                      ) : (
                        <ul className="divide-y divide-zinc-800/80">
                          {bundle.appointments
                            .filter((a) => a.status === 'pending')
                            .map((appt) => (
                              <li key={appt.appointmentId} className="py-4 first:pt-0 last:pb-0 space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <div className="text-sm font-semibold text-zinc-100">
                                      {appt.customerName}
                                    </div>
                                    <div className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
                                      {formatShortDate(appt.date)} · {appt.startTime}–{appt.endTime} ·{' '}
                                      {appt.serviceName || 'Haircut'}
                                    </div>
                                    <div className="text-xs text-zinc-400 font-mono mt-0.5">
                                      {appt.phoneNumber}
                                    </div>
                                  </div>
                                  <span className="text-xs font-medium text-amber-400 shrink-0">
                                    Pending
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <a
                                    href={`tel:${sanitizePhoneForTel(appt.phoneNumber)}`}
                                    className="min-h-[38px] px-3 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 inline-flex items-center gap-1.5"
                                  >
                                    <Phone className="w-3.5 h-3.5 text-[#C6A255]" />
                                    {t.admin.callCustomer}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateApptStatus(appt, 'confirmed')}
                                    className="min-h-[38px] px-3 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500 inline-flex items-center gap-1.5"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    {t.admin.confirmAppt}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateApptStatus(appt, 'rejected')}
                                    className="min-h-[38px] px-3 rounded-lg bg-rose-600/20 border border-rose-500/30 text-rose-300 text-xs font-medium hover:bg-rose-600/30"
                                  >
                                    {t.admin.rejectAppt}
                                  </button>
                                </div>
                              </li>
                            ))}
                        </ul>
                      )}
                    </section>

                    <div className="lg:col-span-5 space-y-6">
                      {/* Customers Close to Free Cut or Free Ready */}
                      <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
                        <h2 className="font-display text-lg text-zinc-100">
                          Loyalty Spotlight
                        </h2>
                        <ul className="divide-y divide-zinc-800/80">
                          {bundle.customers
                            .filter((c) => c.availableFreeHaircuts > 0 || c.currentStamps >= 4)
                            .slice(0, 6)
                            .map((c) => (
                              <li key={c.cardToken} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCustomerToken(c.cardToken)}
                                  className="text-start min-w-0"
                                >
                                  <div className="text-sm font-medium text-zinc-100 hover:text-[#F4E3B2] truncate">
                                    {c.fullName}
                                  </div>
                                  <div className="text-xs text-zinc-400 font-mono tabular-nums">
                                    {c.availableFreeHaircuts > 0
                                      ? `${c.availableFreeHaircuts} Free Haircut Ready`
                                      : `${c.currentStamps}/5 stamps (1 cut away)`}
                                  </div>
                                </button>
                                {c.availableFreeHaircuts > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => handleRedeemFreeHaircut(c)}
                                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 whitespace-nowrap"
                                  >
                                    Redeem
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmPaidHaircut(c)}
                                    className="min-h-[36px] px-3 rounded-lg bg-[#C6A255] text-zinc-950 text-xs font-semibold hover:bg-[#DFC070] whitespace-nowrap"
                                  >
                                    +1 Stamp
                                  </button>
                                )}
                              </li>
                            ))}
                        </ul>
                      </section>

                      {/* Profile Correction Requests */}
                      {pendingCorrections.length > 0 && (
                        <section className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-3">
                          <h3 className="font-display text-base text-zinc-100">
                            Profile Correction Requests ({pendingCorrections.length})
                          </h3>
                          <ul className="divide-y divide-zinc-800/80 text-xs">
                            {pendingCorrections.map((req) => (
                              <li key={req.requestId} className="py-3 first:pt-0 last:pb-0 space-y-2">
                                <div className="text-zinc-200 font-medium">
                                  {req.currentName} → {req.requestedName}
                                </div>
                                <div className="text-zinc-400 font-mono">
                                  Phone: {req.requestedPhone}
                                  {req.note ? ` · "${req.note}"` : ''}
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await dataService.resolveCorrectionRequest(isDemo, req, true);
                                      await loadData();
                                      showToast('Customer profile updated.');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                                  >
                                    Apply Change
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await dataService.resolveCorrectionRequest(isDemo, req, false);
                                      await loadData();
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </section>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ======================= SECTION 2: CUSTOMERS & STAMPS ======================= */}
              {section === 'customers' && (
                <div className="space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-zinc-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by customer name, phone, or ID..."
                        className="w-full min-h-[44px] ps-10 pe-4 rounded-xl bg-[#121215] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A255]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 p-1 bg-[#121215] border border-zinc-800 rounded-xl">
                        {(
                          [
                            ['all', 'All'],
                            ['close', '4/5 Stamps'],
                            ['reward', 'Free Ready'],
                            ['inactive', '15+ Days'],
                          ] as const
                        ).map(([fKey, fLabel]) => (
                          <button
                            key={fKey}
                            type="button"
                            onClick={() => setCustomerFilter(fKey)}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                              customerFilter === fKey
                                ? 'bg-[#C6A255] text-zinc-950 font-semibold'
                                : 'text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            {fLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* End-of-day Batch Confirmation Bar */}
                  {batchTokens.size > 0 && (
                    <div className="bg-[#161410] border border-[#C6A255]/45 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm text-[#F4E3B2] font-medium">
                        {batchTokens.size} customer{batchTokens.size > 1 ? 's' : ''} selected for end-of-day stamp confirmation
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={batchBusy}
                          onClick={handleBatchConfirm}
                          className="min-h-[40px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs hover:bg-[#DFC070]"
                        >
                          {batchBusy ? 'Confirming...' : `${t.admin.batchConfirm} (+1 Each)`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBatchTokens(new Set())}
                          className="min-h-[40px] px-3 text-xs text-zinc-400 hover:text-white"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Customers Data Table */}
                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl overflow-x-auto">
                    <table className="w-full min-w-[760px] text-start border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-800 text-xs text-zinc-500 bg-[#0E0E11]">
                          <th className="py-3 px-4 w-10">
                            <span className="sr-only">Select</span>
                          </th>
                          <th className="py-3 px-3 text-start font-medium">Customer</th>
                          <th className="py-3 px-3 text-start font-medium">Phone</th>
                          <th className="py-3 px-3 text-start font-medium">Stamps</th>
                          <th className="py-3 px-3 text-end font-medium">Paid</th>
                          <th className="py-3 px-3 text-start font-medium">Reward</th>
                          <th className="py-3 px-3 text-start font-medium">Last Cut</th>
                          <th className="py-3 px-4 text-end font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70 text-sm">
                        {filteredCustomers.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="p-8 text-center text-zinc-500">
                              No customers match this search or filter.
                            </td>
                          </tr>
                        ) : (
                          filteredCustomers.map((c) => {
                            const checked = batchTokens.has(c.cardToken);
                            return (
                              <tr key={c.cardToken} className="hover:bg-white/[0.02]">
                                <td className="py-3 px-4">
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${c.fullName}`}
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = new Set(batchTokens);
                                      if (e.target.checked) next.add(c.cardToken);
                                      else next.delete(c.cardToken);
                                      setBatchTokens(next);
                                    }}
                                    className="w-4 h-4 accent-[#C6A255] rounded cursor-pointer"
                                  />
                                </td>
                                <td className="py-3 px-3">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCustomerToken(c.cardToken)}
                                    className="text-start group"
                                  >
                                    <div className="font-medium text-zinc-100 group-hover:text-[#F4E3B2]">
                                      {c.fullName}
                                    </div>
                                    <div className="text-xs font-mono text-zinc-500 tabular-nums">
                                      {c.customerId}
                                    </div>
                                  </button>
                                </td>
                                <td className="py-3 px-3 font-mono text-xs text-zinc-300 tabular-nums">
                                  {c.phoneNumber}
                                </td>
                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-1">
                                    {[0, 1, 2, 3, 4].map((idx) => (
                                      <span
                                        key={idx}
                                        className={`w-2.5 h-2.5 rounded-full ${
                                          idx < c.currentStamps ? 'bg-[#C6A255]' : 'bg-zinc-800'
                                        }`}
                                      />
                                    ))}
                                    <span className="ms-1.5 font-mono text-xs text-zinc-300 tabular-nums">
                                      {c.currentStamps}/5
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-end font-mono text-zinc-200 tabular-nums">
                                  {c.totalPaidHaircuts}
                                </td>
                                <td className="py-3 px-3 text-xs">
                                  {c.availableFreeHaircuts > 0 ? (
                                    <span className="text-[#F4E3B2] font-semibold">
                                      {c.availableFreeHaircuts} Free Ready
                                    </span>
                                  ) : (
                                    <span className="text-zinc-500">
                                      {c.totalRewardsRedeemed > 0
                                        ? `${c.totalRewardsRedeemed} redeemed`
                                        : 'In progress'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-3 font-mono text-xs text-zinc-400 tabular-nums">
                                  {formatNumericDate(c.lastHaircutDate)}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmPaidHaircut(c)}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-[#C6A255] text-zinc-950 font-semibold text-xs hover:bg-[#DFC070] whitespace-nowrap"
                                    >
                                      +1 Cut
                                    </button>
                                    {c.availableFreeHaircuts > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRedeemFreeHaircut(c)}
                                        className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-500 whitespace-nowrap"
                                      >
                                        Redeem
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onOpenCustomerCard(c.cardToken)}
                                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-zinc-800 text-zinc-300 hover:text-white"
                                      title="Open customer digital card"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ======================= SECTION 3: REWARDS ======================= */}
              {section === 'rewards' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="bg-[#121215] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <h2 className="font-display text-lg text-zinc-100">
                      Available Free Haircuts ({bundle.rewards.filter((r) => r.status === 'available').length})
                    </h2>
                    {bundle.rewards.filter((r) => r.status === 'available').length === 0 ? (
                      <p className="text-sm text-zinc-500">No unredeemed rewards right now.</p>
                    ) : (
                      <ul className="divide-y divide-zinc-800/80">
                        {bundle.rewards
                          .filter((r) => r.status === 'available')
                          .map((r) => {
                            const cust = bundle.customers.find((c) => c.cardToken === r.cardToken);
                            return (
                              <li key={r.rewardId} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                                <div>
                                  <div className="text-sm font-semibold text-zinc-100">{r.customerName}</div>
                                  <div className="text-xs text-zinc-400 font-mono tabular-nums">
                                    {r.customerId} · Earned {formatNumericDate(r.earnedAt)}
                                  </div>
                                </div>
                                {cust && (
                                  <button
                                    type="button"
                                    onClick={() => handleRedeemFreeHaircut(cust, r)}
                                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-500 whitespace-nowrap"
                                  >
                                    Redeem Free Cut
                                  </button>
                                )}
                              </li>
                            );
                          })}
                      </ul>
                    )}
                  </section>

                  <section className="bg-[#121215] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <h2 className="font-display text-lg text-zinc-100">
                      Redeemed Reward History ({bundle.rewards.filter((r) => r.status === 'redeemed').length})
                    </h2>
                    {bundle.rewards.filter((r) => r.status === 'redeemed').length === 0 ? (
                      <p className="text-sm text-zinc-500">No rewards redeemed yet.</p>
                    ) : (
                      <ul className="divide-y divide-zinc-800/80">
                        {bundle.rewards
                          .filter((r) => r.status === 'redeemed')
                          .map((r) => (
                            <li key={r.rewardId} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-medium text-zinc-200">{r.customerName}</div>
                                <div className="text-xs text-zinc-400 font-mono tabular-nums">
                                  Earned {formatNumericDate(r.earnedAt)} · Redeemed {formatNumericDate(r.redeemedAt)}
                                </div>
                              </div>
                              <span className="text-xs text-emerald-400 font-medium">Redeemed</span>
                            </li>
                          ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {/* ======================= SECTION 4: APPOINTMENTS ======================= */}
              {section === 'appointments' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#121215] border border-zinc-800 rounded-xl overflow-x-auto">
                      {(
                        [
                          ['pending', 'Pending'],
                          ['confirmed', 'Confirmed'],
                          ['completed', 'Completed'],
                          ['cancelled', 'Cancelled'],
                          ['rejected', 'Rejected'],
                          ['all', 'All'],
                        ] as const
                      ).map(([stKey, stLabel]) => (
                        <button
                          key={stKey}
                          type="button"
                          onClick={() => setApptFilter(stKey)}
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                            apptFilter === stKey
                              ? 'bg-[#C6A255] text-zinc-950 font-semibold'
                              : 'text-zinc-400 hover:text-zinc-100'
                          }`}
                        >
                          {stLabel}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setManualModalOpen(true)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs hover:bg-[#DFC070] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      {t.admin.manualBooking}
                    </button>
                  </div>

                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl divide-y divide-zinc-800/80">
                    {filteredAppointments.length === 0 ? (
                      <div className="p-8 text-center text-sm text-zinc-500">
                        No appointments in this category.
                      </div>
                    ) : (
                      filteredAppointments.map((appt) => (
                        <div
                          key={appt.appointmentId}
                          className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="text-sm font-semibold text-zinc-100">
                                {appt.customerName}
                              </span>
                              <span className="text-xs text-zinc-500 font-mono">
                                {appt.bookingSource === 'manual' ? 'Manual / Phone' : 'Digital Card'}
                              </span>
                              <span
                                className={`text-xs font-semibold capitalize ${
                                  appt.status === 'pending'
                                    ? 'text-amber-400'
                                    : appt.status === 'confirmed'
                                    ? 'text-sky-400'
                                    : appt.status === 'completed'
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                · {appt.status}
                              </span>
                            </div>
                            <div className="text-xs text-zinc-300 font-mono tabular-nums">
                              {formatShortDate(appt.date)} · {appt.startTime}–{appt.endTime} ·{' '}
                              {appt.serviceName || 'Haircut'}
                            </div>
                            <div className="text-xs text-zinc-400 font-mono tabular-nums">
                              {appt.phoneNumber}
                              {appt.notes ? ` · ${appt.notes}` : ''}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <a
                              href={`tel:${sanitizePhoneForTel(appt.phoneNumber)}`}
                              className="min-h-[38px] px-3 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 inline-flex items-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5 text-[#C6A255]" />
                              Call
                            </a>
                            {appt.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApptStatus(appt, 'confirmed')}
                                  className="min-h-[38px] px-3 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApptStatus(appt, 'rejected')}
                                  className="min-h-[38px] px-3 rounded-lg bg-rose-600/20 border border-rose-500/30 text-rose-300 text-xs font-medium"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {appt.status === 'confirmed' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApptStatus(appt, 'completed')}
                                  className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApptStatus(appt, 'cancelled')}
                                  className="min-h-[38px] px-3 rounded-lg bg-rose-600/20 border border-rose-500/30 text-rose-300 text-xs font-medium"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ======================= SECTION 5: WEEKLY SCHEDULE ======================= */}
              {section === 'schedule' && (
                <WeeklySchedulePanel
                  availability={bundle.availability}
                  appointments={bundle.appointments}
                  slotLocks={bundle.slotLocks}
                  customers={bundle.customers}
                  onCreateManualBooking={async (input) => {
                    await dataService.createManualAppointment(isDemo, {
                      ...input,
                      durationMin: bundle.availability.appointmentDuration || 30,
                    });
                    await loadData();
                    showToast(`Manual appointment confirmed for ${input.customerName}.`);
                  }}
                  onBlockSlot={async (date, startTime, reason) => {
                    await dataService.blockSlot(
                      isDemo,
                      date,
                      startTime,
                      bundle.availability.appointmentDuration || 30,
                      reason
                    );
                    await loadData();
                    showToast(`Blocked slot ${date} at ${startTime}.`);
                  }}
                  onUnblockSlot={async (slotKey) => {
                    await dataService.unblockSlot(isDemo, slotKey);
                    await loadData();
                    showToast('Slot unblocked and open for booking.');
                  }}
                  onUpdateAppointmentStatus={handleUpdateApptStatus}
                />
              )}

              {/* ======================= SECTION 6: AVAILABILITY & SETTINGS ======================= */}
              {section === 'availability' && editAvail && editSettings && (
                <div className="space-y-6">
                  {/* Weekly Working Hours */}
                  <section className="bg-[#121215] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg text-zinc-100">
                          Weekly Working Schedule
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Configure working days, opening/closing hours, haircut duration, and daily break windows.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-zinc-400">Slot Duration:</label>
                        <select
                          value={editAvail.appointmentDuration}
                          onChange={(e) =>
                            setEditAvail({
                              ...editAvail,
                              appointmentDuration: Number(e.target.value),
                            })
                          }
                          className="h-10 rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-xs font-mono text-zinc-100"
                        >
                          {[15, 20, 30, 45, 60].map((m) => (
                            <option key={m} value={m}>
                              {m} min
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-800/80">
                      {ORDERED_WEEK_DAYS.map((dayKey: DayKey) => {
                        const dCfg = editAvail.days[dayKey];
                        const brk = dCfg.breaks?.[0] || { start: '13:00', end: '14:00' };
                        return (
                          <div
                            key={dayKey}
                            className="py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs"
                          >
                            <label className="md:col-span-3 flex items-center gap-2.5 font-medium text-zinc-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={dCfg.enabled}
                                onChange={(e) =>
                                  setEditAvail({
                                    ...editAvail,
                                    days: {
                                      ...editAvail.days,
                                      [dayKey]: { ...dCfg, enabled: e.target.checked },
                                    },
                                  })
                                }
                                className="w-4 h-4 accent-[#C6A255]"
                              />
                              <span>{DAY_LABELS[dayKey].full}</span>
                            </label>

                            {dCfg.enabled ? (
                              <>
                                <div className="md:col-span-4 flex items-center gap-2">
                                  <span className="text-zinc-500">Hours</span>
                                  <input
                                    type="time"
                                    value={dCfg.openingTime}
                                    onChange={(e) =>
                                      setEditAvail({
                                        ...editAvail,
                                        days: {
                                          ...editAvail.days,
                                          [dayKey]: { ...dCfg, openingTime: e.target.value },
                                        },
                                      })
                                    }
                                    className="h-9 rounded-lg bg-[#0A0A0B] border border-zinc-800 px-2 font-mono text-zinc-100"
                                  />
                                  <span className="text-zinc-500">–</span>
                                  <input
                                    type="time"
                                    value={dCfg.closingTime}
                                    onChange={(e) =>
                                      setEditAvail({
                                        ...editAvail,
                                        days: {
                                          ...editAvail.days,
                                          [dayKey]: { ...dCfg, closingTime: e.target.value },
                                        },
                                      })
                                    }
                                    className="h-9 rounded-lg bg-[#0A0A0B] border border-zinc-800 px-2 font-mono text-zinc-100"
                                  />
                                </div>

                                <div className="md:col-span-5 flex items-center gap-2">
                                  <span className="text-zinc-500">Break</span>
                                  <input
                                    type="time"
                                    value={brk.start}
                                    onChange={(e) =>
                                      setEditAvail({
                                        ...editAvail,
                                        days: {
                                          ...editAvail.days,
                                          [dayKey]: {
                                            ...dCfg,
                                            breaks: [{ start: e.target.value, end: brk.end }],
                                          },
                                        },
                                      })
                                    }
                                    className="h-9 rounded-lg bg-[#0A0A0B] border border-zinc-800 px-2 font-mono text-zinc-100"
                                  />
                                  <span className="text-zinc-500">–</span>
                                  <input
                                    type="time"
                                    value={brk.end}
                                    onChange={(e) =>
                                      setEditAvail({
                                        ...editAvail,
                                        days: {
                                          ...editAvail.days,
                                          [dayKey]: {
                                            ...dCfg,
                                            breaks: [{ start: brk.start, end: e.target.value }],
                                          },
                                        },
                                      })
                                    }
                                    className="h-9 rounded-lg bg-[#0A0A0B] border border-zinc-800 px-2 font-mono text-zinc-100"
                                  />
                                </div>
                              </>
                            ) : (
                              <div className="md:col-span-9 text-zinc-500">Closed</div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Individual Date Overrides (Block whole day or Open extra slot) */}
                    <div className="pt-4 border-t border-zinc-800 space-y-3">
                      <div className="text-xs font-semibold text-zinc-200">
                        Individual Date Overrides (Block Entire Day or Add Extra Slot)
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          type="date"
                          value={overrideDate}
                          onChange={(e) => setOverrideDate(e.target.value)}
                          className="h-10 rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-xs font-mono text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...(editAvail.dateOverrides || {}) };
                            next[overrideDate] = { closed: true, note: 'Closed whole day' };
                            setEditAvail({ ...editAvail, dateOverrides: next });
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl bg-rose-600/20 border border-rose-500/35 text-rose-300 text-xs font-medium hover:bg-rose-600/30"
                        >
                          Block Entire Day
                        </button>
                        <input
                          type="time"
                          value={overrideExtraTime}
                          onChange={(e) => setOverrideExtraTime(e.target.value)}
                          className="h-10 rounded-xl bg-[#0A0A0B] border border-zinc-800 px-2.5 text-xs font-mono text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...(editAvail.dateOverrides || {}) };
                            const existingOv = next[overrideDate] || {};
                            const extras = new Set(existingOv.extraSlots || []);
                            extras.add(overrideExtraTime);
                            next[overrideDate] = {
                              ...existingOv,
                              closed: false,
                              extraSlots: Array.from(extras).sort(),
                            };
                            setEditAvail({ ...editAvail, dateOverrides: next });
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600/20 border border-emerald-500/35 text-emerald-300 text-xs font-medium hover:bg-emerald-600/30"
                        >
                          Open Extra Slot
                        </button>
                      </div>

                      {Object.keys(editAvail.dateOverrides || {}).length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {Object.entries(editAvail.dateOverrides).map(([dKey, ov]) => (
                            <div
                              key={dKey}
                              className="flex items-center justify-between gap-3 text-xs bg-[#0A0A0B] border border-zinc-800 rounded-xl px-3.5 py-2"
                            >
                              <span className="font-mono text-zinc-200">
                                {dKey} ·{' '}
                                {ov.closed
                                  ? 'Whole day blocked'
                                  : `Extra slots: ${(ov.extraSlots || []).join(', ')}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = { ...editAvail.dateOverrides };
                                  delete next[dKey];
                                  setEditAvail({ ...editAvail, dateOverrides: next });
                                }}
                                className="text-zinc-400 hover:text-rose-400"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={async () => {
                        setSavingSettings(true);
                        try {
                          await dataService.saveWeeklyAvailability(isDemo, editAvail);
                          await loadData();
                          showToast('Weekly availability schedule saved.');
                        } finally {
                          setSavingSettings(false);
                        }
                      }}
                      className="min-h-[46px] px-5 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070]"
                    >
                      {savingSettings ? 'Saving...' : 'Save Weekly Schedule'}
                    </button>
                  </section>

                  {/* Shop Profile Settings */}
                  <section className="bg-[#121215] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Settings className="w-4 h-4 text-[#C6A255]" />
                      <h2 className="font-display text-lg text-zinc-100">Dish Barbershop Settings</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div className="space-y-1.5">
                        <label className="text-xs text-zinc-400">Shop Name</label>
                        <input
                          type="text"
                          value={editSettings.shopName}
                          onChange={(e) => setEditSettings({ ...editSettings, shopName: e.target.value })}
                          className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-zinc-100"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs text-zinc-400">Phone Number</label>
                        <input
                          type="tel"
                          value={editSettings.shopPhone}
                          onChange={(e) => setEditSettings({ ...editSettings, shopPhone: e.target.value })}
                          className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 font-mono text-zinc-100"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs text-zinc-400">Instagram Handle</label>
                        <input
                          type="text"
                          value={editSettings.shopInstagram}
                          onChange={(e) => setEditSettings({ ...editSettings, shopInstagram: e.target.value })}
                          className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 font-mono text-zinc-100"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs text-zinc-400">Shop Address</label>
                        <input
                          type="text"
                          value={editSettings.shopAddress}
                          onChange={(e) => setEditSettings({ ...editSettings, shopAddress: e.target.value })}
                          className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-zinc-100"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={async () => {
                        setSavingSettings(true);
                        try {
                          await dataService.saveSettings(isDemo, editSettings);
                          await loadData();
                          showToast('Shop settings saved.');
                        } finally {
                          setSavingSettings(false);
                        }
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-zinc-800 text-zinc-100 font-semibold text-sm hover:bg-zinc-700"
                    >
                      Save Shop Info
                    </button>
                  </section>
                </div>
              )}

              {/* ======================= SECTION 7: INACTIVE CUSTOMERS (15+ DAYS) ======================= */}
              {section === 'inactive' && (
                <section className="bg-[#121215] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-lg text-zinc-100">
                      Inactive Customers (More Than 15 Days)
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      Manual outreach shortcuts open your phone dialer or WhatsApp app directly — no paid messaging APIs required.
                    </p>
                  </div>

                  {inactiveCustomersList.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-4">
                      All active customers have visited within the past 15 days.
                    </p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/80">
                      {inactiveCustomersList.map(({ customer: c, days }) => (
                        <li
                          key={c.cardToken}
                          className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <div className="text-sm font-semibold text-zinc-100">
                              {c.fullName}{' '}
                              <span className="font-mono text-xs text-amber-400 font-normal tabular-nums">
                                · {days} days ago
                              </span>
                            </div>
                            <div className="text-xs text-zinc-400 font-mono tabular-nums">
                              Last haircut: {formatNumericDate(c.lastHaircutDate)} · {c.phoneNumber} ·{' '}
                              {c.currentStamps}/5 stamps
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`tel:${sanitizePhoneForTel(c.phoneNumber)}`}
                              className="min-h-[38px] px-3 rounded-lg bg-zinc-800 text-zinc-100 text-xs font-medium hover:bg-zinc-700 inline-flex items-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5 text-[#C6A255]" />
                              Call
                            </a>
                            <a
                              href={formatWhatsAppUrl(
                                c.phoneNumber,
                                `Salam ${c.fullName}, it's Dish Barbershop! It's been ${days} days since your last cut. Book anytime from your digital card.`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="min-h-[38px] px-3 rounded-lg bg-emerald-600/20 border border-emerald-500/35 text-emerald-300 text-xs font-medium hover:bg-emerald-600/30 inline-flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp App
                            </a>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {/* ======================= SECTION 8: IMMUTABLE AUDIT LOG ======================= */}
              {section === 'audit' && (
                <section className="bg-[#121215] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-lg text-zinc-100">Administrative Audit Log</h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      Append-only record of stamp confirmations, mistake corrections, reward redemptions, and appointment actions.
                    </p>
                  </div>
                  {bundle.auditLogs.length === 0 ? (
                    <p className="text-sm text-zinc-500">No audit entries recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/80 text-xs">
                      {bundle.auditLogs.map((log) => (
                        <li key={log.logId} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-sm text-zinc-100">{log.summary}</div>
                            <div className="text-zinc-500 font-mono">
                              {log.action} · {log.actorEmail} · Target: {log.targetId}
                            </div>
                          </div>
                          <span className="font-mono text-zinc-500 tabular-nums shrink-0">
                            {formatNumericDate(log.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* Standalone Manual Appointment Modal */}
      {manualModalOpen && bundle && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg text-zinc-100">Create Manual Appointment</h3>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setManError(null);
                if (!manTime) {
                  setManError('Please select an available time slot.');
                  return;
                }
                try {
                  const linked = bundle.customers.find((c) => c.cardToken === manCustomerToken) || null;
                  await dataService.createManualAppointment(isDemo, {
                    date: manDate,
                    startTime: manTime,
                    durationMin: bundle.availability.appointmentDuration || 30,
                    customerName: manName,
                    phoneNumber: manPhone,
                    serviceName: manService,
                    notes: manNotes,
                    linkedCustomer: linked,
                  });
                  setManualModalOpen(false);
                  setManName('');
                  setManPhone('');
                  setManNotes('');
                  setManTime('');
                  await loadData();
                  showToast('Manual appointment created and slot reserved.');
                } catch (err) {
                  setManError(err instanceof Error ? err.message : 'Unable to save booking.');
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Date</label>
                  <input
                    type="date"
                    min={today}
                    value={manDate}
                    onChange={(e) => {
                      setManDate(e.target.value);
                      setManTime('');
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-xs font-mono text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Available Slot</label>
                  <select
                    required
                    value={manTime}
                    onChange={(e) => setManTime(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-xs font-mono text-zinc-100"
                  >
                    <option value="">Select time...</option>
                    {manualAvailableSlots.map((s) => (
                      <option key={s.slotKey} value={s.startTime}>
                        {s.startTime} – {s.endTime}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Registered Customer (Optional — leave blank for walk-in/phone)
                </label>
                <select
                  value={manCustomerToken}
                  onChange={(e) => {
                    setManCustomerToken(e.target.value);
                    const found = bundle.customers.find((c) => c.cardToken === e.target.value);
                    if (found) {
                      setManName(found.fullName);
                      setManPhone(found.phoneNumber);
                    }
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-xs text-zinc-100"
                >
                  <option value="">Non-registered walk-in / phone caller</option>
                  {bundle.customers.map((c) => (
                    <option key={c.cardToken} value={c.cardToken}>
                      {c.fullName} ({c.customerId})
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                value={manName}
                onChange={(e) => setManName(e.target.value)}
                placeholder="Customer full name"
                className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100"
              />
              <input
                type="tel"
                required
                value={manPhone}
                onChange={(e) => setManPhone(e.target.value)}
                placeholder="Phone number"
                className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm font-mono text-zinc-100"
              />
              <select
                value={manService}
                onChange={(e) => setManService(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-sm text-zinc-100"
              >
                {DISH_DEFAULT_SERVICES.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name} ({s.priceLabel})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={manNotes}
                onChange={(e) => setManNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100"
              />

              {manError && <p className="text-xs text-rose-400">{manError}</p>}

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070]"
              >
                Create & Confirm Appointment
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Shop Permanent QR Modal */}
      {bundle && (
        <ShopQrModal
          open={shopQrOpen}
          onClose={() => setShopQrOpen(false)}
          settings={bundle.settings}
          registerUrl={registerUrl}
        />
      )}

      {/* Customer QR Scanner Modal */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />

      {/* Customer Detail Drawer */}
      {bundle && (
        <CustomerDetailDrawer
          customer={selectedCustomer}
          visits={bundle.visits}
          rewards={bundle.rewards}
          appointments={bundle.appointments}
          onClose={() => setSelectedCustomerToken(null)}
          onOpenCard={onOpenCustomerCard}
          onConfirmPaidHaircut={handleConfirmPaidHaircut}
          onRedeemFreeHaircut={handleRedeemFreeHaircut}
          onVoidVisit={handleVoidVisit}
          onUpdateProfile={async (cust, name, phone) => {
            await dataService.updateCustomerProfile(isDemo, cust, name, phone);
            await loadData();
            showToast(`Profile updated for ${name}.`);
          }}
          onSyncWallet={!isDemo ? handleSyncCustomerWallet : undefined}
        />
      )}
    </div>
  );
};
