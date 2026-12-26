import axios from 'axios';
import { useAuthStore } from '@/store/useAuthStore';

const axiosInstance = axios.create({
  // If in browser, make requests relative to current origin to trigger Next.js API Routes (CORS proxy)
  // If on server, point directly to the Darwinbox API
  baseURL: typeof window === 'undefined'
    ? (process.env.NEXT_PUBLIC_API_BASE || 'https://insantangguh-bulog.darwinbox.com')
    : '',
  timeout: 30000, // 30s timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

import { getOrCreateUDID } from '@/utils/udid';

// Request Interceptor: Auto inject token and UDID from client
axiosInstance.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined' && config.headers) {
      const token = useAuthStore.getState().token;
      if (token) {
        config.headers['Authorization'] = `Bearer ${token}`;
      }
      const udid = getOrCreateUDID();
      if (udid) {
        config.headers['X-UDID'] = udid;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Centralized error handling
axiosInstance.interceptors.response.use(
  (response) => {
    // Darwinbox API sometimes returns 200 OK but with status: 0 representing business logic errors.
    // Handle these as rejected promises.
    const data = response.data;
    if (data && typeof data === 'object' && 'status' in data && data.status === 0) {
      const errMsg = data.error || data.message || 'Action failed on server';
      return Promise.reject(new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg)));
    }
    return response;
  },
  (error) => {
    let message = 'Terjadi kesalahan sistem';
    if (error.response) {
      // Log out only when the session itself is over: 401 (token rejected or
      // missing) or our own 403 for an unregistered/inactive user. Other 403s
      // and 5xx come from Darwinbox/Cloudflare being unreachable and must not
      // throw away a valid session.
      const status = error.response.status;
      const respData = error.response.data;
      const respMsg = respData && typeof respData === 'object' ? String(respData.message || respData.error || '') : '';
      const isUserForbidden = status === 403 && /tidak terdaftar|tidak aktif/i.test(respMsg);
      if (status === 401 || isUserForbidden) {
        if (typeof window !== 'undefined') {
          useAuthStore.getState().logout();
          if (window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
        }
      }
      // Server replied with non-2xx status
      const data = error.response.data;
      message = data?.error || data?.message || `Error code: ${error.response.status}`;
    } else if (error.request) {
      // Request made, no reply
      message = 'Tidak ada respon dari server. Silakan periksa koneksi internet Anda.';
    } else {
      // Request setup error
      message = error.message || 'Gagal mengirimkan data';
    }
    
    // Create custom error
    const customError = new Error(message);
    // Attach original response if useful
    (customError as any).response = error.response;
    return Promise.reject(customError);
  }
);

export default axiosInstance;
export { axiosInstance };
