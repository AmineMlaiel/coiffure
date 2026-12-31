import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Gift,
  Instagram,
  Phone,
  QrCode,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { Translations } from '../lib/i18n';
import { getPublicAppOrigin, sanitizePhoneForTel } from '../lib/schedule';
import { DISH_DEFAULT_SERVICES, LanguageCode, ShopSettings } from '../types';
import { ShopPosterFrame } from './BrandMark';
import { ShopQrModal } from './QrModal';

interface LandingGatewayProps {
  settings: ShopSettings;
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  t: Translations;
  onGoRegister: () => void;
  onGoAdmin: () => void;
}

export const LandingGateway: React.FC<LandingGatewayProps> = ({
  settings,
  onGoRegister,
  onGoAdmin,
}) => {
  const [qrOpen, setQrOpen] = useState(false);
  const logoTapCountRef = useRef(0);
  const logoTapResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const registerUrl =
    typeof window !== 'undefined' ? `${getPublicAppOrigin()}/register` : '/register';

  // Hidden Barber Admin entry: tap the DISH BARBERSHOP logo 5 times within 3 seconds
  const handleLogoSecretTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapResetRef.current) {
      clearTimeout(logoTapResetRef.current);
    }
    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      onGoAdmin();
      return;
    }
    logoTapResetRef.current = setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 3000);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex flex-col">
      {/* Minimal Top Header — Zero Barber Login Clutter (Tap Logo 5x for Barber Access) */}
      <header className="sticky top-0 z-30 h-16 bg-[#0A0A0B]/92 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-8">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-4">
          <button
            type="button"
            dir="ltr"
            onClick={handleLogoSecretTap}
            className="min-h-[44px] inline-flex items-center gap-2.5 font-display font-bold tracking-[0.14em] text-zinc-100 text-base sm:text-lg whitespace-nowrap shrink-0 select-none cursor-pointer"
          >
            <Scissors className="w-4 h-4 text-[#DFC070] shrink-0" />
            <span>{settings.shopName}</span>
          </button>

          <a
            href={`tel:${sanitizePhoneForTel(settings.shopPhone)}`}
            dir="ltr"
            className="min-h-[40px] px-3.5 rounded-xl bg-[#16161A] border border-zinc-800 text-zinc-200 hover:border-[#C6A255]/60 text-xs sm:text-sm font-mono inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-[#DFC070] shrink-0" />
            <span>{settings.shopPhone}</span>
          </a>
        </div>
      </header>

      <main className="flex-1">
        {/* Focused, Eye-Catching Hero */}
        <section className="max-w-5xl mx-auto px-4 sm:px-8 pt-8 pb-10 sm:pt-12 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Main Column */}
            <div className="lg:col-span-7 space-y-6">
              {/* Barber Name & Description (Tap logo/title 5x also opens Barber Login) */}
              <div dir="ltr" className="space-y-3 text-start">
                <div className="font-mono text-xs tracking-[0.24em] text-[#DFC070]">
                  {settings.sinceYear} · TUNISIA
                </div>
                <h1
                  onClick={handleLogoSecretTap}
                  className="font-display text-4xl sm:text-5xl text-white tracking-[0.06em] leading-[1.08] select-none cursor-pointer"
                >
                  {settings.shopName}
                </h1>
                <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-lg">
                  Classic grooming &amp; digital loyalty card — collect 5 haircuts, your 6th is free.
                </p>
              </div>

              {/* Primary Card Creation CTA: BIG English + Arabic Below */}
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={onGoRegister}
                  dir="ltr"
                  className="w-full min-h-[72px] px-6 py-4 rounded-2xl bg-gradient-to-r from-[#C6A255] via-[#DFC070] to-[#C6A255] text-zinc-950 shadow-[0_14px_40px_rgba(198,162,85,0.24)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-between gap-4 text-start"
                >
                  <div className="min-w-0">
                    <div className="font-display text-xl sm:text-2xl font-bold tracking-wide leading-tight text-zinc-950">
                      Create My Digital Card
                    </div>
                    <div dir="rtl" className="text-xs sm:text-sm font-semibold text-zinc-900/85 mt-1 text-start">
                      اعمل كارطتك مجّاناً في 10 ثواني · بلا تطبيق
                    </div>
                  </div>
                  <ArrowRight className="w-6 h-6 shrink-0" />
                </button>

                <div dir="rtl" className="grid grid-cols-2 gap-2.5">
                  <a
                    href={`tel:${sanitizePhoneForTel(settings.shopPhone)}`}
                    className="min-h-[50px] px-4 rounded-2xl bg-[#141418] border border-zinc-800 hover:border-[#C6A255]/60 text-zinc-100 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 text-[#DFC070] shrink-0" />
                    <span>عيّطلنا</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="min-h-[50px] px-4 rounded-2xl bg-[#141418] border border-zinc-800 hover:border-[#C6A255]/60 text-zinc-100 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <QrCode className="w-4 h-4 text-[#DFC070] shrink-0" />
                    <span>كود المحل QR</span>
                  </button>
                </div>
              </div>

              {/* Clean 3-Step Visual Strip */}
              <div
                dir="rtl"
                className="grid grid-cols-3 gap-2.5 pt-4 border-t border-zinc-800/80"
              >
                <div className="bg-[#111114] border border-zinc-800/80 rounded-2xl p-3.5 text-center space-y-1.5">
                  <Sparkles className="w-4 h-4 text-[#DFC070] mx-auto" />
                  <div className="text-xs sm:text-sm font-bold text-zinc-100">1. سجّل</div>
                  <div className="text-[11px] text-zinc-400">اسمك ورقمك</div>
                </div>
                <div className="bg-[#111114] border border-zinc-800/80 rounded-2xl p-3.5 text-center space-y-1.5">
                  <Scissors className="w-4 h-4 text-[#DFC070] mx-auto" />
                  <div className="text-xs sm:text-sm font-bold text-zinc-100">2. لمّ 5 طوابع</div>
                  <div className="text-[11px] text-zinc-400">كل تحجيمة طابع</div>
                </div>
                <div className="bg-[#111114] border border-zinc-800/80 rounded-2xl p-3.5 text-center space-y-1.5">
                  <Gift className="w-4 h-4 text-[#DFC070] mx-auto" />
                  <div className="text-xs sm:text-sm font-bold text-[#F4E3B2]">3. السادسة بلاش</div>
                  <div className="text-[11px] text-zinc-400">تحجيمة هدية</div>
                </div>
              </div>
            </div>

            {/* Visual Column: Official Dish Barbershop Poster (Also supports 5-tap logo secret unlock) */}
            <div className="lg:col-span-5">
              <div
                onClick={handleLogoSecretTap}
                className="relative rounded-3xl overflow-hidden border border-zinc-800 bg-[#121215] shadow-2xl cursor-pointer select-none"
              >
                <ShopPosterFrame
                  src={settings.shopLogo}
                  alt="Dish Barbershop Since 1983 Official Poster"
                  className="w-full aspect-[4/5]"
                />
                <div
                  dir="ltr"
                  className="absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-black/95 via-black/65 to-transparent flex items-end justify-between gap-3"
                >
                  <div>
                    <div className="font-display text-sm text-white tracking-wider">
                      {settings.shopName}
                    </div>
                    <div className="text-xs text-[#DFC070] font-mono tabular-nums mt-0.5">
                      {settings.shopPhone}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-zinc-200 font-mono">
                    <Instagram className="w-3.5 h-3.5 text-[#DFC070]" />
                    {settings.shopInstagram}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Compact Tunisian Arabic Prices Strip */}
        <section dir="rtl" className="border-t border-zinc-800/80 py-10 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-bold text-white">الأسوام</h2>
              <span dir="ltr" className="font-mono text-xs text-[#DFC070]">
                TND · DT
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DISH_DEFAULT_SERVICES.map((svc) => (
                <div
                  key={svc.id}
                  className="bg-[#121215] border border-zinc-800/90 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <span className="text-sm sm:text-base font-semibold text-zinc-100">
                    {svc.nameAr}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono text-sm sm:text-base font-bold text-[#F4E3B2] tabular-nums whitespace-nowrap"
                  >
                    {svc.priceLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer — No Barber Login, No Demo Links */}
      <footer className="border-t border-zinc-800/80 py-6 px-4 sm:px-8">
        <div
          dir="ltr"
          className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500"
        >
          <div>
            {settings.shopName} · {settings.sinceYear}
          </div>
          <div className="flex items-center gap-5 font-mono">
            <a
              href={`tel:${sanitizePhoneForTel(settings.shopPhone)}`}
              className="hover:text-zinc-200 transition-colors"
            >
              {settings.shopPhone}
            </a>
            <span className="text-zinc-400">{settings.shopInstagram}</span>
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
