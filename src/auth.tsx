import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthUser, AuthResponse } from '../shared/auth';

interface AuthContextValue { user: AuthUser | null; loading: boolean; error: boolean; retry: () => void; setUser: (user: AuthUser | null) => void; }
const AuthContext = createContext<AuthContextValue | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true); setError(false);
    (async () => {
      try {
        const response = await fetch('/api/auth/me', { credentials: 'same-origin', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
        if (response.status === 401) { if (active) setUser(null); return; }
        if (!response.ok) throw new Error('Session unavailable');
        const result = await response.json() as AuthResponse;
        if (!result.user) throw new Error('Invalid session response');
        if (active) setUser(result.user);
      } catch { if (active) setError(true); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; controller.abort(); };
  }, [attempt]);
  return <AuthContext.Provider value={{ user, setUser, loading, error, retry: () => setAttempt(value => value + 1) }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required.');
  return context;
}
export async function authRequest(endpoint: string, payload?: unknown): Promise<AuthResponse> {
  const response = await fetch(`/api/auth/${endpoint}`, { method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Scrabbai-Request': '1' },
    body: JSON.stringify(payload ?? {}), signal: AbortSignal.timeout(15000) });
  const result = await response.json() as AuthResponse;
  if (!response.ok) throw new Error(result.message || 'Please try again shortly.');
  return result;
}
