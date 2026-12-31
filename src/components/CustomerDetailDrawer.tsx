import React, { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Gift,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Scissors,
  X,
} from 'lucide-react';
import { Appointment, Customer, Reward, VALIDATION, Visit } from '../types';
import { formatNumericDate, getTunisToday, sanitizePhoneForTel } from '../lib/schedule';

interface CustomerDetailDrawerProps {
  customer: Customer | null;
  visits: Visit[];
  rewards: Reward[];
  appointments: Appointment[];
  onClose: () => void;
  onOpenCard: (cardToken: string) => void;
  onConfirmPaidHaircut: (customer: Customer) => Promise<void>;
  onRedeemFreeHaircut: (customer: Customer, reward?: Reward) => Promise<void>;
  onVoidVisit: (visit: Visit, customer: Customer, reason: string) => Promise<void>;
  onUpdateProfile: (customer: Customer, fullName: string, phoneNumber: string) => Promise<void>;
  onSyncWallet?: (customer: Customer) => Promise<void>;
}

export const CustomerDetailDrawer: React.FC<CustomerDetailDrawerProps> = ({
  customer,
  visits,
  rewards,
  appointments,
  onClose,
  onOpenCard,
  onConfirmPaidHaircut,
  onRedeemFreeHaircut,
  onVoidVisit,
  onUpdateProfile,
  onSyncWallet,
}) => {
  const [busy, setBusy] = useState(false);
  const [syncingWallet, setSyncingWallet] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [voidingVisitId, setVoidingVisitId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  if (!customer) return null;

  const custVisits = visits.filter((v) => v.cardToken === customer.cardToken);
  const custRewards = rewards.filter((r) => r.cardToken === customer.cardToken);
  const custAppts = appointments.filter((a) => a.cardToken === customer.cardToken);
  const availableReward = custRewards.find((r) => r.status === 'available');

  const today = getTunisToday();
  const stampedToday = custVisits.some(
    (v) => !v.voided && v.visitType === 'paid_haircut' && v.visitDate === today
  );

  const handleStampClick = async () => {
    if (stampedToday && !confirmDuplicate) {
      setConfirmDuplicate(true);
      return;
    }
    setBusy(true);
    try {
      await onConfirmPaidHaircut(customer);
      setConfirmDuplicate(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Customer details for ${customer.fullName}`}
    >
      <div className="w-full max-w-xl bg-[#101013] border-s border-zinc-800 h-full overflow-y-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
          <div className="space-y-1">
            <div className="font-mono text-xs text-[#DFC070] tabular-nums">{customer.customerId}</div>
            <h3 className="font-display text-2xl text-zinc-100">{customer.fullName}</h3>
            <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono tabular-nums">
              <a
                href={`tel:${sanitizePhoneForTel(customer.phoneNumber)}`}
                className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-[#DFC070]"
              >
                <Phone className="w-3.5 h-3.5 text-[#C6A255]" />
                {customer.phoneNumber}
              </a>
              <span>·</span>
              <button
                type="button"
                onClick={() => {
                  setEditName(customer.fullName);
                  setEditPhone(customer.phoneNumber);
                  setEditingProfile((v) => !v);
                }}
                className="text-zinc-400 hover:text-white underline font-sans"
              >
                Edit Profile
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {onSyncWallet && (
              <button
                type="button"
                disabled={syncingWallet}
                onClick={async () => {
                  setSyncingWallet(true);
                  try {
                    await onSyncWallet(customer);
                  } finally {
                    setSyncingWallet(false);
                  }
                }}
                className="min-h-[40px] px-3 rounded-xl bg-zinc-800 text-[#F4E3B2] text-xs font-medium hover:bg-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingWallet ? 'animate-spin' : ''}`} />
                Sync Wallet
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenCard(customer.cardToken)}
              className="min-h-[40px] px-3 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Card
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Profile Editor */}
        {editingProfile && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await onUpdateProfile(customer, editName, editPhone);
                setEditingProfile(false);
              } finally {
                setBusy(false);
              }
            }}
            className="bg-[#18181D] border border-zinc-800 rounded-xl p-4 space-y-3"
          >
            <div className="text-xs font-medium text-zinc-300">Edit Customer Profile</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                maxLength={VALIDATION.FULL_NAME_MAX}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-h-[42px] rounded-lg bg-[#0A0A0B] border border-zinc-800 px-3 text-sm text-zinc-100"
              />
              <input
                type="tel"
                required
                maxLength={VALIDATION.PHONE_MAX}
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="min-h-[42px] rounded-lg bg-[#0A0A0B] border border-zinc-800 px-3 text-sm font-mono text-zinc-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-4 rounded-lg bg-[#C6A255] text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              Save Changes
            </button>
          </form>
        )}

        {/* Stamp & Reward Control Panel */}
        <section className="bg-[#151519] border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-100">Loyalty Progress</span>
            <span className="font-mono text-sm text-[#F4E3B2] tabular-nums">
              {customer.currentStamps} / 5 stamps · {customer.totalPaidHaircuts} lifetime paid
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {[0, 1, 2, 3, 4].map((i) => {
              const filled = i < customer.currentStamps;
              return (
                <div
                  key={i}
                  className={`h-11 rounded-xl flex items-center justify-center ${
                    filled
                      ? 'bg-[#C6A255] text-zinc-950'
                      : 'bg-[#0A0A0B] border border-dashed border-zinc-700 text-zinc-600'
                  }`}
                >
                  {filled ? <Scissors className="w-4 h-4" /> : <span className="font-mono text-xs">{i + 1}</span>}
                </div>
              );
            })}
          </div>

          {confirmDuplicate && (
            <div className="bg-amber-500/12 border border-amber-500/35 rounded-xl p-3.5 text-xs text-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Duplicate Confirmation Guard
              </div>
              <p>
                {customer.fullName} already received a paid haircut stamp today ({today}). Confirm again only if this is a second valid paid visit.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStampClick}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold"
                >
                  Confirm Anyway (+1)
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDuplicate(false)}
                  className="px-3 py-1.5 rounded-lg text-zinc-300 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleStampClick}
              className="min-h-[46px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center justify-center gap-2"
            >
              <Scissors className="w-4 h-4" />
              Confirm Paid Haircut (+1)
            </button>
            <button
              type="button"
              disabled={busy || customer.availableFreeHaircuts <= 0}
              onClick={async () => {
                setBusy(true);
                try {
                  await onRedeemFreeHaircut(customer, availableReward);
                } finally {
                  setBusy(false);
                }
              }}
              className="min-h-[46px] px-4 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-500 disabled:opacity-35 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
            >
              <Gift className="w-4 h-4" />
              Redeem Free Cut ({customer.availableFreeHaircuts})
            </button>
          </div>
        </section>

        {/* Haircut History + Mistake Correction (Audit Logged) */}
        <section className="space-y-3">
          <h4 className="text-sm font-semibold text-zinc-200">
            Haircut History ({custVisits.length})
          </h4>
          {custVisits.length === 0 ? (
            <p className="text-xs text-zinc-500">No visits recorded yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-[#141418] px-4">
              {custVisits.map((v) => (
                <li key={v.visitId} className="py-3 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className={`text-sm font-medium ${v.voided ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                        {v.visitType === 'free_haircut' ? 'Free Loyalty Haircut' : v.serviceName || 'Paid Haircut'}
                      </div>
                      <div className="text-xs text-zinc-400 font-mono tabular-nums">
                        {formatNumericDate(v.visitDate)} · {v.visitType === 'free_haircut' ? '0 stamps' : '+1 stamp'}
                      </div>
                      {v.voided && v.voidReason && (
                        <div className="text-[11px] text-rose-400 mt-0.5">Corrected: {v.voidReason}</div>
                      )}
                    </div>
                    {!v.voided && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidingVisitId(v.visitId);
                          setVoidReason('Mistaken confirmation');
                        }}
                        className="text-xs text-zinc-400 hover:text-rose-400 inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Correct
                      </button>
                    )}
                  </div>

                  {voidingVisitId === v.visitId && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={voidReason}
                        onChange={(e) => setVoidReason(e.target.value)}
                        placeholder="Reason for correction (saved to audit log)"
                        className="flex-1 min-h-[38px] rounded-lg bg-[#0A0A0B] border border-zinc-700 px-3 text-xs text-zinc-100"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await onVoidVisit(v, customer, voidReason);
                            setVoidingVisitId(null);
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                      >
                        Void
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoidingVisitId(null)}
                        className="px-2 text-xs text-zinc-400"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Appointment History */}
        <section className="space-y-3">
          <h4 className="text-sm font-semibold text-zinc-200">
            Appointment History ({custAppts.length})
          </h4>
          {custAppts.length === 0 ? (
            <p className="text-xs text-zinc-500">No appointments booked yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-[#141418] px-4">
              {custAppts.map((a) => (
                <li key={a.appointmentId} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-mono text-zinc-100 tabular-nums">
                      {a.date} · {a.startTime}–{a.endTime}
                    </div>
                    <div className="text-zinc-400">{a.serviceName || 'Haircut'}</div>
                  </div>
                  <span className="font-medium text-zinc-300 capitalize">{a.status}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
