import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Phone, Scissors, User } from 'lucide-react';
import { dataService } from '../lib/dataService';
import { Translations } from '../lib/i18n';
import { walletClient } from '../lib/walletClient';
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
  const [phoneNumber, setPhoneNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = fullName.trim();
    const trimmedPhone = phoneNumber.trim();

    if (trimmedName.length < VALIDATION.FULL_NAME_MIN) {
      setError('Please enter your full name / اكتب اسمك ولقبك.');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 6) {
      setError('Please enter a valid phone number / اكتب رقم تليفون صحيح.');
      return;
    }

    setSubmitting(true);
    try {
      const customer = await dataService.registerCustomer(false, trimmedName, trimmedPhone);
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (isTopWindow) {
        const walletRes = await walletClient.createSaveLink(customer.cardToken);
        if (
          walletRes.configured &&
          walletRes.saveUrl &&
          walletRes.saveUrl.startsWith('https://pay.google.com/gp/v/save/')
        ) {
          window.history.replaceState({}, '', `/card/${customer.cardToken}`);
          window.location.href = walletRes.saveUrl;
          return;
        }
      }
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
                <span className="text-sm font-semibold text-zinc-100">Phone Number</span>
                <span dir="rtl" className="text-xs text-zinc-400">
                  رقم التليفون
                </span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-zinc-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  maxLength={VALIDATION.PHONE_MAX}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="e.g. 50 123 456"
                  className="w-full min-h-[50px] ps-10 pe-4 rounded-xl bg-[#0A0A0B] border border-zinc-800 text-sm text-zinc-100 font-mono placeholder:font-sans placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A255]"
                />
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
