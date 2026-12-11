import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../shared/lib";
const AuthContext = createContext({
  user: null,
  loading: false,
  error: "",
  refresh: async () => {},
  setUser: () => {},
  logout: async () => {},
});
export function AuthProvider({ children, initialAuth }) {
  const [user, setUser] = useState(initialAuth?.user ?? null),
    [loading, setLoading] = useState(initialAuth === undefined),
    [smsSandbox, setSmsSandbox] = useState(initialAuth?.smsSandbox === true),
    [customerSignupSandbox, setCustomerSignupSandbox] = useState(
      initialAuth?.customerSignupSandbox === true,
    ),
    [specialistSignupSandbox, setSpecialistSignupSandbox] = useState(
      initialAuth?.specialistSignupSandbox === true,
    ),
    [error, setError] = useState("");
  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const r = await api("/auth/me");
      setUser(r.user);
      setSmsSandbox(r.smsSandbox === true);
      setCustomerSignupSandbox(r.customerSignupSandbox === true);
      setSpecialistSignupSandbox(r.specialistSignupSandbox === true);
    } catch {
      setError("بررسی حساب ممکن نشد. اتصال را بررسی و دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }
  async function logout() {
    await api("/auth/logout", { method: "POST", body: "{}" });
    setUser(null);
  }
  useEffect(() => {
    if (initialAuth === undefined) refresh();
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        refresh,
        setUser,
        logout,
        smsSandbox,
        customerSignupSandbox,
        specialistSignupSandbox,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
export { AuthContext };
