import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  LockOpen,
  Phone,
  X,
} from 'lucide-react';
import {
  Appointment,
  Customer,
  DISH_DEFAULT_SERVICES,
  SlotLock,
  WeeklyAvailability,
} from '../types';
import {
  DAY_LABELS,
  formatShortDate,
  generateSlotsForDate,
  getDayKeyForDate,
  getMondayOfWeek,
  getTunisToday,
  getWeekDates,
  makeSlotKey,
  sanitizePhoneForTel,
} from '../lib/schedule';

interface WeeklySchedulePanelProps {
  availability: WeeklyAvailability;
  appointments: Appointment[];
  slotLocks: SlotLock[];
  customers: Customer[];
  onCreateManualBooking: (input: {
    date: string;
    startTime: string;
    customerName: string;
    phoneNumber: string;
    serviceName: string;
    notes?: string;
    linkedCustomer?: Customer | null;
  }) => Promise<void>;
  onBlockSlot: (date: string, startTime: string, reason: string) => Promise<void>;
  onUnblockSlot: (slotKey: string) => Promise<void>;
  onUpdateAppointmentStatus: (
    appt: Appointment,
    status: 'confirmed' | 'rejected' | 'cancelled' | 'completed'
  ) => Promise<void>;
}

interface SelectedSlotState {
  date: string;
  startTime: string;
  endTime: string;
  slotKey: string;
  lock: SlotLock | null;
  appointment: Appointment | null;
}

