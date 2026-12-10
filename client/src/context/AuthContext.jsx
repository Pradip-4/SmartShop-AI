/* eslint-disable react-refresh/only-export-components */
import { createContext, useEffect, useState } from "react";
import api from "../services/api";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // Only "loading" if there is a saved token we still need to verify
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));

  // Restore the session on page refresh
  useEffect(() => {
    if (!localStorage.getItem("token")) return;

    let active = true;
    api
      .get("/auth/me")
      .then((res) => active && setUser(res.data.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const saveSession = (data) => {
    localStorage.setItem("token", data.token);
    setUser(data.user);
    return data.user;
  };

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    return saveSession(data);
  };

  const register = async (form) => {
    const { data } = await api.post("/auth/register", form);
    return saveSession(data);
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}