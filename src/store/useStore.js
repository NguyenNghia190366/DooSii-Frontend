import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { usersData } from '../data/legacyVerificationUsers.js';
import { createAuthUserActions } from './authUserActions.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { LOCAL_STORAGE_VERSION, migrateLocalData, persistedLocalData, mergeLocalData } from '../lib/localDataMigration.js';

const useStore = create(persist((set, get) => ({
  users: usersData,
  currentUser: null,
  shopApplications: [],
  sellerVerifications: [],
  legacyArchive: { data: {} },
  ...createAuthUserActions(set, get),
  reviewSellerVerification: (verificationId, decision, reason = '') => {
    if (get().currentUser?.role !== 'Admin') {
      return { success: false, error: 'Chỉ admin có thể xét duyệt hồ sơ.' };
    }
    const verification = get().sellerVerifications.find(item => item.id === verificationId);
    if (!verification || verification.status !== 'pending') {
      return { success: false, error: 'Hồ sơ không tồn tại hoặc đã được xét duyệt.' };
    }
    if (!['approved', 'rejected'].includes(decision)) {
      return { success: false, error: 'Quyết định xét duyệt không hợp lệ.' };
    }
    const rejectionReason = reason.trim();
    if (decision === 'rejected' && !rejectionReason) {
      return { success: false, error: 'Vui lòng nhập lý do từ chối.' };
    }
    const owner = get().users.find(user => user.id === verification.userId);
    if (!owner) return { success: false, error: 'Không tìm thấy người đăng ký.' };
    const reviewedAt = new Date().toISOString();
    set(state => ({
      sellerVerifications: state.sellerVerifications.map(item => item.id === verificationId
        ? { ...item, status: decision, rejectionReason, reviewedAt } : item),
      users: decision === 'approved' ? state.users.map(user => user.id === owner.id
        ? { ...user, role: 'CasualSeller', isAbleToSell: true, cccd: verification.cccd } : user) : state.users,
    }));
    return { success: true };
  },
}), {
  name: 'doosii-storage',
  version: LOCAL_STORAGE_VERSION,
  migrate: migrateLocalData,
  partialize: persistedLocalData,
  // Sanitize even an already versioned payload: retired keys cannot resurrect.
  merge: mergeLocalData,
}));

tokenStorage.subscribe(() => {
  useStore.setState({ currentUser: null, shopApplications: [], authError: '', authReady: true });
});

export default useStore;
