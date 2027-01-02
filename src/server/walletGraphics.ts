import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

export interface WalletHeroInput {
  fullName: string;
  customerId: string;
  currentStamps: number;
  availableFreeHaircuts: number;
}

const CANDIDATE_FONT_FILES = [
  '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  '/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Bold.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
];

const AVAILABLE_FONT_FILES = CANDIDATE_FONT_FILES.filter((p) => {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
});

function escapeXml(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateDisplay(raw: string, maxChars: number): string {
  const clean = raw.trim().replace(/\s+/g, ' ');
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1)}…`;
}

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function renderSvgToPng(svg: string, width: number): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: width,
    },
    font: {
      fontFiles: AVAILABLE_FONT_FILES,
      loadSystemFonts: AVAILABLE_FONT_FILES.length === 0,
      defaultFontFamily: 'Noto Sans',
    },
  });
  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}

/**
 * Generates a crisp 512x512 luxury gold-on-obsidian Dish Barbershop emblem PNG
 * for the Google Wallet LoyaltyClass programLogo.
 */
let cachedLogoPng: Buffer | null = null;

export function renderWalletLogoPng(): Buffer {
  if (cachedLogoPng) return cachedLogoPng;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="38%" r="68%">
      <stop offset="0%" stop-color="#221D14" />
      <stop offset="65%" stop-color="#111114" />
      <stop offset="100%" stop-color="#09090B" />
    </radialGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FAF0CA" />
      <stop offset="48%" stop-color="#D4AF5A" />
      <stop offset="100%" stop-color="#9A7428" />
    </linearGradient>
  </defs>

  <rect width="512" height="512" fill="url(#bgGlow)" />

  <!-- Outer & inner double gold crest rings -->
  <circle cx="256" cy="256" r="224" fill="none" stroke="url(#goldGrad)" stroke-width="8" />
  <circle cx="256" cy="256" r="206" fill="none" stroke="#C6A255" stroke-opacity="0.45" stroke-width="2.5" />

  <!-- Crossed Barber Scissors Emblem -->
  <g transform="translate(256, 178) scale(3.2)" fill="none" stroke="url(#goldGrad)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="-8" cy="-6" r="4.2" />
    <circle cx="-8" cy="6" r="4.2" />
    <line x1="-4.5" y1="-3.5" x2="11" y2="7.5" />
    <line x1="-4.5" y1="3.5" x2="11" y2="-7.5" />
    <circle cx="0.6" cy="0" r="1.1" fill="#FAF0CA" stroke="none" />
  </g>

  <!-- Brand Wordmark -->
  <text x="256" y="316" text-anchor="middle" font-family="Noto Serif, Noto Sans, DejaVu Sans" font-weight="700" font-size="84" letter-spacing="10" fill="url(#goldGrad)">DISH</text>
  <line x1="146" y1="336" x2="366" y2="336" stroke="#C6A255" stroke-opacity="0.55" stroke-width="2" />
  <text x="256" y="376" text-anchor="middle" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="24" letter-spacing="6" fill="#E4D2A4">BARBERSHOP</text>
  <text x="256" y="416" text-anchor="middle" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="22" letter-spacing="5" fill="#C6A255">SINCE 1983</text>
</svg>`;

  cachedLogoPng = renderSvgToPng(svg, 512);
  return cachedLogoPng;
}

/**
 * Generates a dynamic 1032x336 Google Wallet Hero Banner PNG featuring:
 * - Prominent client full name & member ID
 * - 5 HUGE sculpted brushed-gold / dark-obsidian stamp medallions
 * - Live stamp progress or Free Haircut Ready badge
 */
