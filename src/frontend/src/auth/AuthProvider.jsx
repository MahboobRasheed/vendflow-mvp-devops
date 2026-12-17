import { useCallback, useEffect, useMemo, useState } from "react";
import { api, clearToken, getToken, setToken } from "../lib/api.js";
import { AuthContext } from "./context.js";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  useEffect(() => {
    if (getToken()) {
      api
        .get("/auth/me/")
        .then(setUser)
        .catch(() => clearToken())
        .finally(() => setLoading(false));
    }
    const onLogout = () => setUser(null);
    window.addEventListener("vendflow:logout", onLogout);
    return () => window.removeEventListener("vendflow:logout", onLogout);
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api.post("/auth/login/", { username, password });
    setToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout/");
    } finally {
      clearToken();
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
