import { useId } from 'react';

type LogoProps = {
  className?: string;
  markClassName?: string;
  showWordmark?: boolean;
};

export default function Logo({
  className = '',
  markClassName = 'h-8 w-8',
  showWordmark = true
}: LogoProps) {
  const uid = useId().replace(/:/g, '');
  const a = `ae-a-${uid}`;
  const e = `ae-e-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        className={markClassName}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={a} x1="2" y1="8" x2="38" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F0ABFC"/>
            <stop offset="42%" stopColor="#D946EF"/>
            <stop offset="100%" stopColor="#7C3AED"/>
          </linearGradient>
          <linearGradient id={e} x1="28" y1="8" x2="62" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8"/>
            <stop offset="48%" stopColor="#22D3EE"/>
            <stop offset="100%" stopColor="#2DD4BF"/>
          </linearGradient>
        </defs>
        <g transform="rotate(-7 32 32)" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="20.4" cy="32" r="15.2" stroke={`url(#${a})`} strokeWidth="6.8"/>
          <path d="M35.6 16.8 V47.2" stroke={`url(#${a})`} strokeWidth="6.8"/>
          <path d="M58.8 19.8 A15.2 15.2 0 1 0 58.8 44.2" stroke={`url(#${e})`} strokeWidth="6.8"/>
          <path d="M35.6 32 H61.4" stroke={`url(#${e})`} strokeWidth="6.8"/>
        </g>
      </svg>
      {showWordmark && <span className="font-bold tracking-tight">aegis</span>}
    </span>
  );
}
