import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createAuthUserActions } from './authUserActions.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { LOCAL_STORAGE_VERSION, migrateLocalData, persistedLocalData, mergeLocalData } from '../lib/localDataMigration.js';

const useStore = create(persist((set, get) => ({
  users: [],
  currentUser: null,
  shopApplications: [],
  sellerVerifications: [],
  legacyArchive: { data: {} },
  ...createAuthUserActions(set, get),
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
