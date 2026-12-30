import React, { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Download, Loader2 } from 'lucide-react';
import { Customer, ShopSettings, VALIDATION } from '../types';

interface SaveCardPassButtonProps {
  customer: Customer;
  settings: ShopSettings;
  personalUrl: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const SaveCardPassButton: React.FC<SaveCardPassButtonProps> = ({
  customer,
  settings,
  personalUrl,
}) => {
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleDownloadPass = async () => {
    setBusy(true);
    try {
      const width = 1080;
      const height = 1520;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = '#0A0A0B';
      ctx.fillRect(0, 0, width, height);

      // Metallic card surface
      const pad = 48;
      const cardW = width - pad * 2;
      const cardH = height - pad * 2;
      const bgGrad = ctx.createLinearGradient(pad, pad, width - pad, height - pad);
      bgGrad.addColorStop(0, '#1B1A17');
      bgGrad.addColorStop(0.45, '#111114');
      bgGrad.addColorStop(1, '#181612');

      drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      // Brushed gold border
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(198, 162, 85, 0.55)';
      ctx.stroke();

      // Top gold accent bar
      const topGrad = ctx.createLinearGradient(pad + 60, 0, width - pad - 60, 0);
      topGrad.addColorStop(0, 'rgba(198,162,85,0)');
      topGrad.addColorStop(0.5, '#DFC070');
      topGrad.addColorStop(1, 'rgba(198,162,85,0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(pad + 60, pad + 3, cardW - 120, 4);

      // Brand header
      const innerX = pad + 64;
      const innerRight = width - pad - 64;

      // Circular gold monogram
      ctx.beginPath();
      ctx.arc(innerX + 40, pad + 104, 40, 0, Math.PI * 2);
      const badgeGrad = ctx.createLinearGradient(innerX, pad + 64, innerX + 80, pad + 144);
      badgeGrad.addColorStop(0, '#DFC070');
      badgeGrad.addColorStop(1, '#9E7C36');
      ctx.fillStyle = badgeGrad;
      ctx.fill();

      ctx.fillStyle = '#0A0A0B';
      ctx.font = '700 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('D', innerX + 40, pad + 106);

      // Shop Name & Since
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#F4E3B2';
      ctx.font = '700 42px Georgia, serif';
      ctx.fillText(settings.shopName.toUpperCase(), innerX + 104, pad + 102);

      ctx.fillStyle = '#A1A1AA';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(settings.sinceYear.toUpperCase(), innerX + 106, pad + 138);

      // Customer ID (top right)
      ctx.textAlign = 'right';
      ctx.fillStyle = '#71717A';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('MEMBER ID', innerRight, pad + 88);
      ctx.fillStyle = '#F4E3B2';
      ctx.font = '700 32px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(customer.customerId, innerRight, pad + 130);

      // Divider
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, pad + 188);
      ctx.lineTo(innerRight, pad + 188);
      ctx.stroke();

      // Customer Name & Phone
      ctx.textAlign = 'left';
      ctx.fillStyle = '#A1A1AA';
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('LOYALTY MEMBER', innerX, pad + 250);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 54px Georgia, serif';
      ctx.fillText(customer.fullName.slice(0, 28), innerX, pad + 318);

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '500 30px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(customer.phoneNumber, innerX, pad + 368);

      // Stamp Section
      const stampsRequired = settings.stampsRequired || VALIDATION.STAMPS_REQUIRED;
      const stampSectionY = pad + 430;

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('LOYALTY STAMPS (5 PAID = 1 FREE)', innerX, stampSectionY);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#F4E3B2';
      ctx.font = '700 30px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`${customer.currentStamps} / ${stampsRequired}`, innerRight, stampSectionY);

      // 5 Visual Stamp Boxes
      const gap = 24;
      const availW = innerRight - innerX;
      const boxSize = Math.floor((availW - gap * (stampsRequired - 1)) / stampsRequired);
      const boxesY = stampSectionY + 34;

      for (let i = 0; i < stampsRequired; i++) {
        const bx = innerX + i * (boxSize + gap);
        const filled = i < customer.currentStamps;
        drawRoundedRect(ctx, bx, boxesY, boxSize, boxSize, 26);

        if (filled) {
          const sGrad = ctx.createLinearGradient(bx, boxesY, bx + boxSize, boxesY + boxSize);
          sGrad.addColorStop(0, '#DFC070');
          sGrad.addColorStop(1, '#9E7C36');
          ctx.fillStyle = sGrad;
          ctx.fill();

          ctx.fillStyle = '#0A0A0B';
          ctx.font = '700 58px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', bx + boxSize / 2, boxesY + boxSize / 2 + 4);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.03)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(161,161,170,0.35)';
          ctx.stroke();

          ctx.fillStyle = '#71717A';
          ctx.font = '600 36px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${i + 1}`, bx + boxSize / 2, boxesY + boxSize / 2 + 2);
        }
      }

      // Reward Status Banner
      const bannerY = boxesY + boxSize + 36;
      ctx.textBaseline = 'alphabetic';
      drawRoundedRect(ctx, innerX, bannerY, availW, 74, 20);
      if (customer.availableFreeHaircuts > 0) {
        ctx.fillStyle = 'rgba(198, 162, 85, 0.2)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(223, 192, 112, 0.65)';
        ctx.stroke();
        ctx.fillStyle = '#F4E3B2';
        ctx.font = '700 28px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `★ FREE HAIRCUT REWARD READY (${customer.availableFreeHaircuts} AVAILABLE)`,
          width / 2,
          bannerY + 47
        );
      } else {
        const remaining = Math.max(0, stampsRequired - customer.currentStamps);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.stroke();
        ctx.fillStyle = '#D4D4D8';
        ctx.font = '500 26px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${remaining} more paid haircut${remaining === 1 ? '' : 's'} to earn a FREE haircut`,
          width / 2,
          bannerY + 47
        );
      }

      // Scannable White QR Box
      const qrBoxSize = 468;
      const qrBoxX = Math.floor((width - qrBoxSize) / 2);
      const qrBoxY = bannerY + 114;

      drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize + 56, 36);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      const sourceQr = qrCanvasRef.current;
      if (sourceQr) {
        ctx.drawImage(sourceQr, qrBoxX + 34, qrBoxY + 26, 400, 400);
      }

      ctx.fillStyle = '#0A0A0B';
      ctx.font = '700 28px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(customer.customerId, width / 2, qrBoxY + qrBoxSize + 24);

      // Footer
      ctx.fillStyle = '#A1A1AA';
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Show this QR code to your barber after every haircut',
        width / 2,
        height - pad - 102
      );

      ctx.fillStyle = '#DFC070';
      ctx.font = '600 26px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(
        `${settings.shopPhone}   ·   ${settings.shopInstagram}`,
        width / 2,
        height - pad - 54
      );

      // Download PNG
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `dish-barbershop-${customer.customerId.toLowerCase()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setSaved(true);
      setTimeout(() => setSaved(false), 3500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      {/* Hidden high-resolution QR canvas used to draw the crisp offline pass PNG */}
      <div className="hidden" aria-hidden="true">
        <QRCodeCanvas
          ref={qrCanvasRef}
          value={personalUrl}
          size={400}
          level="M"
          bgColor="#FFFFFF"
          fgColor="#0A0A0B"
          includeMargin
        />
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={handleDownloadPass}
        className="w-full min-h-[46px] rounded-xl bg-black border border-[#C6A255]/50 hover:border-[#DFC070] text-white font-semibold text-xs sm:text-sm transition-colors inline-flex items-center justify-center gap-2.5 px-4 shadow-sm"
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#DFC070]" />
        ) : saved ? (
          <Check className="w-4 h-4 text-emerald-400" />
        ) : (
          <Download className="w-4 h-4 text-[#DFC070]" />
        )}
        <span>
          {busy
            ? 'Creating Offline Card...'
            : saved
            ? 'Card Saved to Phone Gallery'
            : 'Save Offline Card to Phone (PNG)'}
        </span>
      </button>
    </div>
  );
};
