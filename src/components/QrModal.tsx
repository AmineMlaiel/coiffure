import React, { useEffect, useId, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Camera, Check, Copy, Printer, Search, X } from 'lucide-react';
import { ShopSettings } from '../types';

interface ShopQrModalProps {
  open: boolean;
  onClose: () => void;
  settings: ShopSettings;
  registerUrl: string;
}

export const ShopQrModal: React.FC<ShopQrModalProps> = ({
  open,
  onClose,
  settings,
  registerUrl,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(registerUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Shop Registration QR Code"
    >
      <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-lg text-zinc-100 tracking-wide">
              Permanent Shop QR Code
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Display at the reception counter or mirror. Customers scan to get their personal digital card.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-6 text-center text-zinc-950 space-y-3">
          <div>
            <div className="font-display font-bold text-lg tracking-[0.14em] text-zinc-950">
              {settings.shopName}
            </div>
            <div className="text-[11px] tracking-[0.22em] text-[#8E6C27] font-semibold">
              {settings.sinceYear} · 5 CUTS = 1 FREE
            </div>
          </div>
          <div className="flex justify-center py-2">
            <QRCodeSVG
              value={registerUrl}
              size={210}
              level="M"
              includeMargin={false}
              bgColor="#FFFFFF"
              fgColor="#0A0A0B"
            />
          </div>
          <p className="text-xs font-medium text-zinc-700">
            Scan to create your personal Dish Barbershop card
          </p>
          <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
            {settings.shopPhone} · {settings.shopInstagram}
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-xs text-zinc-400 font-mono truncate bg-[#0A0A0B] border border-zinc-800 rounded-xl px-3 py-2.5">
            {registerUrl}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium hover:bg-zinc-700 transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6A255] text-zinc-950 text-sm font-semibold hover:bg-[#DFC070] transition-colors"
            >
              <Printer className="w-4 h-4" />
              Print Counter Card
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (rawValue: string) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  onDetected,
}) => {
  const scannerRegionId = useId().replace(/:/g, '');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCameraError(null);

    const startCamera = async () => {
      try {
        const mod = await import('html5-qrcode');
        if (cancelled) return;
        const Html5Qrcode = mod.Html5Qrcode;
        const instance = new Html5Qrcode(scannerRegionId);
        scannerRef.current = instance;
        await instance.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText: string) => {
            instance
              .stop()
              .catch(() => {})
              .finally(() => {
                onDetected(decodedText);
                onClose();
              });
          },
          () => {
            // frame decode miss; ignore
          }
        );
        if (!cancelled) setCameraActive(true);
      } catch (err) {
        if (!cancelled) {
          setCameraActive(false);
          setCameraError(
            err instanceof Error
              ? `Camera unavailable (${err.message}). Enter the Member ID or paste the card link below.`
              : 'Camera permission denied or unavailable. Use manual lookup below.'
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        inst
          .stop()
          .then(() => inst.clear())
          .catch(() => {});
      }
      setCameraActive(false);
    };
  }, [open, scannerRegionId, onDetected, onClose]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    onDetected(manualInput.trim());
    setManualInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Customer QR Code"
    >
      <div className="bg-[#121215] border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-lg text-zinc-100 tracking-wide">
              Scan Customer QR Card
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Point your camera at the customer’s personal digital card to open their record instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative rounded-xl overflow-hidden bg-[#0A0A0B] border border-zinc-800 min-h-[220px] flex items-center justify-center">
          <div id={scannerRegionId} className="w-full" />
          {!cameraActive && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-400 text-xs p-4 text-center">
              <Camera className="w-6 h-6 text-[#C6A255]" />
              <span>Initializing camera scanner...</span>
            </div>
          )}
          {cameraError && (
            <div className="p-5 text-center space-y-2">
              <Camera className="w-6 h-6 text-zinc-500 mx-auto" />
              <p className="text-xs text-zinc-400 leading-relaxed">{cameraError}</p>
            </div>
          )}
        </div>

        <form onSubmit={handleManualSubmit} className="space-y-2.5 pt-2 border-t border-zinc-800">
          <label className="block text-xs text-zinc-400">
            Or enter Member ID (e.g. DSH-1001) or card token
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="DSH-1001 or card link..."
              className="flex-1 min-h-[44px] rounded-xl bg-[#0A0A0B] border border-zinc-800 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#C6A255]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[#C6A255] text-zinc-950 font-semibold text-sm hover:bg-[#DFC070] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              Find
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
