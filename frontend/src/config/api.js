const rawBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export const API_BASE = rawBase ? `${rawBase}/api` : '/api';

export function resolveApiUrl(url) {
  if (!url) return API_BASE;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/api/')) return `${API_BASE}${url.slice(4)}`;
  if (url === '/api') return API_BASE;
  return `${API_BASE}${url.startsWith('/') ? url : `/${url}`}`;
}
