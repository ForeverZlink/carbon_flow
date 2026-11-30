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
        rx="8"
        className={
          inverted
            ? 'fill-white/10 stroke-white/20'
            : 'fill-[#0F172A] stroke-[#0F172A]'
        }
        strokeWidth="1.25"
      />
      {/* Node lineage + reverse-loop vector */}
      <path
        d="M11 12.5H21.5C23.9853 12.5 26 14.5147 26 17C26 19.4853 23.9853 21.5 21.5 21.5H14.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M17.5 18.5L14 21.5L17.5 24.5"
        stroke="#34D399"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="11" cy="12.5" r="2.25" fill="#34D399" />
      <circle cx="25" cy="12.5" r="1.75" fill="#94A3B8" />
    </svg>
  );
}
