export default function PickupIcon({ size = 24, strokeWidth = 1.6, ...props }) {
  return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M8 3 5.2 4.1 2.5 7.3l2.6 2.5 1.6-1.2V20h7.1M16 3l2.8 1.1 2.7 3.2-2.6 2.5-1.6-1.2v2.1" />
    <path d="M8 3c.5 1.7 1.9 2.5 4 2.5S15.5 4.7 16 3" />
    <rect x="14.2" y="14.6" width="7" height="6.4" rx="1.1" />
    <path d="M15.8 14.6v-1.5a1.9 1.9 0 0 1 3.8 0v1.5M17.7 17.2v1.2" />
  </svg>;
}
