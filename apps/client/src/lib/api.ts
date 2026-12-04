import axios from 'axios';

const TOKEN_STORAGE_KEY = 'nexus_auth_token';

function normalizeApiBase(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

const envUrl = normalizeApiBase(import.meta.env.VITE_API_URL || '');
const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

let configured = '/api';
if (envUrl) {
  configured = envUrl;
} else if (import.meta.env.DEV || isLocalhost) {
  configured = 'http://localhost:5000/api';
}

function resolveOrigin(url: string): string {
  if (/^https?:\/\//i.test(url)) {
    try {
      return new URL(url).origin;
    } catch {
      return '';
    }
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
}

export const API_BASE_URL = configured;
export const API_ORIGIN = resolveOrigin(configured);

export function setAuthToken(token?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {}
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export const api = axios.create({
  baseURL: configured,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token && !config.headers?.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function mediaUrl(path?: string): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:') || path.startsWith('blob:')) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  // Uploaded media served from the backend uses API_ORIGIN; static frontend assets stay on the Pages origin.
  if (normalized.startsWith('/uploads/')) {
    return `${API_ORIGIN}${normalized}`;
  }
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${siteOrigin}${normalized}`;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      setAuthToken(null);
    }
    return Promise.reject(new Error(error.response?.data?.message || error.response?.data?.answer || error.message || 'Request failed'));
  }
);
