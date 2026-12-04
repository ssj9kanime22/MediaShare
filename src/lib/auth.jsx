import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);

  const refresh = useCallback(async () => {
    try {
      const data = await api('/auth/me');
      setSession(data);
      return data;
    } catch (error) {
      // A banned account still receives its ban payload so the ban screen can render.
      if (error?.data?.banned) {
        setSession((prev) => (prev ? { ...prev, banned: error.data.banned } : prev));
        return null;
      }
      setSession(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    setSession(data);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await api('/auth/register', { method: 'POST', body: payload });
    setSession(data);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      setSession(null);
    }
  }, []);

  const patchUser = useCallback((patch) => {
    setSession((prev) => (prev ? { ...prev, user: { ...prev.user, ...patch } } : prev));
  }, []);

  const value = {
    session,
    user: session?.user ?? null,
    loading: session === undefined,
    banned: session?.banned ?? null,
    isCeo: Boolean(session?.isCeo),
    privacy: session?.privacy ?? { canCall: 'friends', canMessage: 'friends' },
    jumpscareAt: session?.jumpscareAt ?? null,
    followerCount: session?.followerCount ?? 0,
    followingCount: session?.followingCount ?? 0,
    unreadNotifications: session?.unreadNotifications ?? 0,
    unreadMessages: session?.unreadMessages ?? 0,
    friendRequests: session?.friendRequests ?? 0,
    login,
    register,
    logout,
    refresh,
    patchUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
