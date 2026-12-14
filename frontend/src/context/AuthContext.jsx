import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { accountApi } from "../api/client";

const AuthContext = createContext(null);

/** Shopper session. The session itself is an HttpOnly cookie set by the API. */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState({ google_client_id: null, dev_login: false });

  useEffect(() => {
    let active = true;
    accountApi.config().then((cfg) => active && setConfig(cfg)).catch(() => {});
    accountApi
      .session()
      .then((res) => active && setUser(res.user))
      .catch(() => {})
      .finally(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, []);

  const signInWithGoogle = useCallback(async (credential) => {
    const res = await accountApi.googleLogin(credential);
    setUser(res.user);
    return res.user;
  }, []);

  const devSignIn = useCallback(async (email, name) => {
    const res = await accountApi.devLogin(email, name);
    setUser(res.user);
    return res.user;
  }, []);

  const signOut = useCallback(async () => {
    await accountApi.logout().catch(() => {});
    window.google?.accounts?.id?.disableAutoSelect?.();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, config, signInWithGoogle, devSignIn, signOut }),
    [user, ready, config, signInWithGoogle, devSignIn, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const SIGNED_OUT = { user: null, ready: true, config: {} };

/** For components that also render outside AuthProvider (e.g. the admin's live preview card). */
export function useOptionalAuth() {
  return useContext(AuthContext) || SIGNED_OUT;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
