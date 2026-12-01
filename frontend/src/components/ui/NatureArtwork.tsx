import React, { useState } from 'react';
import { Sprout } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CartoonFrameProps {
  src: string;
  alt: string;
  aspectClass?: string;
  className?: string;
  badgeText?: string;
}

export const CartoonIllustrationFrame: React.FC<CartoonFrameProps> = ({
  src,
  alt,
  aspectClass = 'aspect-[16/10]',
  className,
  badgeText,
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border-2 border-[#1B3B2B]/15 dark:border-emerald-400/20 bg-gradient-to-br from-[#E6F4EA] via-[#F3F8EE] to-[#FEF3C7] dark:from-[#113125] dark:via-[#0D241B] dark:to-[#163829] shadow-subtle',
        aspectClass,
        className
      )}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
          <MiniForestCanopySvg className="w-40 h-24" />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <Sprout className="h-4 w-4 text-emerald-600" />
            {alt}
          </span>
        </div>
      )}

      {badgeText && (
        <span className="absolute bottom-2.5 left-2.5 rounded-full border border-[#14532D]/20 bg-white/90 dark:bg-[#091C15]/90 backdrop-blur-xs px-2.5 py-0.5 text-[10px] font-bold text-[#14532D] dark:text-emerald-300 shadow-xs">
          {badgeText}
        </span>
      )}
    </div>
  );
};

/**
 * Ilustração vetorial estilo cartoon de bosque, sol e colinas verdes
 * usada em widgets laterais, banners e estados vazios.
 */
export const MiniForestCanopySvg: React.FC<{ className?: string }> = ({
  className = 'w-full h-20',
}) => (
  <svg
    viewBox="0 0 280 90"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Warm Cartoon Sun */}
    <circle
      cx="236"
      cy="24"
      r="13"
      fill="#FBBF24"
      stroke="#143324"
      strokeWidth="2"
    />
    <circle cx="232" cy="20" r="4" fill="#FDE68A" />

    {/* Birds */}
    <path
      d="M168 24C171 20 175 20 178 24C181 20 185 20 188 24"
      stroke="#A7F3D0"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M196 16C198 13 201 13 203 16C205 13 208 13 210 16"
      stroke="#6EE7B7"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    {/* Back Rolling Hill */}
    <path
      d="M0 74C45 52 95 58 145 68C195 78 240 54 280 64V90H0V74Z"
      fill="#166534"
    />

    {/* Cartoon Pine & Round Canopy Trees */}
    {/* Tree 1 (Round) */}
    <rect x="31" y="54" width="6" height="18" rx="2" fill="#78350F" stroke="#0F291E" strokeWidth="1.8" />
    <circle cx="34" cy="44" r="14" fill="#22C55E" stroke="#0F291E" strokeWidth="2" />
    <circle cx="29" cy="40" r="5" fill="#4ADE80" />

    {/* Tree 2 (Pine) */}
    <rect x="75" y="56" width="6" height="18" rx="2" fill="#78350F" stroke="#0F291E" strokeWidth="1.8" />
    <polygon
      points="78,24 60,56 96,56"
      fill="#15803D"
      stroke="#0F291E"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <polygon
      points="78,16 64,43 92,43"
      fill="#22C55E"
      stroke="#0F291E"
      strokeWidth="2"
      strokeLinejoin="round"
    />

    {/* Tree 3 (Round) */}
    <rect x="121" y="58" width="6" height="16" rx="2" fill="#78350F" stroke="#0F291E" strokeWidth="1.8" />
    <circle cx="124" cy="48" r="12" fill="#4ADE80" stroke="#0F291E" strokeWidth="2" />

    {/* Tree 4 (Pine) */}
    <rect x="205" y="55" width="6" height="19" rx="2" fill="#78350F" stroke="#0F291E" strokeWidth="1.8" />
    <polygon
      points="208,28 192,58 224,58"
      fill="#16A34A"
      stroke="#0F291E"
      strokeWidth="2"
      strokeLinejoin="round"
    />

    {/* Foreground Meadow */}
    <path
      d="M0 72C68 64 132 76 205 68C238 64 262 67 280 70V90H0V72Z"
      fill="#15803D"
      stroke="#0F291E"
      strokeWidth="2"
    />
  </svg>
);

export const BotanicalCornerLeaves: React.FC<{ className?: string }> = ({
  className,
}) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={cn('pointer-events-none select-none', className)}
    aria-hidden="true"
  >
    <path
      d="M115 5C72 8 42 36 38 82C84 78 112 48 115 5Z"
      fill="#22C55E"
      fillOpacity="0.14"
      stroke="#15803D"
      strokeOpacity="0.25"
      strokeWidth="2"
    />
    <path
      d="M115 5L52 68"
      stroke="#15803D"
      strokeOpacity="0.22"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M118 48C92 48 72 64 68 94C98 92 116 74 118 48Z"
      fill="#F59E0B"
      fillOpacity="0.12"
    />
  </svg>
);
