import { useState } from 'react';
import { Sprout } from 'lucide-react';

interface IllustratedFrameProps {
  src: string;
  alt: string;
  aspectClass?: string;
  className?: string;
  fallbackTitle?: string;
  priority?: boolean;
}

export function IllustratedFrame({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  className = '',
  fallbackTitle = 'Ilustração CarbonEngine',
  priority = false,
}: IllustratedFrameProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-emerald-100 via-teal-50 to-amber-50 text-emerald-900 p-6 ${aspectClass} ${className}`}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600/15 text-emerald-700">
          <Sprout className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-center">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-emerald-100/60 ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );
}
