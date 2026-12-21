/** Original artwork: a happy page being framed by the scanner. */
export function Mascot() {
  return (
    <svg className="mascot" viewBox="0 0 120 120" aria-hidden="true">
      <g transform="rotate(-8 60 62)">
        <rect x="32" y="26" width="56" height="72" rx="9" fill="#fff" />
        <path d="M70 26h9a9 9 0 0 1 9 9v9H76a6 6 0 0 1-6-6z" fill="#ffd9a8" />
        <circle cx="49" cy="58" r="4" fill="#2b1d5c" />
        <circle cx="71" cy="58" r="4" fill="#2b1d5c" />
        <path
          d="M50 69q10 10 20 0"
          fill="none"
          stroke="#2b1d5c"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="42" cy="68" r="4.5" fill="#ff9bb8" />
        <circle cx="78" cy="68" r="4.5" fill="#ff9bb8" />
        <path d="M44 84h32" stroke="#c9bfff" strokeWidth="5" strokeLinecap="round" />
      </g>
      <path
        d="M14 34V20q0-6 6-6h14M86 14h14q6 0 6 6v14M106 86v14q0 6-6 6H86M34 106H20q-6 0-6-6V86"
        fill="none"
        stroke="#ffe14d"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d4aff" />
          <stop offset="0.55" stopColor="#ff4f8b" />
          <stop offset="1" stopColor="#ff9f2e" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#logo)" />
      <path d="M12 30V14q0-4 4-4h13q0 17-17 20z" fill="#fff" />
      <path d="M13 29 24 17" stroke="#ff4f8b" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
