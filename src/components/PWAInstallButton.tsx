import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-[#C6A255] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'min-h-[44px] px-4 text-xs sm:text-sm font-medium w-full'
        }`}
      >
        <Download className="w-4 h-4 text-[#C6A255] shrink-0" />
        <span>Save Offline to Home Screen</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-[#C6A255] transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'min-h-[44px] px-4 text-xs sm:text-sm font-medium w-full'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[#C6A255] shrink-0" />
          <span>Save Card on iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Save Dish Barbershop Card on iPhone"
          >
            <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-sm w-full p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-lg text-zinc-100">Save to iPhone Home Screen</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-white"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-zinc-300 list-decimal ps-5">
                <li>
                  Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Open your Dish Barbershop card anytime — even offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070]"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-[#C6A255] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'min-h-[44px] px-4 text-xs sm:text-sm font-medium w-full'
        }`}
      >
        <Smartphone className="w-4 h-4 text-[#C6A255] shrink-0" />
        <span>{compact ? 'Save Offline App' : 'Add Card to Home Screen (Offline)'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Dish Barbershop Card to Home Screen"
        >
          <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg text-zinc-100">Save Card to Home Screen</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-white"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              100% free — works on Android &amp; iPhone with no app store download.
            </p>
            <ol className="space-y-2.5 text-sm text-zinc-300 list-decimal ps-5">
              <li>
                Open your browser menu (<strong className="text-white">⋮</strong> on Android Chrome or <strong className="text-white">Share</strong> on iPhone Safari).
              </li>
              <li>
                Tap <strong className="text-white">Add to Home Screen</strong> (or <strong className="text-white">Install App</strong>).
              </li>
              <li>
                Tap the <strong className="text-white">Dish Barbershop</strong> icon anytime to open your card — even offline.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070]"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl bg-[#1C1914] border border-[#C6A255]/50 px-3.5 py-2 text-xs font-medium text-[#F4E3B2] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#DFC070] shrink-0" />
      <span>Offline Mode — Showing saved card</span>
    </div>
  );
};
