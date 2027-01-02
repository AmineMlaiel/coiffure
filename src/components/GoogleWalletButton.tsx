import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ExternalLink, Loader2, Wallet, X } from 'lucide-react';
import { walletClient } from '../lib/walletClient';
import { Customer, ShopSettings } from '../types';

interface GoogleWalletButtonProps {
  customer: Customer;
  settings: ShopSettings;
  personalUrl: string;
  isDemo: boolean;
}

export const GoogleWalletButton: React.FC<GoogleWalletButtonProps> = ({
  customer,
  settings,
  personalUrl,
  isDemo,
}) => {
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(false);
  const [readySaveUrl, setReadySaveUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (isDemo) {
      setConfigured(false);
      return;
    }
    let active = true;
    walletClient.getStatus().then((isConfigured) => {
      if (active) setConfigured(Boolean(isConfigured));
    });
    return () => {
      active = false;
    };
  }, [isDemo]);

  if (!configured) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleAddToWallet = async () => {
    setNotice(null);
    setLoading(true);
    try {
      const res = await walletClient.createSaveLink(customer.cardToken);
      if (res.saveUrl && res.saveUrl.startsWith('https://pay.google.com/gp/v/save/')) {
        if (isInIframe) {
          setReadySaveUrl(res.saveUrl);
        } else {
          window.location.href = res.saveUrl;
        }
        return;
      }
      setNotice(
        res.error ||
          'Google Wallet pass could not be generated. Please check your Issuer ID and Developer permissions.'
      );
      setPreviewOpen(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {readySaveUrl ? (
        <a
          href={readySaveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#C6A255] via-[#DFC070] to-[#C6A255] hover:brightness-105 text-zinc-950 font-bold text-sm transition-all inline-flex items-center justify-center gap-2.5 px-4 shadow-lg"
        >
          <ExternalLink className="w-4 h-4" />
          <span>Open &amp; Save in Google Wallet</span>
        </a>
      ) : (
        <button
          type="button"
          disabled={loading}
          onClick={handleAddToWallet}
          className="w-full min-h-[50px] rounded-2xl bg-[#111114] border border-[#C6A255]/50 hover:border-[#DFC070] text-white font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2.5 px-4 shadow-sm"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#DFC070]" />
          ) : (
            <Wallet className="w-4 h-4 text-[#DFC070]" />
          )}
          <span>
            {loading ? 'Preparing Google Wallet...' : 'Add to Google Wallet · زيدها للـ Wallet'}
          </span>
        </button>
      )}

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Google Wallet Pass Preview"
        >
          <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg text-zinc-100">Google Wallet Card Preview</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Your live Dish Barbershop card with big gold stamps &amp; barber QR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-white"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Realistic Luxury Google Wallet Loyalty Pass Preview */}
            <div className="rounded-3xl bg-[#0E0E11] border border-[#C6A255]/45 overflow-hidden shadow-2xl">
              <div className="px-5 py-4 flex items-center justify-between border-b border-zinc-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FAF0CA] to-[#9A7428] text-zinc-950 font-display font-bold flex items-center justify-center text-sm">
                    D
                  </div>
                  <div className="text-xs font-semibold tracking-wider text-zinc-100">
                    {settings.shopName}
                  </div>
                </div>
                <span className="text-[11px] font-mono text-[#DFC070]">
                  {settings.sinceYear}
                </span>
              </div>

              {/* Dynamic Server-Rendered Hero Preview */}
              <img
                src={`/api/wallet/hero/${encodeURIComponent(customer.cardToken)}.png?s=${customer.currentStamps}&f=${customer.availableFreeHaircuts}`}
                alt={`${customer.fullName} stamps banner`}
                className="w-full h-auto block border-b border-zinc-800/80"
              />

              <div className="p-5 space-y-4">
                <div className="bg-white rounded-2xl p-4 flex flex-col items-center gap-2">
                  <QRCodeSVG
                    value={personalUrl}
                    size={136}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#0A0A0B"
                  />
                  <span className="font-mono text-xs text-zinc-900 font-semibold tabular-nums">
                    {customer.fullName} · {customer.customerId}
                  </span>
                </div>
              </div>
            </div>

            {notice && (
              <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5">
                {notice}
              </div>
            )}

            <div className="text-xs text-zinc-400 leading-relaxed">
              Your web card works immediately on every phone. Once Google approves Publishing Access in Google Pay &amp; Wallet Console, all customers can also save this pass into Google Wallet.
            </div>

            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              Close Preview
            </button>
          </div>
        </div>
      )}
    </>
  );
};
