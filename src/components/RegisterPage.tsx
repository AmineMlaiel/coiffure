import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Phone, Scissors, User } from 'lucide-react';
import { dataService } from '../lib/dataService';
import { Translations } from '../lib/i18n';
import { Customer, ShopSettings, VALIDATION } from '../types';
import { BrandMark } from './BrandMark';

interface RegisterPageProps {
  settings: ShopSettings;
  t: Translations;
  onRegistered: (customer: Customer) => void;
  onBack: () => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({
  settings,
  onRegistered,
  onBack,
}) => {
  const [fullName, setFullName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhoneChange = (raw: string) => {
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('00216')) {
      digits = digits.slice(5);
    } else if (digits.startsWith('216') && digits.length > 8) {
      digits = digits.slice(3);
    }
    setPhoneDigits(digits.slice(0, 8));
  };

  const formattedPhoneDisplay =
    phoneDigits.length <= 2
      ? phoneDigits
      : phoneDigits.length <= 5
      ? `${phoneDigits.slice(0, 2)} ${phoneDigits.slice(2)}`
      : `${phoneDigits.slice(0, 2)} ${phoneDigits.slice(2, 5)} ${phoneDigits.slice(5, 8)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = fullName.trim();

    if (trimmedName.length < VALIDATION.FULL_NAME_MIN) {
      setError('Please enter your full name / اكتب اسمك ولقبك.');
      return;
    }
    if (phoneDigits.length !== 8) {
      setError(
        'Phone number must be exactly 8 digits (e.g. 50 123 456). / رقم التليفون لازم يكون 8 أرقام (مثال: 50 123 456).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const customer = await dataService.registerCustomer(false, trimmedName, phoneDigits);
      // Open the customer's live digital card immediately so every client gets a working card
      // regardless of Google Wallet Step 2 Publishing Access status; they can tap "Add to Google Wallet" inside their card.
      onRegistered(customer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="ltr" className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 px-5 sm:px-8 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="font-display tracking-wider">{settings.shopName}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="max-w-lg w-full space-y-6">
          {/* Big English Title + Arabic Subtitle Below */}
          <div className="space-y-3">
            <BrandMark shopName={settings.shopName} sinceYear={settings.sinceYear} />
            <div className="pt-2 space-y-1">
              <h1 className="font-display text-3xl sm:text-4xl text-white tracking-wide leading-tight">
                Create Your Digital Card
              </h1>
              <p dir="rtl" className="text-base text-[#DFC070] font-semibold text-start">
                اعمل كارطتك الرقمية مجّاناً
              </p>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Collect 5 paid haircuts and get your 6th haircut free.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-[#121215] border border-zinc-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl"
          >
            <div className="space-y-2">
              <label htmlFor="reg-name" className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-100">Full Name</span>
                <span dir="rtl" className="text-xs text-zinc-400">
                  الاسم واللقب
                </span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-name"
                  type="text"
                  required
                  maxLength={VALIDATION.FULL_NAME_MAX}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Youssef Ben Ali"
                  className="w-full min-h-[50px] ps-10 pe-4 rounded-xl bg-[#0A0A0B] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A255]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="reg-phone" className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-100">
                  Phone Number <span className="text-xs font-normal text-zinc-400">(8 digits)</span>
                </span>
                <span dir="rtl" className="text-xs text-zinc-400">
                  رقم التليفون (8 أرقام)
                </span>
              </label>
              <div className="relative flex items-center">
                <div className="absolute start-3 flex items-center gap-1.5 text-xs font-mono text-[#DFC070] border-e border-zinc-800 pe-2.5 select-none">
                  <Phone className="w-3.5 h-3.5 text-[#C6A255]" />
                  <span>+216</span>
                </div>
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  required
                  maxLength={10}
                  value={formattedPhoneDisplay}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="50 123 456"
                  className="w-full min-h-[50px] ps-24 pe-14 rounded-xl bg-[#0A0A0B] border border-zinc-800 text-base text-zinc-100 font-mono tracking-wider placeholder:text-zinc-600 focus:outline-none focus:border-[#C6A255]"
                />
                <span
                  className={`absolute end-3.5 text-xs font-mono tabular-nums ${
                    phoneDigits.length === 8 ? 'text-emerald-400 font-bold' : 'text-zinc-500'
                  }`}
                >
                  {phoneDigits.length}/8
                </span>
              </div>
            </div>

            {error && (() => {
              const parts = error.split(' / ');
              return (
                <div
                  role="alert"
                  className="text-xs sm:text-sm text-rose-200 bg-rose-500/12 border border-rose-500/35 rounded-xl px-4 py-3 space-y-1.5"
                >
                  <p className="font-medium leading-relaxed">{parts[0]}</p>
                  {parts[1] && (
                    <p dir="rtl" className="text-rose-100/95 font-semibold leading-relaxed text-start">
                      {parts[1]}
                    </p>
                  )}
                </div>
              );
            })()}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[60px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#C6A255] via-[#DFC070] to-[#C6A255] text-zinc-950 font-bold hover:brightness-105 disabled:opacity-60 transition-all flex items-center justify-between gap-3"
            >
              <div className="text-start">
                <div className="text-base sm:text-lg leading-tight">
                  {submitting ? 'Creating Your Card...' : 'Create My Card'}
                </div>
                <div dir="rtl" className="text-xs font-semibold text-zinc-900/80 text-start">
                  {submitting ? 'جاري صنع كارطتك...' : 'اصنع كارطتي توّا'}
                </div>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </button>

            <div className="pt-3 border-t border-zinc-800/80 flex items-center gap-2.5 text-xs text-zinc-400">
              <Scissors className="w-4 h-4 text-[#C6A255] shrink-0" />
              <span>5 paid haircuts = 1 Free Haircut · No app download needed.</span>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
