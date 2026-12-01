export default function RatingStar({ selected = false, size = 32 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40">
    <path d="M20 3.5 25 13.8l11.4 1.6-8.2 8 1.9 11.3L20 29.4 9.9 34.7l1.9-11.3-8.2-8L15 13.8Z" fill={selected ? '#355f80' : '#f6f1e7'} stroke={selected ? '#f6f1e7' : '#355f80'} strokeWidth="1.5" strokeDasharray="2.3 2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
