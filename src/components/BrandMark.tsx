import React, { useState } from 'react';
import { Scissors } from 'lucide-react';

interface BrandMarkProps {
  shopName?: string;
  sinceYear?: string;
  compact?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  shopName = 'DISH BARBERSHOP',
  sinceYear = 'SINCE 1983',
  compact = false,
}) => {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#C6A255] via-[#DFC070] to-[#9E7C36] flex items-center justify-center text-[#0A0A0B] shadow-sm shrink-0">
        <span className="font-display font-bold text-lg leading-none tracking-tight">D</span>
      </div>
      <div className="leading-none">
        <div className="font-display font-bold tracking-[0.12em] text-zinc-100 text-sm sm:text-base whitespace-nowrap">
          {shopName}
        </div>
        {!compact && (
          <div className="text-[11px] text-[#C6A255] tracking-[0.2em] mt-1 whitespace-nowrap">
            {sinceYear}
          </div>
        )}
      </div>
    </div>
  );
};

interface ShopPosterFrameProps {
  src?: string;
  alt?: string;
  className?: string;
}

export const ShopPosterFrame: React.FC<ShopPosterFrameProps> = ({
  src = '/assets/aistudio/image_d7a2f23d.png',
  alt = 'Dish Barbershop Since 1983 Price List & Heritage Poster',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#191612] via-[#111113] to-[#0A0A0B] border border-zinc-800 p-8 text-center ${className}`}
      >
        <Scissors className="w-8 h-8 text-[#C6A255] mb-3" />
        <p className="font-display text-xl tracking-[0.16em] text-zinc-100">DISH BARBERSHOP</p>
        <p className="text-xs text-[#C6A255] tracking-[0.24em] mt-1">SINCE 1983</p>
        <p className="text-xs text-zinc-400 mt-4 font-mono tabular-nums">+216 50 785 436 · @HAMMA.HMIDA</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#121215] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
    </div>
  );
};
