import { Navigate, useLocation } from 'react-router-dom';

// Keep old bookmarks, notification targets and PayOS return URLs working.
export default function CodFeeWallet() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/wallet', search, hash: hash || '#cod-fee-top-up' }} replace />;
}