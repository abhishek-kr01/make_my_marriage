export function BrandMark({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
    >
      <rect x="2" y="2" width="28" height="28" rx="7" strokeWidth="1.6" />
      <path
        d="M8 22V11.5L13.5 17L16 14.5M24 22V11.5L18.5 17L16 14.5"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="10" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}