export const WeeklySchedulePanel: React.FC<WeeklySchedulePanelProps> = ({
  availability,
  appointments,
  slotLocks,
  customers,
  onCreateManualBooking,
  onBlockSlot,
  onUnblockSlot,
  onUpdateAppointmentStatus,
}) => {
  const today = getTunisToday();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlotState | null>(null);
  const [modalMode, setModalMode] = useState<'book' | 'block'>('book');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Manual booking form fields
  const [selectedCustomerToken, setSelectedCustomerToken] = useState<string>('');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualService, setManualService] = useState(DISH_DEFAULT_SERVICES[0].name);
  const [manualNotes, setManualNotes] = useState('');
  const [blockReason, setBlockReason] = useState('Personal break / Unavailable');

  const mondayStr = useMemo(() => getMondayOfWeek(today, weekOffset), [today, weekOffset]);
  const weekDates = useMemo(() => getWeekDates(mondayStr), [mondayStr]);

  const lockMap = useMemo(() => {
    const map = new Map<string, SlotLock>();
    slotLocks.forEach((l) => map.set(l.slotKey, l));
    return map;
  }, [slotLocks]);

  const apptById = useMemo(() => {
    const map = new Map<string, Appointment>();
    appointments.forEach((a) => map.set(a.appointmentId, a));
    return map;
  }, [appointments]);

  const slotsByDate = useMemo(() => {
    const map = new Map<string, ReturnType<typeof generateSlotsForDate>>();
    weekDates.forEach((d) => {
      map.set(d, generateSlotsForDate(d, availability));
    });
    return map;
  }, [weekDates, availability]);

  // Union of all time rows across the 7 days
  const allTimeRows = useMemo(() => {
    const times = new Set<string>();
    weekDates.forEach((d) => {
      (slotsByDate.get(d) || []).forEach((s) => times.add(s.startTime));
    });
    return Array.from(times).sort();
  }, [weekDates, slotsByDate]);

  const openSlotModal = (date: string, startTime: string, endTime: string) => {
    const slotKey = makeSlotKey(date, startTime);
    const lock = lockMap.get(slotKey) || null;
    const appointment = lock?.appointmentId ? apptById.get(lock.appointmentId) || null : null;
    setSelectedSlot({ date, startTime, endTime, slotKey, lock, appointment });
    setModalMode('book');
    setSelectedCustomerToken('');
    setManualName('');
    setManualPhone('');
    setManualNotes('');
    setBlockReason('Unavailable / Shop break');
    setErrMsg(null);
  };

  const handleSelectExistingCustomer = (token: string) => {
    setSelectedCustomerToken(token);
    const found = customers.find((c) => c.cardToken === token);
    if (found) {
      setManualName(found.fullName);
      setManualPhone(found.phoneNumber);
    }
  };

  const handleSubmitSlotAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setBusy(true);
    setErrMsg(null);
    try {
      if (modalMode === 'book') {
        const linked = customers.find((c) => c.cardToken === selectedCustomerToken) || null;
        await onCreateManualBooking({
          date: selectedSlot.date,
          startTime: selectedSlot.startTime,
          customerName: manualName,
          phoneNumber: manualPhone,
          serviceName: manualService,
          notes: manualNotes,
          linkedCustomer: linked,
        });
      } else {
        await onBlockSlot(selectedSlot.date, selectedSlot.startTime, blockReason);
      }
      setSelectedSlot(null);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Week Navigator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl text-zinc-100 tracking-wide">Weekly Schedule</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Click any slot to create a manual phone booking, block time, or confirm/cancel an appointment.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#121215] border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-zinc-600 transition-colors"
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#121215] border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-[#C6A255] transition-colors whitespace-nowrap"
          >
            {formatShortDate(weekDates[0])} – {formatShortDate(weekDates[6])}
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#121215] border border-zinc-800 flex items-center justify-center text-zinc-300 hover:border-zinc-600 transition-colors"
            aria-label="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Color Legend (explicit text + color swatches for accessibility) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-400">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-emerald-500/25 border border-emerald-500/60" />
          Available (Green)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-amber-500/25 border border-amber-500/70" />
          Pending (Orange)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-sky-500/25 border border-sky-500/70" />
          Confirmed (Blue)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-zinc-700/60 border border-zinc-600" />
          Blocked (Gray)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-emerald-950 border border-emerald-700" />
          Completed (Dark Green)
        </span>
      </div>

      {/* 7-Day Grid (Monday through Sunday) */}
      <div className="bg-[#121215] border border-zinc-800 rounded-2xl overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-800 bg-[#0E0E11]">
              <th className="py-3 px-3 text-start font-mono text-zinc-500 w-20">Time</th>
              {weekDates.map((d) => {
                const dayKey = getDayKeyForDate(d);
                const isToday = d === today;
                const daySlots = slotsByDate.get(d) || [];
                return (
                  <th
                    key={d}
                    className={`py-3 px-2 text-start border-s border-zinc-800/80 ${
                      isToday ? 'bg-[#C6A255]/10' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`font-semibold ${isToday ? 'text-[#F4E3B2]' : 'text-zinc-200'}`}>
                        {DAY_LABELS[dayKey].short}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {d.slice(5)}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-500 font-normal mt-0.5">
                      {daySlots.length === 0 ? 'Closed' : `${daySlots.length} slots`}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {allTimeRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-zinc-500">
                  No working slots configured for this week. Adjust hours in Availability Settings.
                </td>
              </tr>
            ) : (
              allTimeRows.map((timeStr) => (
                <tr key={timeStr} className="hover:bg-white/[0.015]">
                  <td className="py-2 px-3 font-mono text-zinc-400 tabular-nums whitespace-nowrap">
                    {timeStr}
                  </td>
                  {weekDates.map((d) => {
                    const slot = (slotsByDate.get(d) || []).find((s) => s.startTime === timeStr);
                    if (!slot) {
                      return (
                        <td
                          key={d}
                          className="p-1.5 border-s border-zinc-800/60 bg-zinc-950/40 text-center text-zinc-700"
                        >
                          —
                        </td>
                      );
                    }
                    const lock = lockMap.get(slot.slotKey) || null;
                    const appt = lock?.appointmentId ? apptById.get(lock.appointmentId) || null : null;

                    let cellClass =
                      'bg-emerald-500/12 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20';
                    let statusLabel = 'Available';
                    let subLabel = '';

                    if (lock) {
                      if (lock.status === 'pending') {
                        cellClass =
                          'bg-amber-500/18 border-amber-500/50 text-amber-200 hover:bg-amber-500/28';
                        statusLabel = 'Pending';
                        subLabel = appt?.customerName || 'Request';
                      } else if (lock.status === 'confirmed') {
                        cellClass =
                          'bg-sky-500/18 border-sky-500/50 text-sky-200 hover:bg-sky-500/28';
                        statusLabel = 'Confirmed';
                        subLabel = appt?.customerName || 'Booked';
                      } else if (lock.status === 'blocked') {
                        cellClass =
                          'bg-zinc-800/80 border-zinc-600 text-zinc-300 hover:bg-zinc-700/80';
                        statusLabel = 'Blocked';
                        subLabel = lock.blockReason || 'Blocked';
                      } else if (lock.status === 'completed') {
                        cellClass =
                          'bg-emerald-950/90 border-emerald-700/70 text-emerald-200 hover:bg-emerald-900/70';
                        statusLabel = 'Completed';
                        subLabel = appt?.customerName || 'Done';
                      }
                    }

                    return (
                      <td key={d} className="p-1 border-s border-zinc-800/60">
                        <button
                          type="button"
                          onClick={() => openSlotModal(d, slot.startTime, slot.endTime)}
                          className={`w-full min-h-[42px] px-2 py-1.5 rounded-lg border text-start transition-colors flex flex-col justify-center ${cellClass}`}
                        >
                          <span className="font-semibold text-[11px] leading-tight truncate">
                            {subLabel || statusLabel}
                          </span>
                          {subLabel && (
                            <span className="text-[10px] opacity-80 leading-tight truncate">
                              {statusLabel}
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Slot Management Modal */}
      {selectedSlot && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg text-zinc-100">
                  {formatShortDate(selectedSlot.date)} ·{' '}
                  <span className="font-mono text-[#F4E3B2]">
                    {selectedSlot.startTime}–{selectedSlot.endTime}
                  </span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {selectedSlot.lock
                    ? `Current status: ${selectedSlot.lock.status}`
                    : 'This slot is open and available.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errMsg && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                {errMsg}
              </div>
            )}

            {/* Case 1: Blocked Slot */}
            {selectedSlot.lock?.status === 'blocked' && (
              <div className="space-y-4">
                <div className="bg-[#0A0A0B] border border-zinc-800 rounded-xl p-4 text-sm text-zinc-300">
                  <div className="text-xs text-zinc-500 mb-1">Block Reason</div>
                  {selectedSlot.lock.blockReason || 'Blocked by barber'}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onUnblockSlot(selectedSlot.slotKey);
                      setSelectedSlot(null);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-500 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <LockOpen className="w-4 h-4" />
                  Unblock Slot (Make Available)
                </button>
              </div>
            )}

            {/* Case 2: Occupied by an Appointment */}
            {selectedSlot.lock && selectedSlot.lock.status !== 'blocked' && (
              <div className="space-y-4">
                {selectedSlot.appointment ? (
                  <>
                    <div className="bg-[#0A0A0B] border border-zinc-800 rounded-xl p-4 space-y-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-100">
                          {selectedSlot.appointment.customerName}
                        </span>
                        <span className="text-xs font-mono text-[#DFC070]">
                          {selectedSlot.appointment.status}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-400 font-mono tabular-nums">
                        {selectedSlot.appointment.phoneNumber} ·{' '}
                        {selectedSlot.appointment.serviceName || 'Haircut'}
                      </div>
                      {selectedSlot.appointment.notes && (
                        <div className="text-xs text-zinc-400 pt-1">
                          Note: {selectedSlot.appointment.notes}
                        </div>
                      )}
                    </div>

                    <a
                      href={`tel:${sanitizePhoneForTel(selectedSlot.appointment.phoneNumber)}`}
                      className="w-full min-h-[44px] rounded-xl bg-zinc-800 text-zinc-100 font-medium text-sm hover:bg-zinc-700 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <Phone className="w-4 h-4 text-[#C6A255]" />
                      Call Customer ({selectedSlot.appointment.phoneNumber})
                    </a>

                    <div className="grid grid-cols-2 gap-2.5">
                      {selectedSlot.appointment.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onUpdateAppointmentStatus(selectedSlot.appointment!, 'confirmed');
                                setSelectedSlot(null);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="min-h-[44px] rounded-xl bg-sky-600 text-white font-semibold text-xs hover:bg-sky-500 transition-colors inline-flex items-center justify-center gap-1.5"
                          >
                            <Check className="w-4 h-4" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onUpdateAppointmentStatus(selectedSlot.appointment!, 'rejected');
                                setSelectedSlot(null);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="min-h-[44px] rounded-xl bg-rose-600/90 text-white font-semibold text-xs hover:bg-rose-500 transition-colors"
                          >
                            Reject & Free Slot
                          </button>
                        </>
                      )}

                      {selectedSlot.appointment.status === 'confirmed' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onUpdateAppointmentStatus(selectedSlot.appointment!, 'completed');
                                setSelectedSlot(null);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="min-h-[44px] rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-500 transition-colors"
                          >
                            Mark Completed
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onUpdateAppointmentStatus(selectedSlot.appointment!, 'cancelled');
                                setSelectedSlot(null);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="min-h-[44px] rounded-xl bg-rose-600/90 text-white font-semibold text-xs hover:bg-rose-500 transition-colors"
                          >
                            Cancel & Free Slot
                          </button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onUnblockSlot(selectedSlot.slotKey);
                        setSelectedSlot(null);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-zinc-800 text-zinc-100 text-sm"
                  >
                    Release Slot Lock
                  </button>
                )}
              </div>
            )}

            {/* Case 3: Available Slot -> Manual Booking OR Block Slot */}
            {!selectedSlot.lock && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#0A0A0B] border border-zinc-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setModalMode('book')}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                      modalMode === 'book'
                        ? 'bg-[#C6A255] text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Manual Booking
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalMode('block')}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                      modalMode === 'block'
                        ? 'bg-zinc-700 text-white'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Block Slot
                  </button>
                </div>

                <form onSubmit={handleSubmitSlotAction} className="space-y-3">
                  {modalMode === 'book' ? (
                    <>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">
                          Link Registered Customer (Optional)
                        </label>
                        <select
                          value={selectedCustomerToken}
                          onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                        >
                          <option value="">Walk-in / Non-registered customer</option>
                          {customers.map((c) => (
                            <option key={c.cardToken} value={c.cardToken}>
                              {c.fullName} ({c.customerId})
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="Customer full name"
                        className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                      />
                      <input
                        type="tel"
                        required
                        value={manualPhone}
                        onChange={(e) => setManualPhone(e.target.value)}
                        placeholder="Customer phone number"
                        className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm font-mono text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                      />
                      <select
                        value={manualService}
                        onChange={(e) => setManualService(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                      >
                        {DISH_DEFAULT_SERVICES.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name} ({s.priceLabel})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={manualNotes}
                        onChange={(e) => setManualNotes(e.target.value)}
                        placeholder="Notes (optional)"
                        className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[46px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors"
                      >
                        {busy ? 'Saving...' : 'Reserve & Confirm Slot'}
                      </button>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Reason for blocking</label>
                        <input
                          type="text"
                          required
                          value={blockReason}
                          onChange={(e) => setBlockReason(e.target.value)}
                          placeholder="e.g. Break, Maintenance, Closed"
                          className="w-full min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100 focus:outline-none focus:border-[#C6A255]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[46px] rounded-xl bg-zinc-700 text-white font-semibold text-sm hover:bg-zinc-600 transition-colors"
                      >
                        {busy ? 'Blocking...' : 'Block This Time Slot'}
                      </button>
                    </>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
