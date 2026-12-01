import { createContext, useContext } from 'react';

// Outside the application provider (for example a server-rendered preview),
// verification is unknown and never grants PASS or wallet access.
export const PassVerificationContext = createContext({ data: null, loading: true, error: '', notFound: false, status: 'LOADING', reload() {} });
export const usePassVerification = () => useContext(PassVerificationContext);
