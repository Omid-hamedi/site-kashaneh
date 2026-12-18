import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiRequestError } from '../services/httpClient';
import { kashanehApi } from '../services/kashanehApi';
import type {
  AdminCrudAction,
  AdminPermissionKey,
  AdminStandaloneActionKey,
  AuthSession,
  UserAccount,
} from '../types/kashaneh';

interface AuthContextValue {
  user: UserAccount | null;
  session: AuthSession | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  canAccessAdmin: boolean;
  hasPermission: (key: AdminPermissionKey | 'primary_only', crudAction?: AdminCrudAction) => boolean;
  hasActionPermission: (actionKey: AdminStandaloneActionKey) => boolean;
  favorites: string[];
  login: (phone: string, password: string) => Promise<UserAccount>;
  loginWithOtp: (phone: string, otpCode: string) => Promise<UserAccount>;
  adminLogin: (username: string, password: string) => Promise<UserAccount>;
  verifyAdminSession: () => Promise<boolean>;
  register: (payload: {
    firstName: string;
    lastName: string;
    phone: string;
    password: string;
  }) => Promise<UserAccount>;
  setAuthSession: (nextSession: AuthSession) => void;
  logout: () => void;
  toggleFavorite: (propertyId: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const SESSION_KEY = 'kashaneh_auth_session_v3';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as AuthSession) : null;
    } catch {
      return null;
    }
  });

  const userId = session?.user?.id;
  const [favorites, setFavorites] = useState<string[]>(() => kashanehApi.getFavoriteIds(userId));

  useEffect(() => {
    setFavorites(kashanehApi.getFavoriteIds(userId));
  }, [userId]);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, [session]);

  const login = useCallback(async (phone: string, password: string) => {
    const nextSession = await kashanehApi.loginWithPhonePassword(phone, password);
    setSession(nextSession);
    return nextSession.user;
  }, []);

  const loginWithOtp = useCallback(async (phone: string, otpCode: string) => {
    const nextSession = await kashanehApi.loginWithOtpUi(phone, otpCode);
    setSession(nextSession);
    return nextSession.user;
  }, []);

  const adminLogin = useCallback(async (username: string, password: string) => {
    const nextSession = await kashanehApi.adminLogin(username, password);
    setSession(nextSession);
    return nextSession.user;
  }, []);

  const verifyAdminSession = useCallback(async () => {
    const currentUser = session?.user;
    if (
      !currentUser ||
      (currentUser.role !== 'admin' &&
        currentUser.role !== 'editor' &&
        currentUser.role !== 'advisor')
    ) {
      return false;
    }

    try {
      const result = await kashanehApi.verifyAdminSession();
      if (!result.authenticated || !result.canAccessAdmin) {
        setSession(null);
        return false;
      }
      if (result.user) {
        setSession((prev) => (prev ? { ...prev, user: result.user! } : prev));
      }
      return true;
    } catch (err) {
      if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
        setSession(null);
        return false;
      }
      return true;
    }
  }, [session?.user]);

  const register = useCallback(
    async (payload: {
      firstName: string;
      lastName: string;
      phone: string;
      password: string;
    }) => {
      const nextSession = await kashanehApi.register(payload);
      setSession(nextSession);
      return nextSession.user;
    },
    []
  );

  const setAuthSession = useCallback((nextSession: AuthSession) => {
    setSession(nextSession);
  }, []);

  const logout = useCallback(() => {
    const current = session?.user;
    if (current && current.role === 'user') {
      void kashanehApi.recordAuthEvent({
        userId: current.id,
        userName: current.fullName,
        phone: current.phone,
        role: current.role,
        eventType: 'logout',
        status: 'success',
        methodLabel: 'خروج کاربر از حساب',
      });
    } else if (current) {
      void kashanehApi.adminLogout(session?.access);
    }
    setSession(null);
  }, [session?.access, session?.user]);

  const toggleFavorite = useCallback(
    async (propertyId: string) => {
      if (!userId) return false;
      const wasFav = favorites.includes(propertyId);
      const next = await kashanehApi.toggleFavorite(propertyId, userId);
      setFavorites(next);
      return !wasFav;
    },
    [favorites, userId]
  );

  const user = session?.user ?? null;
  const isAuthenticated = Boolean(user);
  const isAdmin = user?.role === 'admin';
  const isPrimaryAdmin = Boolean(user && user.isPrimaryAdmin === true);
  const canAccessAdmin = Boolean(
    user && (user.role === 'admin' || user.role === 'editor' || user.role === 'advisor')
  );

  const hasPermission = useCallback(
    (key: AdminPermissionKey | 'primary_only', crudAction?: AdminCrudAction) => {
      if (!user || !canAccessAdmin) return false;
      if (isPrimaryAdmin) return true;
      if (key === 'primary_only') return false;
      if (!user.permissions?.includes(key)) return false;
      if (crudAction && user.crudPermissions && user.crudPermissions[key]) {
        return Boolean(user.crudPermissions[key][crudAction]);
      }
      return true;
    },
    [user, canAccessAdmin, isPrimaryAdmin]
  );

  const hasActionPermission = useCallback(
    (actionKey: AdminStandaloneActionKey) => {
      if (!user || !canAccessAdmin) return false;
      if (isPrimaryAdmin) return true;
      if (user.actionPermissions && actionKey in user.actionPermissions) {
        return Boolean(user.actionPermissions[actionKey]);
      }
      return false;
    },
    [user, canAccessAdmin, isPrimaryAdmin]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAuthenticated,
        isAdmin,
        isPrimaryAdmin,
        canAccessAdmin,
        hasPermission,
        hasActionPermission,
        favorites,
        login,
        loginWithOtp,
        adminLogin,
        verifyAdminSession,
        register,
        setAuthSession,
        logout,
        toggleFavorite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
