import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../services/hooktrace.js';

/*
 * Global authentication state.
 * The JWT lives in an httpOnly cookie that JavaScript cannot read, so on
 * page load we ask the server "who am I?" (GET /auth/me) to restore the session.
 * Any component can call useAuth() to get the user and the auth actions.
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous

  useEffect(() => {
    authApi
      .me()
      .then(({ user }) => {
        setUser(user);
        setStatus('authenticated');
      })
      .catch(() => setStatus('anonymous'));
  }, []);

  // If any API call returns 401 (e.g. the cookie expired), drop to logged-out state.
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setStatus('anonymous');
    };
    window.addEventListener('hooktrace:unauthorized', onUnauthorized);
    return () => window.removeEventListener('hooktrace:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    const { user } = await authApi.login(credentials);
    setUser(user);
    setStatus('authenticated');
    return user;
  }, []);

  const register = useCallback(async (details) => {
    const { user } = await authApi.register(details);
    setUser(user);
    setStatus('authenticated');
    return user;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
    setStatus('anonymous');
  }, []);

  // useMemo keeps the context value stable so consumers don't re-render needlessly.
  const value = useMemo(
    () => ({ user, status, login, register, logout, setUser }),
    [user, status, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