export function renderWalletHeroPng(input: WalletHeroInput): Buffer {
  const clampedStamps = Math.max(0, Math.min(5, Math.floor(input.currentStamps || 0)));
  const freeCuts = Math.max(0, Math.floor(input.availableFreeHaircuts || 0));
  const showFullGoldCelebration = freeCuts > 0 && clampedStamps === 0;
  const filledCount = showFullGoldCelebration ? 5 : clampedStamps;

  const displayName = escapeXml(truncateDisplay(input.fullName || 'VIP Member', 26));
  const displayId = escapeXml(truncateDisplay(input.customerId || 'DSH-VIP', 16));
  const nameFontFamily = containsArabic(input.fullName)
    ? 'Noto Naskh Arabic, Noto Sans, DejaVu Sans'
    : 'Noto Sans, DejaVu Sans';

  const badgeText =
    freeCuts > 0
      ? `${freeCuts} FREE CUT${freeCuts === 1 ? '' : 'S'} READY`
      : `${clampedStamps} / 5 STAMPS`;

  const remaining = Math.max(0, 5 - clampedStamps);
  const footerText =
    freeCuts > 0
      ? `FREE HAIRCUT UNLOCKED  •  SHOW THIS CARD QR TO YOUR BARBER`
      : remaining === 1
      ? `1 MORE PAID HAIRCUT FOR A FREE CUT  •  SHOW QR TO BARBER`
      : `${remaining} MORE PAID HAIRCUTS FOR A FREE CUT  •  DISH BARBERSHOP 1983`;

  const centersX = [136, 326, 516, 706, 896];
  const cy = 204;
  const radius = 64;

  // Progress track behind the 5 medallions
  const trackStartX = centersX[0];
  const trackEndX = centersX[4];
  const activeTrackEndX =
    filledCount <= 1
      ? trackStartX
      : centersX[Math.min(4, filledCount - 1)];

  const medallionsSvg = centersX
    .map((cx, idx) => {
      const isFilled = idx < filledCount;
      const isFifth = idx === 4;

      if (isFilled) {
        return `
    <!-- Filled Gold Medallion ${idx + 1} -->
    <g>
      <circle cx="${cx}" cy="${cy}" r="${radius + 10}" fill="#D4AF5A" fill-opacity="0.16" />
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="url(#goldMedallion)" stroke="#FAF0CA" stroke-opacity="0.85" stroke-width="3" />
      <circle cx="${cx}" cy="${cy}" r="${radius - 10}" fill="none" stroke="#0B0B0D" stroke-opacity="0.28" stroke-width="2" />
      <!-- Bold Barber Scissors Icon -->
      <g transform="translate(${cx}, ${cy}) scale(2.45)" fill="none" stroke="#0B0B0D" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="-7.5" cy="-5.8" r="3.9" />
        <circle cx="-7.5" cy="5.8" r="3.9" />
        <line x1="-4.2" y1="-3.3" x2="10.5" y2="7.2" />
        <line x1="-4.2" y1="3.3" x2="10.5" y2="-7.2" />
        <circle cx="0.6" cy="0" r="1.05" fill="#0B0B0D" stroke="none" />
      </g>
    </g>`;
      }

      if (isFifth) {
        return `
    <!-- 5th Reward Slot (Empty) -->
    <g>
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="#1A160E" stroke="#C6A255" stroke-width="3.5" stroke-dasharray="10 7" />
      <!-- Gift Box Icon -->
      <g transform="translate(${cx}, ${cy - 12}) scale(1.65)" fill="none" stroke="#DFC070" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        <rect x="-10" y="-2" width="20" height="5" rx="1.5" />
        <path d="M-8 3 v10 a2 2 0 0 0 2 2 h12 a2 2 0 0 0 2 -2 v-10" />
        <line x1="0" y1="-2" x2="0" y2="15" />
        <path d="M0 -2 C-2 -9 -8 -9 -8 -5 C-8 -2 -3 -2 0 -2 Z" />
        <path d="M0 -2 C2 -9 8 -9 8 -5 C8 -2 3 -2 0 -2 Z" />
      </g>
      <text x="${cx}" y="${cy + 38}" text-anchor="middle" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="18" letter-spacing="2" fill="#DFC070">FREE</text>
    </g>`;
      }

      return `
    <!-- Empty Stamp Slot ${idx + 1} -->
    <g>
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="#141418" stroke="#4B4B55" stroke-width="3.5" stroke-dasharray="10 7" />
      <circle cx="${cx}" cy="${cy}" r="${radius - 10}" fill="none" stroke="#27272A" stroke-width="1.5" />
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="40" fill="#71717A">${idx + 1}</text>
    </g>`;
    })
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1032" height="336" viewBox="0 0 1032 336">
  <defs>
    <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0A0A0D" />
      <stop offset="50%" stop-color="#171511" />
      <stop offset="100%" stop-color="#0B0B0E" />
    </linearGradient>
    <radialGradient id="topGlow" cx="50%" cy="60%" r="55%">
      <stop offset="0%" stop-color="#C6A255" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#C6A255" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="goldMedallion" x1="15%" y1="5%" x2="85%" y2="95%">
      <stop offset="0%" stop-color="#FAF0CA" />
      <stop offset="45%" stop-color="#DFC070" />
      <stop offset="78%" stop-color="#C6A255" />
      <stop offset="100%" stop-color="#8A6621" />
    </linearGradient>
    <linearGradient id="goldTrack" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C6A255" />
      <stop offset="100%" stop-color="#FAF0CA" />
    </linearGradient>
    <linearGradient id="badgeFill" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${freeCuts > 0 ? '#FAF0CA' : '#262014'}" />
      <stop offset="100%" stop-color="${freeCuts > 0 ? '#C6A255' : '#191610'}" />
    </linearGradient>
  </defs>

  <!-- Obsidian Matte Background -->
  <rect width="1032" height="336" fill="url(#cardBg)" />
  <rect width="1032" height="336" fill="url(#topGlow)" />

  <!-- Subtle Luxury Double Gold Border Frame -->
  <rect x="14" y="14" width="1004" height="308" rx="22" fill="none" stroke="#C6A255" stroke-opacity="0.35" stroke-width="2" />
  <rect x="20" y="20" width="992" height="296" rx="18" fill="none" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1" />

  <!-- TOP ROW: Client Name & Member ID on Left + Stamp Status Badge on Right -->
  <text x="48" y="50" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="14" letter-spacing="3.5" fill="#C6A255">VIP MEMBER  ·  ${displayId}</text>
  <text x="48" y="94" font-family="${nameFontFamily}" font-weight="700" font-size="38" fill="#FFFFFF">${displayName}</text>

  <!-- Top Right Status Badge -->
  <rect x="708" y="34" width="276" height="58" rx="16" fill="url(#badgeFill)" stroke="#DFC070" stroke-opacity="${freeCuts > 0 ? '1' : '0.65'}" stroke-width="2" />
  <text x="846" y="71" text-anchor="middle" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="22" letter-spacing="1.5" fill="${freeCuts > 0 ? '#0B0B0D' : '#F4E3B2'}">${escapeXml(badgeText)}</text>

  <!-- Hairline divider -->
  <line x1="48" y1="116" x2="984" y2="116" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="1.5" />

  <!-- Progress Track Behind the 5 Huge Stamp Medallions -->
  <rect x="${trackStartX}" y="${cy - 4}" width="${trackEndX - trackStartX}" height="8" rx="4" fill="#27272A" />
  ${
    filledCount > 1
      ? `<rect x="${trackStartX}" y="${cy - 4}" width="${activeTrackEndX - trackStartX}" height="8" rx="4" fill="url(#goldTrack)" />`
      : ''
  }

  <!-- 5 HUGE STAMP MEDALLIONS -->
  ${medallionsSvg}

  <!-- Bottom Micro-Footer -->
  <text x="516" y="304" text-anchor="middle" font-family="JetBrains Mono, Noto Sans" font-weight="700" font-size="14" letter-spacing="2.4" fill="#A1A1AA">${escapeXml(footerText)}</text>
</svg>`;

  return renderSvgToPng(svg, 1032);
}
