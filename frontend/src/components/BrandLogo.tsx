export function BrandLogo({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tl-hex-grad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="55%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <path
        d="M18 3L31 10.5V25.5L18 33L5 25.5V10.5L18 3Z"
        fill="rgba(16, 185, 129, 0.14)"
        stroke="url(#tl-hex-grad)"
        strokeWidth="2"
      />
      <path
        d="M18 9.5L25.5 13.8V22.2L18 26.5L10.5 22.2V13.8L18 9.5Z"
        fill="rgba(52, 211, 153, 0.18)"
        stroke="#6ee7b7"
        strokeWidth="1.35"
      />
      <path
        d="M18 9.5V18M18 18L25.5 22.2M18 18L10.5 22.2"
        stroke="#a7f3d0"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.3" fill="#ecfdf5" />
    </svg>
  );
}
