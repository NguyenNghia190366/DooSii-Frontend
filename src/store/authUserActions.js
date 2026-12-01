import { authApi } from '../api/authApi.js';
import { userApi } from '../api/userApi.js';
import { tokenStorage } from '../api/tokenStorage.js';
import { getApiError } from '../api/axiosClient.js';
import { adaptApplication, adaptUser, applicationPayload } from '../lib/userAdapter.js';

export function createAuthUserActions(set, get, dependencies = {}) {
  const auth = dependencies.auth || authApi;
  const userApiClient = dependencies.user || userApi;
  const session = dependencies.session || tokenStorage;
  let restoreEntry;
  let authAttempt = 0;
  const active = (epoch, id) => session.epoch() === epoch && get().currentUser?.id === id;
  const saveUser = user => set(state => ({ currentUser: user, users: [...state.users.filter(item => item.id !== user.id), user] }));
  const fail = error => ({ success: false, error: getApiError(error) });
  const actions = {
    authReady: false,
    authError: '',
    login: async (email, password) => {
      const attempt = ++authAttempt;
      const epoch = session.epoch();
      try {
        const response = await auth.login({ email: email.trim(), password });
        const user = adaptUser(response.user);
        if (attempt !== authAttempt || epoch !== session.epoch()) return { success: false, error: 'Yêu cầu đăng nhập đã thay đổi.' };
        if (!response.token || !response.refreshToken) throw new Error('Response phiên đăng nhập không hợp lệ.');
        session.set(response);
        set({ shopApplications: [], authReady: true, authError: '' });
        saveUser(user);
        return { success: true, user };
      } catch (error) { return fail(error); }
    },
    register: async ({ fullname, email, password }) => {
      try {
        await auth.register({ fullName: fullname.trim(), email: email.trim(), password });
        return { success: true };
      } catch (error) { return fail(error); }
    },
    logout: () => {
      authAttempt += 1;
      session.clear();
      set({ currentUser: null, shopApplications: [], authReady: true, authError: '' });
    },
    restoreSession: () => {
      const epoch = session.epoch();
      if (restoreEntry?.epoch === epoch) return restoreEntry.promise;
      if (!session.get()) {
        set({ currentUser: null, authReady: true, authError: '' });
        return Promise.resolve();
      }
      set({ authReady: false, authError: '' });
      const entry = { epoch };
      entry.promise = auth.me().then(response => {
        if (session.epoch() === epoch) saveUser(adaptUser(response));
      }).catch(error => {
        if (session.epoch() === epoch) set({ authError: getApiError(error) });
      }).finally(() => {
        if (session.epoch() === epoch || !session.get()) set({ authReady: true });
        if (restoreEntry === entry) restoreEntry = undefined;
      });
      restoreEntry = entry;
      return entry.promise;
    },
    updateProfile: async profile => {
      const actor = get().currentUser;
      if (!actor) return { success: false, error: 'Vui lòng đăng nhập để cập nhật hồ sơ.' };
      const fullname = profile.fullname.trim();
      const avatar = profile.avatar.trim();
      if (!fullname || fullname.length > 100) return { success: false, error: 'Họ và tên phải có từ 1 đến 100 ký tự.' };
      if (avatar.length > 500 || (avatar && !/^https?:\/\//i.test(avatar) && !/^\/(?!\/)/.test(avatar))) {
        return { success: false, error: 'Ảnh đại diện cần là URL http(s) hoặc đường dẫn trong ứng dụng, tối đa 500 ký tự.' };
      }
      const epoch = session.epoch();
      try {
        const user = adaptUser(await userApiClient.updateProfile({ fullName: fullname, avatarUrl: avatar || null }));
        if (!active(epoch, actor.id)) throw new Error('Phiên đăng nhập đã thay đổi.');
        saveUser(user);
        return { success: true, user };
      } catch (error) { return fail(error); }
    },
    loadShopApplication: async () => {
      const actor = get().currentUser;
      if (!actor) return { success: false, error: 'Vui lòng đăng nhập.' };
      const epoch = session.epoch();
      try {
        const application = adaptApplication(await userApiClient.getApplication());
        if (!active(epoch, actor.id)) throw new Error('Phiên đăng nhập đã thay đổi.');
        set({ shopApplications: [application] });
        if (application.status === 'approved') {
          const user = adaptUser(await auth.me());
          if (!active(epoch, actor.id)) throw new Error('Phiên đăng nhập đã thay đổi.');
          saveUser(user);
        }
        return { success: true, application };
      } catch (error) {
        if (error.response?.status === 404 && active(epoch, actor.id)) {
          set({ shopApplications: [] });
          return { success: true, application: null };
        }
        return fail(error);
      }
    },
    submitShopApplication: async (details, editing = false) => {
      const actor = get().currentUser;
      if (!actor || actor.role !== 'CasualUser') return { success: false, error: 'Tài khoản này không thể đăng ký mở shop.' };
      const epoch = session.epoch();
      try {
        const payload = applicationPayload(details);
        const application = adaptApplication(await (editing ? userApiClient.updateApplication(payload) : userApiClient.createApplication(payload)));
        if (!active(epoch, actor.id)) throw new Error('Phiên đăng nhập đã thay đổi.');
        set({ shopApplications: [application] });
        return { success: true, application };
      } catch (error) { return fail(error); }
    },
    deleteShopApplication: async () => {
      const actor = get().currentUser;
      if (!actor) return { success: false, error: 'Vui lòng đăng nhập.' };
      const epoch = session.epoch();
      try {
        await userApiClient.deleteApplication();
        if (!active(epoch, actor.id)) throw new Error('Phiên đăng nhập đã thay đổi.');
        set({ shopApplications: [] });
        return { success: true };
      } catch (error) { return fail(error); }
    },
  };
  return actions;
}
