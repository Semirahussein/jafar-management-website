import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { apiRequest, onUnauthorized } from "../lib/api";

const TOKEN_KEY = "jafar_staff_token";

// expo-secure-store has no real web implementation. This fallback exists ONLY so
// `npx expo start --web` can exercise persistence for a quick smoke test - it is NOT
// the real mobile behavior. On iOS/Android, SecureStore's Keychain/Keystore is used.
const tokenStore = Platform.OS === "web"
  ? {
      getItemAsync: async (key) => globalThis.localStorage?.getItem(key) ?? null,
      setItemAsync: async (key, value) => { globalThis.localStorage?.setItem(key, value); },
      deleteItemAsync: async (key) => { globalThis.localStorage?.removeItem(key); },
    }
  : SecureStore;

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restores a persisted login on launch, re-validating against the real backend
  // (rather than trusting locally-decoded token claims) so an expired/revoked token
  // is caught immediately instead of silently trusting stale local state.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storedToken = await tokenStore.getItemAsync(TOKEN_KEY);
      if (!storedToken) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const me = await apiRequest("/api/auth/me", { token: storedToken });
        if (!cancelled) {
          setToken(storedToken);
          setUser(me);
        }
      } catch {
        await tokenStore.deleteItemAsync(TOKEN_KEY);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => onUnauthorized(() => {
    setToken(null);
    setUser(null);
    tokenStore.deleteItemAsync(TOKEN_KEY);
  }), []);

  const value = useMemo(() => ({
    token,
    user,
    loading,
    async signIn(username, password) {
      const response = await apiRequest("/api/auth/mobile-login", {
        method: "POST",
        body: { username: username.trim(), password, rememberMe: false },
      });
      await tokenStore.setItemAsync(TOKEN_KEY, response.token);
      setToken(response.token);
      setUser(response.user);
      return response.user;
    },
    // Logout is purely local - JWT is stateless, no server-side call needed.
    async signOut() {
      await tokenStore.deleteItemAsync(TOKEN_KEY);
      setToken(null);
      setUser(null);
    },
  }), [token, user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
