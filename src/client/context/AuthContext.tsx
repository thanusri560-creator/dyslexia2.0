import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { ApiClient } from '../api/apiClient.ts';
import { Researcher } from '../../types/index.ts';

interface AuthContextType {
  user: Researcher | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  activeStudyId: string | null;
  setActiveStudyId: (id: string | null) => void;
  login: (u: string, p: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string | null): void {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Researcher | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeStudyId, setActiveStudyIdState] = useState<string | null>(() => {
    return safeGetStorage('dyslexia_research_active_study') || null;
  });

  const setActiveStudyId = useCallback((id: string | null) => {
    setActiveStudyIdState(id);
    safeSetStorage('dyslexia_research_active_study', id);
  }, []);

  useEffect(() => {
    async function checkAuth() {
      if (ApiClient.hasToken()) {
        try {
          const res = await ApiClient.getMe();
          setUser(res.user);
        } catch {
          ApiClient.clearToken();
          setUser(null);
        }
      }
      setIsLoading(false);
    }

    checkAuth();

    const handleUnauthorized = () => {
      setUser(null);
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await ApiClient.login(username.trim(), password);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await ApiClient.logout();
    } finally {
      setUser(null);
      setIsLoading(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        activeStudyId,
        setActiveStudyId,
        login,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
