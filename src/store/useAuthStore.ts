import { create } from 'zustand';

export interface User {
  id: number;
  employee_no: string;
  name: string;
  email: string;
  department?: string;
  designation?: string;
  role: 'ADMIN' | 'SUPERVISOR' | 'EMPLOYEE';
  is_active: boolean;
  cutoff_clockin?: string;
  cutoff_checkout?: string;
  auto_attendance?: boolean;
  preferred_location_id?: number | null;
  has_image?: boolean;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  setToken: (token: string | null) => void;
  setUser: (user: User | null) => void;
  logout: () => void;
}

// The cookie only lets the proxy skip /login; the session itself lives in
// localStorage. One year, renewed on every app start (see below), and Lax so
// opening the app from a link or the installed PWA icon still sends it.
const COOKIE_DAYS = 365;

const setCookie = (name: string, value: string, days = COOKIE_DAYS) => {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; max-age=${days * 86400}; path=/; SameSite=Lax${secure}`;
};

const deleteCookie = (name: string) => {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
};

export const useAuthStore = create<AuthState>((set) => {
  const getInitialToken = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('absensi_token') || localStorage.getItem('token_absensi');
    }
    return null;
  };

  const getInitialUser = () => {
    if (typeof window !== 'undefined') {
      const savedUser = localStorage.getItem('absensi_user');
      if (savedUser) {
        try {
          return JSON.parse(savedUser);
        } catch (e) {
          return null;
        }
      }
    }
    return null;
  };

  const initialToken = getInitialToken();
  const initialUser = getInitialUser();

  // Re-sync the cookie from localStorage on every start: renews its expiry and
  // restores it if the browser (or a fresh PWA install) dropped it.
  if (initialToken) {
    setCookie('absensi_token', initialToken);
    setCookie('token_absensi', initialToken);
  }

  return {
    token: initialToken,
    user: initialUser,
    isAuthenticated: !!initialToken,
    setToken: (token) => {
      if (typeof window !== 'undefined') {
        if (token) {
          localStorage.setItem('absensi_token', token);
          localStorage.setItem('token_absensi', token);
          setCookie('absensi_token', token);
          setCookie('token_absensi', token);
        } else {
          localStorage.removeItem('absensi_token');
          localStorage.removeItem('token_absensi');
          deleteCookie('absensi_token');
          deleteCookie('token_absensi');
        }
      }
      set({ token, isAuthenticated: !!token });
    },
    setUser: (user) => {
      if (typeof window !== 'undefined') {
        if (user) {
          localStorage.setItem('absensi_user', JSON.stringify(user));
        } else {
          localStorage.removeItem('absensi_user');
        }
      }
      set({ user });
    },
    logout: () => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('absensi_token');
        localStorage.removeItem('token_absensi');
        localStorage.removeItem('absensi_user');
        deleteCookie('absensi_token');
        deleteCookie('token_absensi');
      }
      set({ token: null, user: null, isAuthenticated: false });
    },
  };
});
export default useAuthStore;

