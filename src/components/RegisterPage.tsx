import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Phone, Scissors, ShieldCheck, User } from 'lucide-react';
import { dataService } from '../lib/dataService';
import { Translations } from '../lib/i18n';
import { walletClient } from '../lib/walletClient';
import { Customer, ShopSettings, VALIDATION } from '../types';
import { BrandMark } from './BrandMark';

interface RegisterPageProps {
  isDemo: boolean;
  settings: ShopSettings;
  t: Translations;
  onRegistered: (customer: Customer) => void;
  onBack: () => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({
  isDemo,
  settings,
  t,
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
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 6) {
      setError('Please enter a valid phone number so Dish Barbershop can confirm your appointments.');
      return;
    }

    setSubmitting(true);
    try {
      const customer = await dataService.registerCustomer(isDemo, trimmedName, trimmedPhone);
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (!isDemo && isTopWindow) {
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
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 px-5 sm:px-8 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{settings.shopName}</span>
        </button>
        <span className="text-xs text-zinc-400 font-mono">
          {isDemo ? t.nav.demoMode : t.nav.liveMode}
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="max-w-lg w-full space-y-8">
          <div className="space-y-3">
            <BrandMark shopName={settings.shopName} sinceYear={settings.sinceYear} />
            <h1 className="font-display text-2xl sm:text-3xl text-zinc-100 tracking-wide pt-2">
              {t.register.title}
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">{t.register.subtitle}</p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-[#121215] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-5"
          >
            {isDemo && (
              <div className="text-xs text-[#DFC070] bg-[#C6A255]/10 border border-[#C6A255]/25 rounded-xl px-4 py-3">
                Demo Mode is active. This card will be saved locally in your browser without affecting real shop records.
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="reg-name" className="block text-sm font-medium text-zinc-200">
                {t.register.nameLabel}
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
                  placeholder={t.register.namePlaceholder}
                  className="w-full min-h-[48px] ps-10 pe-4 rounded-xl bg-[#0A0A0B] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A255]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="reg-phone" className="block text-sm font-medium text-zinc-200">
                {t.register.phoneLabel}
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
                  placeholder={t.register.phonePlaceholder}
                  className="w-full min-h-[48px] ps-10 pe-4 rounded-xl bg-[#0A0A0B] border border-zinc-800 text-sm text-zinc-100 font-mono placeholder:font-sans placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A255]"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>{submitting ? t.register.creating : t.register.createButton}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2 text-xs text-zinc-400">
              <div className="flex items-start gap-2">
                <Scissors className="w-3.5 h-3.5 text-[#C6A255] shrink-0 mt-0.5" />
                <span>5 paid haircuts = 1 Free Haircut reward. Free haircuts do not add stamps.</span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C6A255] shrink-0 mt-0.5" />
                <span>{t.register.instantNote}</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#C6A255] shrink-0 mt-0.5" />
                <span>One private digital card link — no app store download needed.</span>
              </div>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
