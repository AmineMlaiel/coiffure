import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CreditCard,
  Instagram,
  Phone,
  QrCode,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { Translations } from '../lib/i18n';
import { loadDemoStore } from '../lib/demoData';
import { sanitizePhoneForTel } from '../lib/schedule';
import { DISH_DEFAULT_SERVICES, LanguageCode, ShopSettings } from '../types';
import { ShopPosterFrame } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import { ShopQrModal } from './QrModal';

interface LandingGatewayProps {
  settings: ShopSettings;
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  t: Translations;
  onGoRegister: (demo: boolean) => void;
  onOpenCard: (cardToken: string, demo: boolean) => void;
  onGoAdmin: (demo: boolean) => void;
}

export const LandingGateway: React.FC<LandingGatewayProps> = ({
  settings,
  lang,
  onChangeLang,
  t,
  onGoRegister,
  onOpenCard,
  onGoAdmin,
}) => {
  const [qrOpen, setQrOpen] = useState(false);
  const demoCustomers = loadDemoStore().customers;
  const registerUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/register` : '/register';

  const spotlightDemoCards = [
    {
      customer: demoCustomers[0],
      caption: '4 / 5 stamps · Confirmed booking tomorrow',
    },
    {
      customer: demoCustomers[1],
      caption: 'Free Haircut Available · Pending request',
    },
    {
      customer: demoCustomers[5],
      caption: '2 / 5 stamps · 15-day haircut reminder active',
    },
    {
      customer: demoCustomers[3],
      caption: 'New member · 0 / 5 stamps',
    },
  ].filter((item) => Boolean(item.customer));

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-[#0A0A0B]/90 backdrop-blur-md border-b border-zinc-800/80 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display font-bold tracking-[0.14em] text-zinc-100 text-base sm:text-lg whitespace-nowrap shrink-0"
          >
            {settings.shopName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
            <a href="#how-it-works" className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#tarifs" className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
              Tarifs
            </a>
            <a href="#demo" className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
              Demo Mode
            </a>
            <button
              type="button"
              onClick={() => onGoAdmin(false)}
              className="hover:text-[#F4E3B2] transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.barberAdmin}
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onGoRegister(false)}
            className="min-h-[40px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-xs sm:text-sm hover:bg-[#DFC070] transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.register}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-mono tracking-[0.22em] text-[#DFC070]">
                    {settings.sinceYear} · TUNISIA · TND
                  </span>
                  {/* Language Switcher (EN / FR / AR) */}
                  <div className="inline-flex items-center gap-1 p-1 bg-[#121215] border border-zinc-800 rounded-lg">
                    {(['en', 'fr', 'ar'] as LanguageCode[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onChangeLang(code)}
                        className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                          lang === code
                            ? 'bg-[#C6A255] text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {code.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <h1 className="font-display text-3xl sm:text-5xl text-white tracking-wide leading-[1.15]">
                  One Digital Barber Card. Five Cuts, One Free.
                </h1>

                <p className="text-base text-zinc-400 leading-relaxed max-w-xl">
                  Your personal Dish Barbershop card holds your QR code, 5-stamp loyalty tracker, free haircut rewards, haircut history, and appointment booking in one browser link — no app download required.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onGoRegister(false)}
                    className="min-h-[48px] px-6 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <span>Create My Digital Card</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCard(demoCustomers[0].cardToken, true)}
                    className="min-h-[48px] px-5 rounded-xl bg-[#16161A] border border-zinc-800 text-zinc-100 font-medium text-sm hover:border-[#C6A255]/60 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <CreditCard className="w-4 h-4 text-[#C6A255]" />
                    <span>Preview Sample Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="min-h-[48px] px-4 rounded-xl text-zinc-300 hover:text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <QrCode className="w-4 h-4 text-[#C6A255]" />
                    <span>Shop QR</span>
                  </button>
                  <PWAInstallButton compact />
                </div>
              </div>

              {/* Clean unboxed proof row */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-zinc-800/80">
                <div>
                  <div className="font-mono text-xl sm:text-2xl font-semibold text-[#F4E3B2] tabular-nums">
                    5 + 1
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">Paid haircuts unlock 1 free cut</div>
                </div>
                <div>
                  <div className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums">
                    0 Apps
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">Works in any mobile browser</div>
                </div>
                <div>
                  <div className="font-mono text-xl sm:text-2xl font-semibold text-white tabular-nums">
                    1983
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">Dish Barbershop heritage</div>
                </div>
              </div>
            </div>

            {/* Right Column: Official Dish Barbershop Poster from User Upload */}
            <div className="lg:col-span-5">
              <div className="relative h-full min-h-[380px] rounded-3xl overflow-hidden border border-zinc-800 bg-[#121215]">
                <ShopPosterFrame
                  src={settings.shopLogo}
                  alt="Dish Barbershop Since 1983 Official Poster and Price List"
                  className="w-full h-full lg:h-full"
                />
                <div className="absolute bottom-0 inset-x-0 p-5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-end justify-between gap-4">
                  <div>
                    <div className="font-display text-base text-white tracking-wider">
                      {settings.shopName}
                    </div>
                    <div className="text-xs text-[#DFC070] font-mono tabular-nums mt-0.5">
                      {settings.shopPhone} · {settings.shopInstagram}
                    </div>
                  </div>
                  <a
                    href={`tel:${sanitizePhoneForTel(settings.shopPhone)}`}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/15 backdrop-blur-md text-white text-xs font-medium hover:bg-white/25 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call Shop
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — 3 Simple Steps */}
        <section id="how-it-works" className="border-t border-zinc-800/80 py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-8">
            <div className="max-w-xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl text-zinc-100">
                Simple for Customers. Fast for the Barber.
              </h2>
              <p className="text-sm text-zinc-400">
                One personal digital card for every client, and one private dashboard for Dish Barbershop.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-6 space-y-3">
                <QrCode className="w-5 h-5 text-[#C6A255]" />
                <h3 className="text-base font-semibold text-zinc-100">01. Scan & Get Your Card</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Scan the shop QR code once, enter your name and phone number, and instantly receive your private Dish Barbershop card link and personal QR code.
                </p>
              </div>
              <div className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-6 space-y-3">
                <Scissors className="w-5 h-5 text-[#C6A255]" />
                <h3 className="text-base font-semibold text-zinc-100">02. Collect 5 Haircut Stamps</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Show your card QR at checkout. After 5 confirmed paid haircuts, your stamps reset automatically and 1 Free Haircut reward unlocks on your card.
                </p>
              </div>
              <div className="bg-[#121215] border border-zinc-800/90 rounded-2xl p-6 space-y-3">
                <Calendar className="w-5 h-5 text-[#C6A255]" />
                <h3 className="text-base font-semibold text-zinc-100">03. Book Inside the Same Card</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Pick any open slot from Dish Barbershop’s weekly schedule. Your slot is reserved temporarily while the barber calls to confirm your appointment.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Demo Mode Explorer */}
        <section id="demo" className="border-t border-zinc-800/80 py-14 sm:py-16 bg-[#0D0D10]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-mono text-[#DFC070]">
                  INTERACTIVE DEMO MODE · ISOLATED FICTIONAL DATA
                </div>
                <h2 className="font-display text-2xl sm:text-3xl text-zinc-100">
                  Explore Both Sides Instantly
                </h2>
                <p className="text-sm text-zinc-400">
                  Test 10 realistic sample customers, live 5-stamp loyalty progression, free haircut redemptions, weekly slot booking, and the private Barber Admin Dashboard without touching live records.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onGoAdmin(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Launch Barber Admin (Demo)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {spotlightDemoCards.map(({ customer, caption }) => (
                <button
                  key={customer.cardToken}
                  type="button"
                  onClick={() => onOpenCard(customer.cardToken, true)}
                  className="bg-[#121215] border border-zinc-800 hover:border-[#C6A255]/70 rounded-2xl p-5 text-start transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="font-mono text-xs text-[#DFC070] tabular-nums">
                      {customer.customerId}
                    </div>
                    <div className="text-base font-semibold text-zinc-100">
                      {customer.fullName}
                    </div>
                    <div className="text-xs text-zinc-400">{caption}</div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-300 pt-3 border-t border-zinc-800/80">
                    <span>Open Digital Card</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#C6A255]" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Tarifs / Service Price List from Dish Barbershop Poster */}
        <section id="tarifs" className="border-t border-zinc-800/80 py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="text-xs font-mono text-[#DFC070]">TARIFS · التعريفة</div>
              <h2 className="font-display text-2xl sm:text-3xl text-zinc-100">
                Dish Barbershop Menu
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Transparent pricing in Tunisian Dinars (TND / DT). Every paid haircut confirmed by your barber earns 1 stamp toward a free haircut.
              </p>
              <div className="pt-4 space-y-2 text-sm text-zinc-300 font-mono tabular-nums">
                <a
                  href={`tel:${sanitizePhoneForTel(settings.shopPhone)}`}
                  className="flex items-center gap-2 hover:text-[#DFC070]"
                >
                  <Phone className="w-4 h-4 text-[#C6A255]" />
                  {settings.shopPhone}
                </a>
                <div className="flex items-center gap-2">
                  <Instagram className="w-4 h-4 text-[#C6A255]" />
                  {settings.shopInstagram}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#121215] border border-zinc-800 rounded-2xl px-6 py-2 divide-y divide-zinc-800/80">
              {DISH_DEFAULT_SERVICES.map((svc) => (
                <div key={svc.id} className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm sm:text-base font-medium text-zinc-100">
                      {lang === 'fr' ? svc.nameFr : lang === 'ar' ? svc.nameAr : svc.name}
                    </div>
                    <div className="text-xs text-zinc-500">{svc.nameAr}</div>
                  </div>
                  <div className="font-mono text-base font-semibold text-[#F4E3B2] tabular-nums whitespace-nowrap">
                    {svc.priceLabel}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 py-8 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div>
            {settings.shopName} · {settings.sinceYear} · Barber Smart Card
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onGoRegister(false)}
              className="hover:text-zinc-200 transition-colors"
            >
              Register Card
            </button>
            <button
              type="button"
              onClick={() => onGoAdmin(false)}
              className="hover:text-zinc-200 transition-colors"
            >
              Barber Admin Login
            </button>
            <button
              type="button"
              onClick={() => onGoAdmin(true)}
              className="hover:text-[#DFC070] transition-colors"
            >
              Demo Mode
            </button>
          </div>
        </div>
      </footer>

      <ShopQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        settings={settings}
        registerUrl={registerUrl}
      />
    </div>
  );
};
