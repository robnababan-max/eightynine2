import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

/**
 * Emblem resmi Kasir UMKM Pro — bersih & mudah dikenali di header kasir maupun HP.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <div className="relative w-10 h-10 rounded-xl bg-[#6F4E37] text-[#F5E6D3] flex items-center justify-center shadow-sm border border-[#5A3E2B]">
        <svg
          width="24"
          height="24"
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <rect
            x="5"
            y="8"
            width="26"
            height="20"
            rx="4"
            stroke="#FFFBF5"
            strokeWidth="2.4"
          />
          <rect x="9" y="12" width="10" height="4.5" rx="1.2" fill="#A3B18A" />
          <circle cx="24.5" cy="14" r="2" fill="#FFFBF5" />
          <path
            d="M9 22H27"
            stroke="#F5E6D3"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="leading-tight whitespace-nowrap">
          <div className="font-display font-extrabold text-base xl:text-lg tracking-tight text-[#3E2723]">
            Kasir UMKM Pro
          </div>
          <div className="text-[11px] font-semibold text-[#6D4C41] tracking-wide">
            Real-Time POS · FIFO · Laporan Aman
          </div>
        </div>
      )}
    </div>
  );
};
