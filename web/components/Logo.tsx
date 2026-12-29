/** The same picture as `public/icon.svg`, without its background. */
export const Logo = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="4 5 24 22" aria-hidden="true">
    <rect x="6" y="8" width="12" height="17" rx="2" fill="#45c9b6" transform="rotate(-12 12 16)" />
    <rect x="10" y="7" width="12" height="17" rx="2" fill="#e2a93b" />
    <rect x="14" y="8" width="12" height="17" rx="2" fill="#e06a4a" transform="rotate(12 20 16)" />
  </svg>
)
