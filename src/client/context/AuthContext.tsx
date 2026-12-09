import React, { createContext, useContext, useState, useEffect } from 'react';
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Researcher | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeStudyId, setActiveStudyIdState] = useState<string | null>(() => {
    return localStorage.getItem('dyslexia_research_active_study') || null;
  });

  const setActiveStudyId = (id: string | null) => {
    setActiveStudyIdState(id);
    if (id) {
      localStorage.setItem('dyslexia_research_active_study', id);
    } else {
      localStorage.removeItem('dyslexia_research_active_study');
    }
  };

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

  const login = async (username: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await ApiClient.login(username, password);
      setUser(res.user);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await ApiClient.logout();
    } finally {
      setUser(null);
      setIsLoading(false);
    }
  };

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
