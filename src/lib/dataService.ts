import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Appointment,
  AuditLog,
  CorrectionRequest,
  Customer,
  CustomerNotification,
  DEFAULT_SHOP_SETTINGS,
  DEFAULT_WEEKLY_AVAILABILITY,
  Reward,
  ShopSettings,
  SlotLock,
  VALIDATION,
  Visit,
  WeeklyAvailability,
} from '../types';
import { loadDemoStore, resetDemoStore, saveDemoStore } from './demoData';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  extractTunisian8Digits,
  formatTunisianPhone,
  generateCustomerId,
  generateDocId,
  generateSecureCardToken,
  getTunisToday,
  isSlotInPast,
  makeSlotKey,
  minutesToTime,
  normalizePhoneKey,
  timeToMinutes,
} from './schedule';

export const DUPLICATE_PHONE_ERROR =
  'This phone number is already registered. Open your existing card link or ask your barber. / الرقم هذا مسجّل قبل! افتح كارطتك القديمة ولا اطلب رابط كارطتك من الحجّام.';

export const DUPLICATE_PHONE_ADMIN_ERROR =
  'This phone number is already registered to another customer. / الرقم هذا مسجّل عند حريف آخر.';

function isValidNormalizedPhoneKey(key: string): boolean {
  return /^[0-9]{6,20}$/.test(key);
}

