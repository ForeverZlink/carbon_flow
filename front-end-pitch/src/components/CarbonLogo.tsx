interface CarbonLogoProps {
  className?: string;
  inverted?: boolean;
}

export function CarbonLogo({ className = 'w-8 h-8', inverted = false }: CarbonLogoProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="10"
        className={
          inverted
            ? 'fill-emerald-400/20 stroke-emerald-300/50'
            : 'fill-emerald-600 stroke-emerald-700'
        }
        strokeWidth="1.25"
      />
      {/* Friendly organic leaf + clean route path */}
      <path
        d="M10.5 25.5C10.5 16.5 16.5 10.5 25.5 10.5C25.5 19.5 19.5 25.5 10.5 25.5Z"
        className={inverted ? 'fill-emerald-400/30 stroke-emerald-300' : 'fill-emerald-200/35 stroke-white'}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 25.5L19 17"
        className={inverted ? 'stroke-emerald-200' : 'stroke-emerald-100'}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="10.5" cy="25.5" r="2.2" className={inverted ? 'fill-emerald-300' : 'fill-white'} />
      <circle cx="25.5" cy="10.5" r="2.2" className={inverted ? 'fill-amber-300' : 'fill-amber-300'} />
    </svg>
  );
}