async function syncMissingPhoneRegistry(customers: Customer[]): Promise<void> {
  if (customers.length === 0) return;
  try {
    const existingSnap = await getDocs(query(collection(db, 'phoneRegistry'), limit(500)));
    const registeredKeys = new Set(existingSnap.docs.map((d) => d.id));
    const missingKeys = new Set<string>();
    for (const c of customers) {
      const key = c.phoneKey && isValidNormalizedPhoneKey(c.phoneKey)
        ? c.phoneKey
        : normalizePhoneKey(c.phoneNumber);
      if (isValidNormalizedPhoneKey(key) && !registeredKeys.has(key)) {
        missingKeys.add(key);
      }
    }
    if (missingKeys.size === 0) return;
    const keysToWrite = Array.from(missingKeys).slice(0, 400);
    const batch = writeBatch(db);
    for (const key of keysToWrite) {
      batch.set(doc(db, 'phoneRegistry', key), {
        phoneKey: key,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Non-blocking background sync for legacy customer records
  }
}

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeCustomer(data: Record<string, unknown>): Customer {
  return {
    customerId: String(data.customerId || ''),
    cardToken: String(data.cardToken || ''),
    fullName: String(data.fullName || ''),
    phoneNumber: String(data.phoneNumber || ''),
    phoneKey: data.phoneKey ? String(data.phoneKey) : null,
    createdAt: tsToIso(data.createdAt),
    totalPaidHaircuts: Number(data.totalPaidHaircuts || 0),
    currentStamps: Number(data.currentStamps || 0),
    availableFreeHaircuts: Number(data.availableFreeHaircuts || 0),
    totalRewardsEarned: Number(data.totalRewardsEarned || 0),
    totalRewardsRedeemed: Number(data.totalRewardsRedeemed || 0),
    lastHaircutDate: data.lastHaircutDate ? String(data.lastHaircutDate) : null,
    nextAppointmentDate: data.nextAppointmentDate ? String(data.nextAppointmentDate) : null,
    nextAppointmentTime: data.nextAppointmentTime ? String(data.nextAppointmentTime) : null,
    nextAppointmentStatus: (data.nextAppointmentStatus as Customer['nextAppointmentStatus']) || null,
  };
}

function normalizeVisit(data: Record<string, unknown>): Visit {
  return {
    visitId: String(data.visitId || ''),
    customerId: String(data.customerId || ''),
    cardToken: String(data.cardToken || ''),
    customerName: String(data.customerName || ''),
    visitType: (data.visitType as Visit['visitType']) || 'paid_haircut',
    stampEarned: Number(data.stampEarned || 0),
    priceTnd: data.priceTnd !== undefined && data.priceTnd !== null ? Number(data.priceTnd) : null,
    serviceName: data.serviceName ? String(data.serviceName) : null,
    visitDate: String(data.visitDate || ''),
    confirmedBy: String(data.confirmedBy || ''),
    voided: Boolean(data.voided),
    voidReason: data.voidReason ? String(data.voidReason) : null,
    createdAt: tsToIso(data.createdAt),
  };
}

function normalizeReward(data: Record<string, unknown>): Reward {
  return {
    rewardId: String(data.rewardId || ''),
    customerId: String(data.customerId || ''),
    cardToken: String(data.cardToken || ''),
    customerName: String(data.customerName || ''),
    status: (data.status as Reward['status']) || 'available',
    earnedAt: String(data.earnedAt || ''),
    redeemedAt: data.redeemedAt ? String(data.redeemedAt) : null,
    createdAt: tsToIso(data.createdAt),
  };
}

function normalizeAppointment(data: Record<string, unknown>): Appointment {
  return {
    appointmentId: String(data.appointmentId || ''),
    slotKey: String(data.slotKey || ''),
    customerId: data.customerId ? String(data.customerId) : null,
    cardToken: data.cardToken ? String(data.cardToken) : null,
    customerName: String(data.customerName || ''),
    phoneNumber: String(data.phoneNumber || ''),
    serviceName: data.serviceName ? String(data.serviceName) : null,
    date: String(data.date || ''),
    startTime: String(data.startTime || ''),
    endTime: String(data.endTime || ''),
    status: (data.status as Appointment['status']) || 'pending',
    bookingSource: (data.bookingSource as Appointment['bookingSource']) || 'customer',
    notes: data.notes ? String(data.notes) : null,
    createdAt: tsToIso(data.createdAt),
    confirmedAt: data.confirmedAt ? String(data.confirmedAt) : null,
    cancelledAt: data.cancelledAt ? String(data.cancelledAt) : null,
    completedAt: data.completedAt ? String(data.completedAt) : null,
  };
}

function normalizeSlotLock(data: Record<string, unknown>): SlotLock {
  return {
    slotKey: String(data.slotKey || ''),
    date: String(data.date || ''),
    startTime: String(data.startTime || ''),
    endTime: String(data.endTime || ''),
    status: (data.status as SlotLock['status']) || 'pending',
    appointmentId: data.appointmentId ? String(data.appointmentId) : null,
    blockReason: data.blockReason ? String(data.blockReason) : null,
    createdAt: tsToIso(data.createdAt),
  };
}

function normalizeNotification(data: Record<string, unknown>): CustomerNotification {
  return {
    notificationId: String(data.notificationId || ''),
    cardToken: String(data.cardToken || ''),
    type: (data.type as CustomerNotification['type']) || 'stamp_confirmed',
    message: String(data.message || ''),
    createdAt: tsToIso(data.createdAt),
    read: Boolean(data.read),
  };
}

function normalizeCorrection(data: Record<string, unknown>): CorrectionRequest {
  return {
    requestId: String(data.requestId || ''),
    cardToken: String(data.cardToken || ''),
    customerId: String(data.customerId || ''),
    currentName: String(data.currentName || ''),
    requestedName: String(data.requestedName || ''),
    requestedPhone: String(data.requestedPhone || ''),
    note: data.note ? String(data.note) : null,
    status: (data.status as CorrectionRequest['status']) || 'pending',
    createdAt: tsToIso(data.createdAt),
  };
}

function normalizeAudit(data: Record<string, unknown>): AuditLog {
  return {
    logId: String(data.logId || ''),
    action: String(data.action || ''),
    actorEmail: String(data.actorEmail || ''),
    targetId: String(data.targetId || ''),
    summary: String(data.summary || ''),
    createdAt: tsToIso(data.createdAt),
  };
}

function sanitizeText(input: string, maxLen: number): string {
  return input.trim().slice(0, maxLen);
}

export interface CustomerCardBundle {
  customer: Customer;
  visits: Visit[];
  rewards: Reward[];
  appointments: Appointment[];
  notifications: CustomerNotification[];
  settings: ShopSettings;
  availability: WeeklyAvailability;
}

export interface AdminDashboardBundle {
  settings: ShopSettings;
  availability: WeeklyAvailability;
  customers: Customer[];
  visits: Visit[];
  rewards: Reward[];
  appointments: Appointment[];
  slotLocks: SlotLock[];
  correctionRequests: CorrectionRequest[];
  auditLogs: AuditLog[];
}

export const dataService = {
  // =========================================================================
  // Settings & Weekly Availability
  // =========================================================================
  async getSettings(isDemo: boolean): Promise<{ settings: ShopSettings; availability: WeeklyAvailability }> {
    if (isDemo) {
      const store = loadDemoStore();
      return { settings: store.settings, availability: store.availability };
    }
    try {
      const [shopSnap, availSnap] = await Promise.all([
        getDoc(doc(db, 'settings', 'shop')),
        getDoc(doc(db, 'settings', 'weeklyAvailability')),
      ]);
      const settings = shopSnap.exists()
        ? { ...DEFAULT_SHOP_SETTINGS, ...(shopSnap.data() as Partial<ShopSettings>) }
        : DEFAULT_SHOP_SETTINGS;
      const availability = availSnap.exists()
        ? {
            ...DEFAULT_WEEKLY_AVAILABILITY,
            ...(availSnap.data() as Partial<WeeklyAvailability>),
          }
        : DEFAULT_WEEKLY_AVAILABILITY;
      return { settings, availability };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'settings');
    }
  },

  async saveSettings(isDemo: boolean, settings: ShopSettings): Promise<void> {
    const clean: ShopSettings = {
      shopName: sanitizeText(settings.shopName, 80) || DEFAULT_SHOP_SETTINGS.shopName,
      sinceYear: sanitizeText(settings.sinceYear || 'SINCE 1983', 16),
      shopLogo: sanitizeText(settings.shopLogo || DEFAULT_SHOP_SETTINGS.shopLogo, 300),
      shopAddress: sanitizeText(settings.shopAddress || '', 160),
      shopPhone: sanitizeText(settings.shopPhone, 30) || DEFAULT_SHOP_SETTINGS.shopPhone,
      shopInstagram: sanitizeText(settings.shopInstagram || '', 60),
      timezone: sanitizeText(settings.timezone || 'Africa/Tunis', 60),
      currency: sanitizeText(settings.currency || 'TND', 10),
      stampsRequired: Math.max(1, Math.min(20, Math.floor(Number(settings.stampsRequired) || 5))),
      bookingNotice: sanitizeText(settings.bookingNotice || '', 300),
    };

    if (isDemo) {
      const store = loadDemoStore();
      store.settings = { ...clean, updatedAt: new Date().toISOString() };
      store.auditLogs.unshift({
        logId: generateDocId('log'),
        action: 'SETTINGS_UPDATED',
        actorEmail: 'demo@dishbarbershop.tn',
        targetId: 'shop',
        summary: `Updated shop profile (${clean.shopName})`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      const logId = generateDocId('log');
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'shop'), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: 'SETTINGS_UPDATED',
        actorEmail: auth.currentUser?.email || 'barber-admin',
        targetId: 'shop',
        summary: `Updated shop profile (${clean.shopName})`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/shop');
    }
  },

  async saveWeeklyAvailability(isDemo: boolean, availability: WeeklyAvailability): Promise<void> {
    const clean: WeeklyAvailability = {
      appointmentDuration: Math.max(10, Math.min(180, Math.floor(Number(availability.appointmentDuration) || 30))),
      days: availability.days,
      dateOverrides: availability.dateOverrides || {},
    };

    if (isDemo) {
      const store = loadDemoStore();
      store.availability = { ...clean, updatedAt: new Date().toISOString() };
      store.auditLogs.unshift({
        logId: generateDocId('log'),
        action: 'AVAILABILITY_UPDATED',
        actorEmail: 'demo@dishbarbershop.tn',
        targetId: 'weeklyAvailability',
        summary: `Updated weekly schedule (${clean.appointmentDuration} min slots)`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      const logId = generateDocId('log');
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'weeklyAvailability'), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: 'AVAILABILITY_UPDATED',
        actorEmail: auth.currentUser?.email || 'barber-admin',
        targetId: 'weeklyAvailability',
        summary: `Updated weekly schedule (${clean.appointmentDuration} min slots)`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/weeklyAvailability');
    }
  },

  // =========================================================================
  // Customer Registration & Digital Card Loading
  // =========================================================================
  async registerCustomer(
    isDemo: boolean,
    fullNameRaw: string,
    phoneRaw: string
  ): Promise<Customer> {
    const fullName = sanitizeText(fullNameRaw, VALIDATION.FULL_NAME_MAX);
    const local8 = extractTunisian8Digits(phoneRaw);

    if (fullName.length < VALIDATION.FULL_NAME_MIN) {
      throw new Error('Please enter your full name / اكتب اسمك ولقبك.');
    }
    if (!local8) {
      throw new Error(
        'Phone number must be exactly 8 digits (e.g. 50 123 456). / رقم التليفون لازم يكون 8 أرقام (مثال: 50 123 456).'
      );
    }

    const phoneNumber = formatTunisianPhone(local8);
    const phoneKey = `216${local8}`;

    const cardToken = generateSecureCardToken();
    const customerId = generateCustomerId();
    const nowIso = new Date().toISOString();

    const newCustomer: Customer = {
      customerId,
      cardToken,
      fullName,
      phoneNumber,
      phoneKey,
      createdAt: nowIso,
      totalPaidHaircuts: 0,
      currentStamps: 0,
      availableFreeHaircuts: 0,
      totalRewardsEarned: 0,
      totalRewardsRedeemed: 0,
      lastHaircutDate: null,
      nextAppointmentDate: null,
      nextAppointmentTime: null,
      nextAppointmentStatus: null,
    };

    if (isDemo) {
      const store = loadDemoStore();
      if (store.customers.some((c) => normalizePhoneKey(c.phoneNumber) === phoneKey)) {
        throw new Error(DUPLICATE_PHONE_ERROR);
      }
      store.customers.unshift(newCustomer);
      saveDemoStore(store);
      return newCustomer;
    }

    try {
      await runTransaction(db, async (tx) => {
        const phoneRef = doc(db, 'phoneRegistry', phoneKey);
        const phoneSnap = await tx.get(phoneRef);
        if (phoneSnap.exists()) {
          throw new Error(DUPLICATE_PHONE_ERROR);
        }

        tx.set(phoneRef, {
          phoneKey,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'customers', cardToken), {
          customerId,
          cardToken,
          fullName,
          phoneNumber,
          phoneKey,
          createdAt: serverTimestamp(),
          totalPaidHaircuts: 0,
          currentStamps: 0,
          availableFreeHaircuts: 0,
          totalRewardsEarned: 0,
          totalRewardsRedeemed: 0,
          lastHaircutDate: null,
          nextAppointmentDate: null,
          nextAppointmentTime: null,
          nextAppointmentStatus: null,
        });
      });
      return newCustomer;
    } catch (error) {
      if (error instanceof Error && error.message === DUPLICATE_PHONE_ERROR) {
        throw error;
      }
      // Handle concurrent race where another request claimed the phone number first
      try {
        const existingPhone = await getDoc(doc(db, 'phoneRegistry', phoneKey));
        if (existingPhone.exists()) {
          throw new Error(DUPLICATE_PHONE_ERROR);
        }
      } catch (checkErr) {
        if (checkErr instanceof Error && checkErr.message === DUPLICATE_PHONE_ERROR) {
          throw checkErr;
        }
      }
      handleFirestoreError(error, OperationType.CREATE, `customers/${cardToken}`);
    }
  },

  async getCustomerCardBundle(isDemo: boolean, cardToken: string): Promise<CustomerCardBundle | null> {
    if (isDemo) {
      const store = loadDemoStore();
      const customer = store.customers.find((c) => c.cardToken === cardToken);
      if (!customer) return null;
      return {
        customer,
        visits: store.visits.filter((v) => v.cardToken === cardToken).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        rewards: store.rewards.filter((r) => r.cardToken === cardToken).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        appointments: store.appointments
          .filter((a) => a.cardToken === cardToken)
          .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)),
        notifications: store.notifications
          .filter((n) => n.cardToken === cardToken)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        settings: store.settings,
        availability: store.availability,
      };
    }

    try {
      const custSnap = await getDoc(doc(db, 'customers', cardToken));
      if (!custSnap.exists()) return null;

      const [{ settings, availability }, visitsSnap, rewardsSnap, apptsSnap, notifsSnap] = await Promise.all([
        this.getSettings(false),
        getDocs(query(collection(db, 'customers', cardToken, 'visits'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'customers', cardToken, 'rewards'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'customers', cardToken, 'appointments'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'customers', cardToken, 'notifications'), orderBy('createdAt', 'desc'), limit(40))),
      ]);

      return {
        customer: normalizeCustomer(custSnap.data()),
        visits: visitsSnap.docs.map((d) => normalizeVisit(d.data())),
        rewards: rewardsSnap.docs.map((d) => normalizeReward(d.data())),
        appointments: apptsSnap.docs
          .map((d) => normalizeAppointment(d.data()))
          .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)),
        notifications: notifsSnap.docs.map((d) => normalizeNotification(d.data())),
        settings,
        availability,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `customers/${cardToken}`);
    }
  },

  async getSlotLocksForDate(isDemo: boolean, date: string): Promise<SlotLock[]> {
    if (isDemo) {
      const store = loadDemoStore();
      return store.slotLocks.filter((l) => l.date === date);
    }
    try {
      const q = query(collection(db, 'slotLocks'), where('date', '==', date), limit(80));
      const snap = await getDocs(q);
      return snap.docs.map((d) => normalizeSlotLock(d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'slotLocks');
    }
  },

  async markNotificationsRead(isDemo: boolean, cardToken: string, notificationIds: string[]): Promise<void> {
    if (notificationIds.length === 0) return;
    if (isDemo) {
      const store = loadDemoStore();
      const setIds = new Set(notificationIds);
      store.notifications = store.notifications.map((n) =>
        n.cardToken === cardToken && setIds.has(n.notificationId) ? { ...n, read: true } : n
      );
      saveDemoStore(store);
      return;
    }

    try {
      const batch = writeBatch(db);
      for (const nid of notificationIds.slice(0, 25)) {
        batch.update(doc(db, 'customers', cardToken, 'notifications', nid), { read: true });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `customers/${cardToken}/notifications`);
    }
  },

  async submitCorrectionRequest(
    isDemo: boolean,
    customer: Customer,
    requestedNameRaw: string,
    requestedPhoneRaw: string,
    noteRaw: string
  ): Promise<void> {
    const requestedName = sanitizeText(requestedNameRaw, VALIDATION.FULL_NAME_MAX);
    const requestedPhone = sanitizeText(requestedPhoneRaw, VALIDATION.PHONE_MAX);
    const note = sanitizeText(noteRaw, VALIDATION.NOTE_MAX) || null;
    if (requestedName.length < VALIDATION.FULL_NAME_MIN || requestedPhone.length < VALIDATION.PHONE_MIN) {
      throw new Error('Please provide a valid name and phone number.');
    }

    const requestId = generateDocId('corr');
    if (isDemo) {
      const store = loadDemoStore();
      store.correctionRequests.unshift({
        requestId,
        cardToken: customer.cardToken,
        customerId: customer.customerId,
        currentName: customer.fullName,
        requestedName,
        requestedPhone,
        note,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      await setDoc(doc(db, 'correctionRequests', requestId), {
        requestId,
        cardToken: customer.cardToken,
        customerId: customer.customerId,
        currentName: customer.fullName,
        requestedName,
        requestedPhone,
        note,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `correctionRequests/${requestId}`);
    }
  },

  // =========================================================================
  // Customer Appointment Booking (Atomic Slot Reservation Transaction)
  // =========================================================================
  async bookCustomerAppointment(
    isDemo: boolean,
    customer: Customer,
    date: string,
    startTime: string,
    durationMin: number,
    serviceName: string
  ): Promise<Appointment> {
    if (isSlotInPast(date, startTime)) {
      throw new Error('Cannot book an appointment in the past.');
    }

    const slotKey = makeSlotKey(date, startTime);
    const endTime = minutesToTime(timeToMinutes(startTime) + durationMin);
    const appointmentId = generateDocId('appt');
    const notifId = generateDocId('notif');
    const cleanService = sanitizeText(serviceName || 'Haircut', 80);
    const nowIso = new Date().toISOString();

    const appointment: Appointment = {
      appointmentId,
      slotKey,
      customerId: customer.customerId,
      cardToken: customer.cardToken,
      customerName: customer.fullName,
      phoneNumber: customer.phoneNumber,
      serviceName: cleanService,
      date,
      startTime,
      endTime,
      status: 'pending',
      bookingSource: 'customer',
      notes: null,
      createdAt: nowIso,
      confirmedAt: null,
      cancelledAt: null,
      completedAt: null,
    };

    if (isDemo) {
      const store = loadDemoStore();
      if (store.slotLocks.some((l) => l.slotKey === slotKey)) {
        throw new Error('This slot was just reserved by someone else. Please pick another time.');
      }
      store.slotLocks.push({
        slotKey,
        date,
        startTime,
        endTime,
        status: 'pending',
        appointmentId,
        blockReason: null,
        createdAt: nowIso,
      });
      store.appointments.unshift(appointment);
      store.notifications.unshift({
        notificationId: notifId,
        cardToken: customer.cardToken,
        type: 'appointment_submitted',
        message: `Appointment request for ${date} at ${startTime} submitted. Waiting for barber phone confirmation.`,
        createdAt: nowIso,
        read: false,
      });
      const idx = store.customers.findIndex((c) => c.cardToken === customer.cardToken);
      if (idx >= 0) {
        store.customers[idx] = {
          ...store.customers[idx],
          nextAppointmentDate: date,
          nextAppointmentTime: startTime,
          nextAppointmentStatus: 'pending',
        };
      }
      saveDemoStore(store);
      return appointment;
    }

    try {
      await runTransaction(db, async (tx) => {
        const lockRef = doc(db, 'slotLocks', slotKey);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists()) {
          throw new Error('This time slot is no longer available. Please choose another slot.');
        }

        const apptPayload = {
          appointmentId,
          slotKey,
          customerId: customer.customerId,
          cardToken: customer.cardToken,
          customerName: customer.fullName,
          phoneNumber: customer.phoneNumber,
          serviceName: cleanService,
          date,
          startTime,
          endTime,
          status: 'pending',
          bookingSource: 'customer',
          notes: null,
          createdAt: serverTimestamp(),
          confirmedAt: null,
          cancelledAt: null,
          completedAt: null,
        };

        tx.set(lockRef, {
          slotKey,
          date,
          startTime,
          endTime,
          status: 'pending',
          appointmentId,
          blockReason: null,
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'appointments', appointmentId), apptPayload);
        tx.set(doc(db, 'customers', customer.cardToken, 'appointments', appointmentId), apptPayload);
        tx.set(doc(db, 'customers', customer.cardToken, 'notifications', notifId), {
          notificationId: notifId,
          cardToken: customer.cardToken,
          type: 'appointment_submitted',
          message: `Appointment request for ${date} at ${startTime} submitted. Waiting for barber phone confirmation.`,
          createdAt: serverTimestamp(),
          read: false,
        });
      });

      return appointment;
    } catch (error) {
      if (error instanceof Error && error.message.includes('no longer available')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
    }
  },

  // =========================================================================
  // Barber Admin Dashboard Data Loading
  // =========================================================================
  async getAdminDashboardBundle(isDemo: boolean): Promise<AdminDashboardBundle> {
    if (isDemo) {
      const store = loadDemoStore();
      return {
        settings: store.settings,
        availability: store.availability,
        customers: [...store.customers],
        visits: [...store.visits].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        rewards: [...store.rewards].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        appointments: [...store.appointments].sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)),
        slotLocks: [...store.slotLocks],
        correctionRequests: [...store.correctionRequests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        auditLogs: [...store.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      };
    }

    try {
      const [{ settings, availability }, custSnap, visitsSnap, rewardsSnap, apptsSnap, locksSnap, corrSnap, logsSnap] =
        await Promise.all([
          this.getSettings(false),
          getDocs(query(collection(db, 'customers'), orderBy('createdAt', 'desc'), limit(300))),
          getDocs(query(collection(db, 'visits'), orderBy('createdAt', 'desc'), limit(300))),
          getDocs(query(collection(db, 'rewards'), orderBy('createdAt', 'desc'), limit(200))),
          getDocs(query(collection(db, 'appointments'), orderBy('createdAt', 'desc'), limit(300))),
          getDocs(query(collection(db, 'slotLocks'), limit(400))),
          getDocs(query(collection(db, 'correctionRequests'), orderBy('createdAt', 'desc'), limit(100))),
          getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(150))),
        ]);

      const customers = custSnap.docs.map((d) => normalizeCustomer(d.data()));
      // Ensure all legacy customers registered before phoneRegistry are also protected from duplicates
      await syncMissingPhoneRegistry(customers);

      return {
        settings,
        availability,
        customers,
        visits: visitsSnap.docs.map((d) => normalizeVisit(d.data())),
        rewards: rewardsSnap.docs.map((d) => normalizeReward(d.data())),
        appointments: apptsSnap.docs
          .map((d) => normalizeAppointment(d.data()))
          .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)),
        slotLocks: locksSnap.docs.map((d) => normalizeSlotLock(d.data())),
        correctionRequests: corrSnap.docs.map((d) => normalizeCorrection(d.data())),
        auditLogs: logsSnap.docs.map((d) => normalizeAudit(d.data())),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_dashboard');
    }
  },

  // =========================================================================
  // Loyalty Stamp & Reward Engine (5 Paid Haircuts -> 1 Free Haircut)
  // =========================================================================
  async confirmPaidHaircut(
    isDemo: boolean,
    customer: Customer,
    serviceName = 'Haircut',
    priceTnd = 15
  ): Promise<{ unlockedReward: boolean }> {
    const today = getTunisToday();
    const nowIso = new Date().toISOString();
    const visitId = generateDocId('visit');
    const notifId = generateDocId('notif');
    const logId = generateDocId('log');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';

    const nextTotalPaid = customer.totalPaidHaircuts + 1;
    const rawStamps = customer.currentStamps + 1;
    const unlockedReward = rawStamps >= VALIDATION.STAMPS_REQUIRED;
    const nextCurrentStamps = unlockedReward ? 0 : rawStamps;
    const nextAvailableFree = customer.availableFreeHaircuts + (unlockedReward ? 1 : 0);
    const nextTotalEarned = customer.totalRewardsEarned + (unlockedReward ? 1 : 0);
    const rewardId = unlockedReward ? generateDocId('rew') : null;
    const rewardNotifId = unlockedReward ? generateDocId('notif') : null;

    if (isDemo) {
      const store = loadDemoStore();
      const idx = store.customers.findIndex((c) => c.cardToken === customer.cardToken);
      if (idx < 0) throw new Error('Customer not found.');
      store.customers[idx] = {
        ...store.customers[idx],
        totalPaidHaircuts: nextTotalPaid,
        currentStamps: nextCurrentStamps,
        availableFreeHaircuts: nextAvailableFree,
        totalRewardsEarned: nextTotalEarned,
        lastHaircutDate: today,
      };
      store.visits.unshift({
        visitId,
        customerId: customer.customerId,
        cardToken: customer.cardToken,
        customerName: customer.fullName,
        visitType: 'paid_haircut',
        stampEarned: 1,
        priceTnd,
        serviceName,
        visitDate: today,
        confirmedBy: actorEmail,
        voided: false,
        voidReason: null,
        createdAt: nowIso,
      });
      store.notifications.unshift({
        notificationId: notifId,
        cardToken: customer.cardToken,
        type: 'stamp_confirmed',
        message: unlockedReward
          ? '5th paid haircut confirmed! Your stamps reset and 1 Free Haircut has been unlocked.'
          : `New stamp confirmed (${nextCurrentStamps}/5). ${5 - nextCurrentStamps} more paid haircut${5 - nextCurrentStamps === 1 ? '' : 's'} until your free haircut.`,
        createdAt: nowIso,
        read: false,
      });
      if (unlockedReward && rewardId && rewardNotifId) {
        store.rewards.unshift({
          rewardId,
          customerId: customer.customerId,
          cardToken: customer.cardToken,
          customerName: customer.fullName,
          status: 'available',
          earnedAt: today,
          redeemedAt: null,
          createdAt: nowIso,
        });
        store.notifications.unshift({
          notificationId: rewardNotifId,
          cardToken: customer.cardToken,
          type: 'reward_unlocked',
          message: 'Congratulations! Free Haircut unlocked at Dish Barbershop. Show your card on your next visit.',
          createdAt: nowIso,
          read: false,
        });
      }
      store.auditLogs.unshift({
        logId,
        action: unlockedReward ? 'STAMP_AND_REWARD_UNLOCKED' : 'STAMP_CONFIRMED',
        actorEmail,
        targetId: customer.customerId,
        summary: `Confirmed paid haircut for ${customer.fullName} (${unlockedReward ? '5/5 -> Free Haircut unlocked' : `${nextCurrentStamps}/5`})`,
        createdAt: nowIso,
      });
      saveDemoStore(store);
      return { unlockedReward };
    }

    try {
      const batch = writeBatch(db);
      const custRef = doc(db, 'customers', customer.cardToken);
      batch.update(custRef, {
        totalPaidHaircuts: nextTotalPaid,
        currentStamps: nextCurrentStamps,
        availableFreeHaircuts: nextAvailableFree,
        totalRewardsEarned: nextTotalEarned,
        lastHaircutDate: today,
      });

      const visitPayload = {
        visitId,
        customerId: customer.customerId,
        cardToken: customer.cardToken,
        customerName: customer.fullName,
        visitType: 'paid_haircut',
        stampEarned: 1,
        priceTnd,
        serviceName: sanitizeText(serviceName, 80),
        visitDate: today,
        confirmedBy: actorEmail,
        voided: false,
        voidReason: null,
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, 'visits', visitId), visitPayload);
      batch.set(doc(db, 'customers', customer.cardToken, 'visits', visitId), visitPayload);

      batch.set(doc(db, 'customers', customer.cardToken, 'notifications', notifId), {
        notificationId: notifId,
        cardToken: customer.cardToken,
        type: 'stamp_confirmed',
        message: unlockedReward
          ? '5th paid haircut confirmed! Your stamps reset and 1 Free Haircut has been unlocked.'
          : `New stamp confirmed (${nextCurrentStamps}/5). ${5 - nextCurrentStamps} more paid haircut${5 - nextCurrentStamps === 1 ? '' : 's'} until your free haircut.`,
        createdAt: serverTimestamp(),
        read: false,
      });

      if (unlockedReward && rewardId && rewardNotifId) {
        const rewardPayload = {
          rewardId,
          customerId: customer.customerId,
          cardToken: customer.cardToken,
          customerName: customer.fullName,
          status: 'available',
          earnedAt: today,
          redeemedAt: null,
          createdAt: serverTimestamp(),
        };
        batch.set(doc(db, 'rewards', rewardId), rewardPayload);
        batch.set(doc(db, 'customers', customer.cardToken, 'rewards', rewardId), rewardPayload);
        batch.set(doc(db, 'customers', customer.cardToken, 'notifications', rewardNotifId), {
          notificationId: rewardNotifId,
          cardToken: customer.cardToken,
          type: 'reward_unlocked',
          message: 'Congratulations! Free Haircut unlocked at Dish Barbershop. Show your card on your next visit.',
          createdAt: serverTimestamp(),
          read: false,
        });
      }

      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: unlockedReward ? 'STAMP_AND_REWARD_UNLOCKED' : 'STAMP_CONFIRMED',
        actorEmail,
        targetId: customer.customerId,
        summary: `Confirmed paid haircut for ${customer.fullName} (${unlockedReward ? '5/5 -> Free Haircut unlocked' : `${nextCurrentStamps}/5`})`,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      return { unlockedReward };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `customers/${customer.cardToken}`);
    }
  },

  async redeemFreeHaircut(isDemo: boolean, customer: Customer, availableReward?: Reward): Promise<void> {
    if (customer.availableFreeHaircuts <= 0) {
      throw new Error('This customer does not have an available free haircut reward.');
    }

    const today = getTunisToday();
    const nowIso = new Date().toISOString();
    const visitId = generateDocId('visit');
    const notifId = generateDocId('notif');
    const logId = generateDocId('log');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';

    if (isDemo) {
      const store = loadDemoStore();
      const idx = store.customers.findIndex((c) => c.cardToken === customer.cardToken);
      if (idx < 0) throw new Error('Customer not found.');
      store.customers[idx] = {
        ...store.customers[idx],
        availableFreeHaircuts: Math.max(0, store.customers[idx].availableFreeHaircuts - 1),
        totalRewardsRedeemed: store.customers[idx].totalRewardsRedeemed + 1,
        lastHaircutDate: today,
      };
      const targetReward =
        store.rewards.find((r) => (availableReward ? r.rewardId === availableReward.rewardId : r.cardToken === customer.cardToken && r.status === 'available'));
      if (targetReward) {
        targetReward.status = 'redeemed';
        targetReward.redeemedAt = today;
      }
      store.visits.unshift({
        visitId,
        customerId: customer.customerId,
        cardToken: customer.cardToken,
        customerName: customer.fullName,
        visitType: 'free_haircut',
        stampEarned: 0, // Free haircut NEVER generates a stamp
        priceTnd: 0,
        serviceName: 'Free Loyalty Haircut',
        visitDate: today,
        confirmedBy: actorEmail,
        voided: false,
        voidReason: null,
        createdAt: nowIso,
      });
      store.notifications.unshift({
        notificationId: notifId,
        cardToken: customer.cardToken,
        type: 'reward_redeemed',
        message: 'Your Free Haircut reward has been redeemed! Thank you for your loyalty at Dish Barbershop.',
        createdAt: nowIso,
        read: false,
      });
      store.auditLogs.unshift({
        logId,
        action: 'REWARD_REDEEMED',
        actorEmail,
        targetId: customer.customerId,
        summary: `Redeemed free haircut reward for ${customer.fullName} (0 stamps added)`,
        createdAt: nowIso,
      });
      saveDemoStore(store);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'customers', customer.cardToken), {
        availableFreeHaircuts: Math.max(0, customer.availableFreeHaircuts - 1),
        totalRewardsRedeemed: customer.totalRewardsRedeemed + 1,
        lastHaircutDate: today,
      });

      if (availableReward) {
        batch.update(doc(db, 'rewards', availableReward.rewardId), {
          status: 'redeemed',
          redeemedAt: today,
        });
        batch.update(doc(db, 'customers', customer.cardToken, 'rewards', availableReward.rewardId), {
          status: 'redeemed',
          redeemedAt: today,
        });
      }

      const visitPayload = {
        visitId,
        customerId: customer.customerId,
        cardToken: customer.cardToken,
        customerName: customer.fullName,
        visitType: 'free_haircut',
        stampEarned: 0,
        priceTnd: 0,
        serviceName: 'Free Loyalty Haircut',
        visitDate: today,
        confirmedBy: actorEmail,
        voided: false,
        voidReason: null,
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, 'visits', visitId), visitPayload);
      batch.set(doc(db, 'customers', customer.cardToken, 'visits', visitId), visitPayload);

      batch.set(doc(db, 'customers', customer.cardToken, 'notifications', notifId), {
        notificationId: notifId,
        cardToken: customer.cardToken,
        type: 'reward_redeemed',
        message: 'Your Free Haircut reward has been redeemed! Thank you for your loyalty at Dish Barbershop.',
        createdAt: serverTimestamp(),
        read: false,
      });

      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: 'REWARD_REDEEMED',
        actorEmail,
        targetId: customer.customerId,
        summary: `Redeemed free haircut reward for ${customer.fullName} (0 stamps added)`,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `customers/${customer.cardToken}`);
    }
  },

  async voidMistakenVisit(isDemo: boolean, visit: Visit, customer: Customer, reasonRaw: string): Promise<void> {
    if (visit.voided) throw new Error('This visit was already corrected.');
    const voidReason = sanitizeText(reasonRaw || 'Mistaken confirmation corrected by barber', VALIDATION.VOID_REASON_MAX);
    const logId = generateDocId('log');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';

    let nextTotalPaid = customer.totalPaidHaircuts;
    let nextCurrentStamps = customer.currentStamps;
    let nextAvailableFree = customer.availableFreeHaircuts;
    let nextTotalEarned = customer.totalRewardsEarned;
    let nextTotalRedeemed = customer.totalRewardsRedeemed;

    if (visit.visitType === 'paid_haircut') {
      nextTotalPaid = Math.max(0, customer.totalPaidHaircuts - 1);
      if (customer.currentStamps > 0) {
        nextCurrentStamps = customer.currentStamps - 1;
      } else if (customer.availableFreeHaircuts > 0) {
        // Reversing a 5th stamp that just unlocked a reward
        nextAvailableFree = customer.availableFreeHaircuts - 1;
        nextTotalEarned = Math.max(0, customer.totalRewardsEarned - 1);
        nextCurrentStamps = VALIDATION.STAMPS_REQUIRED - 1;
      }
    } else if (visit.visitType === 'free_haircut') {
      nextAvailableFree = customer.availableFreeHaircuts + 1;
      nextTotalRedeemed = Math.max(0, customer.totalRewardsRedeemed - 1);
    }

    if (isDemo) {
      const store = loadDemoStore();
      const v = store.visits.find((item) => item.visitId === visit.visitId);
      if (v) {
        v.voided = true;
        v.voidReason = voidReason;
      }
      const cIdx = store.customers.findIndex((c) => c.cardToken === customer.cardToken);
      if (cIdx >= 0) {
        store.customers[cIdx] = {
          ...store.customers[cIdx],
          totalPaidHaircuts: nextTotalPaid,
          currentStamps: nextCurrentStamps,
          availableFreeHaircuts: nextAvailableFree,
          totalRewardsEarned: nextTotalEarned,
          totalRewardsRedeemed: nextTotalRedeemed,
        };
      }
      store.auditLogs.unshift({
        logId,
        action: 'VISIT_VOIDED_CORRECTION',
        actorEmail,
        targetId: visit.visitId,
        summary: `Voided ${visit.visitType} for ${customer.fullName}: ${voidReason}`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'visits', visit.visitId), { voided: true, voidReason });
      batch.update(doc(db, 'customers', customer.cardToken, 'visits', visit.visitId), { voided: true, voidReason });
      batch.update(doc(db, 'customers', customer.cardToken), {
        totalPaidHaircuts: nextTotalPaid,
        currentStamps: nextCurrentStamps,
        availableFreeHaircuts: nextAvailableFree,
        totalRewardsEarned: nextTotalEarned,
        totalRewardsRedeemed: nextTotalRedeemed,
      });
      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: 'VISIT_VOIDED_CORRECTION',
        actorEmail,
        targetId: visit.visitId,
        summary: `Voided ${visit.visitType} for ${customer.fullName}: ${voidReason}`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `visits/${visit.visitId}`);
    }
  },

  // =========================================================================
  // Barber Appointment Operations (Confirm / Reject / Cancel / Complete / Manual / Block)
  // =========================================================================
  async updateAppointmentStatus(
    isDemo: boolean,
    appointment: Appointment,
    newStatus: 'confirmed' | 'rejected' | 'cancelled' | 'completed'
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const logId = generateDocId('log');
    const notifId = generateDocId('notif');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';
    const releasesSlot = newStatus === 'rejected' || newStatus === 'cancelled';

    const notifMap: Record<typeof newStatus, { type: CustomerNotification['type']; message: string }> = {
      confirmed: {
        type: 'appointment_confirmed',
        message: `Your appointment on ${appointment.date} at ${appointment.startTime} is confirmed by Dish Barbershop.`,
      },
      rejected: {
        type: 'appointment_rejected',
        message: `Your appointment request for ${appointment.date} at ${appointment.startTime} could not be confirmed. Please choose another time.`,
      },
      cancelled: {
        type: 'appointment_cancelled',
        message: `Your appointment on ${appointment.date} at ${appointment.startTime} was cancelled.`,
      },
      completed: {
        type: 'appointment_completed',
        message: `Thanks for visiting Dish Barbershop on ${appointment.date}!`,
      },
    };

    if (isDemo) {
      const store = loadDemoStore();
      const idx = store.appointments.findIndex((a) => a.appointmentId === appointment.appointmentId);
      if (idx >= 0) {
        store.appointments[idx] = {
          ...store.appointments[idx],
          status: newStatus,
          confirmedAt: newStatus === 'confirmed' ? nowIso : store.appointments[idx].confirmedAt,
          cancelledAt: releasesSlot ? nowIso : store.appointments[idx].cancelledAt,
          completedAt: newStatus === 'completed' ? nowIso : store.appointments[idx].completedAt,
        };
      }
      if (releasesSlot) {
        store.slotLocks = store.slotLocks.filter((l) => l.slotKey !== appointment.slotKey);
      } else {
        const lIdx = store.slotLocks.findIndex((l) => l.slotKey === appointment.slotKey);
        if (lIdx >= 0) {
          store.slotLocks[lIdx] = { ...store.slotLocks[lIdx], status: newStatus };
        }
      }
      if (appointment.cardToken) {
        store.notifications.unshift({
          notificationId: notifId,
          cardToken: appointment.cardToken,
          type: notifMap[newStatus].type,
          message: notifMap[newStatus].message,
          createdAt: nowIso,
          read: false,
        });
        const cIdx = store.customers.findIndex((c) => c.cardToken === appointment.cardToken);
        if (cIdx >= 0) {
          store.customers[cIdx] = {
            ...store.customers[cIdx],
            nextAppointmentDate: releasesSlot || newStatus === 'completed' ? null : appointment.date,
            nextAppointmentTime: releasesSlot || newStatus === 'completed' ? null : appointment.startTime,
            nextAppointmentStatus: releasesSlot || newStatus === 'completed' ? null : newStatus,
          };
        }
      }
      store.auditLogs.unshift({
        logId,
        action: `APPOINTMENT_${newStatus.toUpperCase()}`,
        actorEmail,
        targetId: appointment.appointmentId,
        summary: `${newStatus} appointment for ${appointment.customerName} (${appointment.date} ${appointment.startTime})`,
        createdAt: nowIso,
      });
      saveDemoStore(store);
      return;
    }

    try {
      const batch = writeBatch(db);
      const updates: Record<string, unknown> = { status: newStatus };
      if (newStatus === 'confirmed') updates.confirmedAt = nowIso;
      if (releasesSlot) updates.cancelledAt = nowIso;
      if (newStatus === 'completed') updates.completedAt = nowIso;

      batch.update(doc(db, 'appointments', appointment.appointmentId), updates);
      if (appointment.cardToken) {
        batch.update(
          doc(db, 'customers', appointment.cardToken, 'appointments', appointment.appointmentId),
          updates
        );
        batch.update(doc(db, 'customers', appointment.cardToken), {
          nextAppointmentDate: releasesSlot || newStatus === 'completed' ? null : appointment.date,
          nextAppointmentTime: releasesSlot || newStatus === 'completed' ? null : appointment.startTime,
          nextAppointmentStatus: releasesSlot || newStatus === 'completed' ? null : newStatus,
        });
        batch.set(doc(db, 'customers', appointment.cardToken, 'notifications', notifId), {
          notificationId: notifId,
          cardToken: appointment.cardToken,
          type: notifMap[newStatus].type,
          message: notifMap[newStatus].message,
          createdAt: serverTimestamp(),
          read: false,
        });
      }

      const lockRef = doc(db, 'slotLocks', appointment.slotKey);
      if (releasesSlot) {
        batch.delete(lockRef);
      } else {
        batch.update(lockRef, { status: newStatus });
      }

      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: `APPOINTMENT_${newStatus.toUpperCase()}`,
        actorEmail,
        targetId: appointment.appointmentId,
        summary: `${newStatus} appointment for ${appointment.customerName} (${appointment.date} ${appointment.startTime})`,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `appointments/${appointment.appointmentId}`);
    }
  },

  async createManualAppointment(
    isDemo: boolean,
    input: {
      date: string;
      startTime: string;
      durationMin: number;
      customerName: string;
      phoneNumber: string;
      serviceName: string;
      notes?: string;
      linkedCustomer?: Customer | null;
    }
  ): Promise<Appointment> {
    const customerName = sanitizeText(input.customerName, VALIDATION.FULL_NAME_MAX);
    const phoneNumber = sanitizeText(input.phoneNumber, VALIDATION.PHONE_MAX);
    if (customerName.length < VALIDATION.FULL_NAME_MIN || phoneNumber.length < VALIDATION.PHONE_MIN) {
      throw new Error('Please enter customer name and phone number.');
    }

    const slotKey = makeSlotKey(input.date, input.startTime);
    const endTime = minutesToTime(timeToMinutes(input.startTime) + input.durationMin);
    const appointmentId = generateDocId('appt');
    const logId = generateDocId('log');
    const notifId = generateDocId('notif');
    const nowIso = new Date().toISOString();
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';
    const linked = input.linkedCustomer || null;

    const appointment: Appointment = {
      appointmentId,
      slotKey,
      customerId: linked?.customerId || null,
      cardToken: linked?.cardToken || null,
      customerName,
      phoneNumber,
      serviceName: sanitizeText(input.serviceName || 'Haircut', 80),
      date: input.date,
      startTime: input.startTime,
      endTime,
      status: 'confirmed',
      bookingSource: 'manual',
      notes: sanitizeText(input.notes || '', VALIDATION.NOTE_MAX) || null,
      createdAt: nowIso,
      confirmedAt: nowIso,
      cancelledAt: null,
      completedAt: null,
    };

    if (isDemo) {
      const store = loadDemoStore();
      if (store.slotLocks.some((l) => l.slotKey === slotKey)) {
        throw new Error('Selected slot is already occupied or blocked.');
      }
      store.slotLocks.push({
        slotKey,
        date: input.date,
        startTime: input.startTime,
        endTime,
        status: 'confirmed',
        appointmentId,
        blockReason: null,
        createdAt: nowIso,
      });
      store.appointments.unshift(appointment);
      if (linked) {
        store.notifications.unshift({
          notificationId: notifId,
          cardToken: linked.cardToken,
          type: 'appointment_confirmed',
          message: `Dish Barbershop booked and confirmed your appointment for ${input.date} at ${input.startTime}.`,
          createdAt: nowIso,
          read: false,
        });
        const idx = store.customers.findIndex((c) => c.cardToken === linked.cardToken);
        if (idx >= 0) {
          store.customers[idx] = {
            ...store.customers[idx],
            nextAppointmentDate: input.date,
            nextAppointmentTime: input.startTime,
            nextAppointmentStatus: 'confirmed',
          };
        }
      }
      store.auditLogs.unshift({
        logId,
        action: 'MANUAL_APPOINTMENT_CREATED',
        actorEmail,
        targetId: appointmentId,
        summary: `Manual booking for ${customerName} on ${input.date} at ${input.startTime}`,
        createdAt: nowIso,
      });
      saveDemoStore(store);
      return appointment;
    }

    try {
      await runTransaction(db, async (tx) => {
        const lockRef = doc(db, 'slotLocks', slotKey);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists()) {
          throw new Error('Selected slot is already occupied or blocked.');
        }

        const payload = {
          appointmentId,
          slotKey,
          customerId: linked?.customerId || null,
          cardToken: linked?.cardToken || null,
          customerName,
          phoneNumber,
          serviceName: appointment.serviceName,
          date: input.date,
          startTime: input.startTime,
          endTime,
          status: 'confirmed',
          bookingSource: 'manual',
          notes: appointment.notes,
          createdAt: serverTimestamp(),
          confirmedAt: nowIso,
          cancelledAt: null,
          completedAt: null,
        };

        tx.set(lockRef, {
          slotKey,
          date: input.date,
          startTime: input.startTime,
          endTime,
          status: 'confirmed',
          appointmentId,
          blockReason: null,
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'appointments', appointmentId), payload);

        if (linked) {
          tx.set(doc(db, 'customers', linked.cardToken, 'appointments', appointmentId), payload);
          tx.update(doc(db, 'customers', linked.cardToken), {
            nextAppointmentDate: input.date,
            nextAppointmentTime: input.startTime,
            nextAppointmentStatus: 'confirmed',
          });
          tx.set(doc(db, 'customers', linked.cardToken, 'notifications', notifId), {
            notificationId: notifId,
            cardToken: linked.cardToken,
            type: 'appointment_confirmed',
            message: `Dish Barbershop booked and confirmed your appointment for ${input.date} at ${input.startTime}.`,
            createdAt: serverTimestamp(),
            read: false,
          });
        }

        tx.set(doc(db, 'auditLogs', logId), {
          logId,
          action: 'MANUAL_APPOINTMENT_CREATED',
          actorEmail,
          targetId: appointmentId,
          summary: `Manual booking for ${customerName} on ${input.date} at ${input.startTime}`,
          createdAt: serverTimestamp(),
        });
      });
      return appointment;
    } catch (error) {
      if (error instanceof Error && error.message.includes('already occupied')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
    }
  },

  async blockSlot(
    isDemo: boolean,
    date: string,
    startTime: string,
    durationMin: number,
    reasonRaw: string
  ): Promise<void> {
    const slotKey = makeSlotKey(date, startTime);
    const endTime = minutesToTime(timeToMinutes(startTime) + durationMin);
    const blockReason = sanitizeText(reasonRaw || 'Blocked by barber', VALIDATION.BLOCK_REASON_MAX);
    const logId = generateDocId('log');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';

    if (isDemo) {
      const store = loadDemoStore();
      if (store.slotLocks.some((l) => l.slotKey === slotKey)) {
        throw new Error('Slot is already occupied or blocked.');
      }
      store.slotLocks.push({
        slotKey,
        date,
        startTime,
        endTime,
        status: 'blocked',
        appointmentId: null,
        blockReason,
        createdAt: new Date().toISOString(),
      });
      store.auditLogs.unshift({
        logId,
        action: 'SLOT_BLOCKED',
        actorEmail,
        targetId: slotKey,
        summary: `Blocked slot ${date} ${startTime} (${blockReason})`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      await runTransaction(db, async (tx) => {
        const lockRef = doc(db, 'slotLocks', slotKey);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists()) {
          throw new Error('Slot is already occupied or blocked.');
        }
        tx.set(lockRef, {
          slotKey,
          date,
          startTime,
          endTime,
          status: 'blocked',
          appointmentId: null,
          blockReason,
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'auditLogs', logId), {
          logId,
          action: 'SLOT_BLOCKED',
          actorEmail,
          targetId: slotKey,
          summary: `Blocked slot ${date} ${startTime} (${blockReason})`,
          createdAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('already occupied')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, `slotLocks/${slotKey}`);
    }
  },

  async unblockSlot(isDemo: boolean, slotKey: string): Promise<void> {
    const logId = generateDocId('log');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';

    if (isDemo) {
      const store = loadDemoStore();
      store.slotLocks = store.slotLocks.filter((l) => l.slotKey !== slotKey);
      store.auditLogs.unshift({
        logId,
        action: 'SLOT_UNBLOCKED',
        actorEmail,
        targetId: slotKey,
        summary: `Unblocked slot ${slotKey}`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'slotLocks', slotKey));
      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: 'SLOT_UNBLOCKED',
        actorEmail,
        targetId: slotKey,
        summary: `Unblocked slot ${slotKey}`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `slotLocks/${slotKey}`);
    }
  },

  async resolveCorrectionRequest(
    isDemo: boolean,
    req: CorrectionRequest,
    approve: boolean
  ): Promise<void> {
    const logId = generateDocId('log');
    const notifId = generateDocId('notif');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';
    const newStatus = approve ? 'resolved' : 'dismissed';
    const newPhoneKey = normalizePhoneKey(req.requestedPhone);

    if (approve && !isValidNormalizedPhoneKey(newPhoneKey)) {
      throw new Error('Requested phone number is invalid.');
    }

    if (isDemo) {
      const store = loadDemoStore();
      if (approve) {
        const conflict = store.customers.find(
          (item) => item.cardToken !== req.cardToken && normalizePhoneKey(item.phoneNumber) === newPhoneKey
        );
        if (conflict) {
          throw new Error(DUPLICATE_PHONE_ADMIN_ERROR);
        }
        const c = store.customers.find((item) => item.cardToken === req.cardToken);
        if (c) {
          c.fullName = req.requestedName;
          c.phoneNumber = req.requestedPhone;
          c.phoneKey = newPhoneKey;
        }
        store.notifications.unshift({
          notificationId: notifId,
          cardToken: req.cardToken,
          type: 'profile_updated',
          message: 'Your personal information correction has been applied by Dish Barbershop.',
          createdAt: new Date().toISOString(),
          read: false,
        });
      }
      const r = store.correctionRequests.find((item) => item.requestId === req.requestId);
      if (r) r.status = newStatus;
      store.auditLogs.unshift({
        logId,
        action: approve ? 'CORRECTION_APPROVED' : 'CORRECTION_DISMISSED',
        actorEmail,
        targetId: req.customerId,
        summary: `${approve ? 'Approved' : 'Dismissed'} profile correction for ${req.currentName}`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      if (!approve) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'correctionRequests', req.requestId), { status: newStatus });
        batch.set(doc(db, 'auditLogs', logId), {
          logId,
          action: 'CORRECTION_DISMISSED',
          actorEmail,
          targetId: req.customerId,
          summary: `Dismissed profile correction for ${req.currentName}`,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        return;
      }

      await runTransaction(db, async (tx) => {
        const custRef = doc(db, 'customers', req.cardToken);
        const custSnap = await tx.get(custRef);
        const currentData = custSnap.exists() ? (custSnap.data() as Record<string, unknown>) : null;
        const oldPhoneKey = currentData
          ? (typeof currentData.phoneKey === 'string' && isValidNormalizedPhoneKey(currentData.phoneKey)
              ? currentData.phoneKey
              : normalizePhoneKey(String(currentData.phoneNumber || '')))
          : '';

        if (oldPhoneKey !== newPhoneKey) {
          const newPhoneRef = doc(db, 'phoneRegistry', newPhoneKey);
          const newPhoneSnap = await tx.get(newPhoneRef);
          if (newPhoneSnap.exists()) {
            throw new Error(DUPLICATE_PHONE_ADMIN_ERROR);
          }
          tx.set(newPhoneRef, {
            phoneKey: newPhoneKey,
            createdAt: serverTimestamp(),
          });
          if (isValidNormalizedPhoneKey(oldPhoneKey)) {
            tx.delete(doc(db, 'phoneRegistry', oldPhoneKey));
          }
        }

        tx.update(doc(db, 'correctionRequests', req.requestId), { status: newStatus });
        tx.update(custRef, {
          fullName: req.requestedName,
          phoneNumber: req.requestedPhone,
          phoneKey: newPhoneKey,
        });
        tx.set(doc(db, 'customers', req.cardToken, 'notifications', notifId), {
          notificationId: notifId,
          cardToken: req.cardToken,
          type: 'profile_updated',
          message: 'Your personal information correction has been applied by Dish Barbershop.',
          createdAt: serverTimestamp(),
          read: false,
        });
        tx.set(doc(db, 'auditLogs', logId), {
          logId,
          action: 'CORRECTION_APPROVED',
          actorEmail,
          targetId: req.customerId,
          summary: `Approved profile correction for ${req.currentName}`,
          createdAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === DUPLICATE_PHONE_ADMIN_ERROR) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `correctionRequests/${req.requestId}`);
    }
  },

  async updateCustomerProfile(
    isDemo: boolean,
    customer: Customer,
    fullNameRaw: string,
    phoneRaw: string
  ): Promise<void> {
    const fullName = sanitizeText(fullNameRaw, VALIDATION.FULL_NAME_MAX);
    const phoneNumber = sanitizeText(phoneRaw, VALIDATION.PHONE_MAX);
    const newPhoneKey = normalizePhoneKey(phoneNumber);
    const oldPhoneKey =
      customer.phoneKey && isValidNormalizedPhoneKey(customer.phoneKey)
        ? customer.phoneKey
        : normalizePhoneKey(customer.phoneNumber);

    if (
      fullName.length < VALIDATION.FULL_NAME_MIN ||
      phoneNumber.length < VALIDATION.PHONE_MIN ||
      !isValidNormalizedPhoneKey(newPhoneKey)
    ) {
      throw new Error('Please enter a valid name and phone number.');
    }
    const logId = generateDocId('log');
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';

    if (isDemo) {
      const store = loadDemoStore();
      if (oldPhoneKey !== newPhoneKey) {
        const conflict = store.customers.find(
          (item) => item.cardToken !== customer.cardToken && normalizePhoneKey(item.phoneNumber) === newPhoneKey
        );
        if (conflict) {
          throw new Error(DUPLICATE_PHONE_ADMIN_ERROR);
        }
      }
      const c = store.customers.find((item) => item.cardToken === customer.cardToken);
      if (c) {
        c.fullName = fullName;
        c.phoneNumber = phoneNumber;
        c.phoneKey = newPhoneKey;
      }
      store.auditLogs.unshift({
        logId,
        action: 'CUSTOMER_PROFILE_EDITED',
        actorEmail,
        targetId: customer.customerId,
        summary: `Updated profile for ${customer.customerId} -> ${fullName} (${phoneNumber})`,
        createdAt: new Date().toISOString(),
      });
      saveDemoStore(store);
      return;
    }

    try {
      await runTransaction(db, async (tx) => {
        const newPhoneRef = doc(db, 'phoneRegistry', newPhoneKey);
        const newPhoneSnap = await tx.get(newPhoneRef);

        if (oldPhoneKey !== newPhoneKey) {
          if (newPhoneSnap.exists()) {
            throw new Error(DUPLICATE_PHONE_ADMIN_ERROR);
          }
          tx.set(newPhoneRef, {
            phoneKey: newPhoneKey,
            createdAt: serverTimestamp(),
          });
          if (isValidNormalizedPhoneKey(oldPhoneKey)) {
            tx.delete(doc(db, 'phoneRegistry', oldPhoneKey));
          }
        } else if (!newPhoneSnap.exists()) {
          tx.set(newPhoneRef, {
            phoneKey: newPhoneKey,
            createdAt: serverTimestamp(),
          });
        }

        tx.update(doc(db, 'customers', customer.cardToken), {
          fullName,
          phoneNumber,
          phoneKey: newPhoneKey,
        });
        tx.set(doc(db, 'auditLogs', logId), {
          logId,
          action: 'CUSTOMER_PROFILE_EDITED',
          actorEmail,
          targetId: customer.customerId,
          summary: `Updated profile for ${customer.customerId} -> ${fullName} (${phoneNumber})`,
          createdAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === DUPLICATE_PHONE_ADMIN_ERROR) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `customers/${customer.cardToken}`);
    }
  },

  async sendInactivityReminders(
    isDemo: boolean,
    targets: { customer: Customer; days: number }[]
  ): Promise<number> {
    if (targets.length === 0) return 0;
    const actorEmail = isDemo ? 'demo@dishbarbershop.tn' : auth.currentUser?.email || 'barber-admin';
    const nowIso = new Date().toISOString();
    const batchTargets = targets.slice(0, 100);

    if (isDemo) {
      const store = loadDemoStore();
      for (const { customer, days } of batchTargets) {
        store.notifications.unshift({
          notificationId: generateDocId('notif'),
          cardToken: customer.cardToken,
          type: 'inactivity_reminder',
          message: `وحشتنا يا ${customer.fullName}! عدّاو ${days} يوم من آخر تحجيمة عند Dish Barbershop — احجز موعدك توّا.`,
          createdAt: nowIso,
          read: false,
        });
      }
      store.auditLogs.unshift({
        logId: generateDocId('log'),
        action: 'INACTIVITY_REMINDERS_SENT',
        actorEmail,
        targetId: `${batchTargets.length}_clients`,
        summary: `Sent 3-week reminder notification to ${batchTargets.length} inactive client(s)`,
        createdAt: nowIso,
      });
      saveDemoStore(store);
      return batchTargets.length;
    }

    try {
      const batch = writeBatch(db);
      for (const { customer, days } of batchTargets) {
        const notifId = generateDocId('notif');
        batch.set(doc(db, 'customers', customer.cardToken, 'notifications', notifId), {
          notificationId: notifId,
          cardToken: customer.cardToken,
          type: 'inactivity_reminder',
          message: sanitizeText(
            `وحشتنا يا ${customer.fullName}! عدّاو ${days} يوم من آخر تحجيمة عند Dish Barbershop — احجز موعدك توّا.`,
            240
          ),
          createdAt: serverTimestamp(),
          read: false,
        });
      }
      const logId = generateDocId('log');
      batch.set(doc(db, 'auditLogs', logId), {
        logId,
        action: 'INACTIVITY_REMINDERS_SENT',
        actorEmail,
        targetId: `${batchTargets.length}_clients`,
        summary: `Sent 3-week reminder notification to ${batchTargets.length} inactive client(s)`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return batchTargets.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'customers/notifications');
    }
  },

  resetDemo(): void {
    resetDemoStore();
  },
};
