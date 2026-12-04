const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
export const getToken = () => sessionStorage.getItem('hq_token');
export function setToken(token) { if (token) sessionStorage.setItem('hq_token', token); else sessionStorage.removeItem('hq_token'); }
export async function api(path, options = {}) {
  const headers = {'Content-Type': 'application/json', ...options.headers};
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const response = await fetch(`${BASE}${path}`, {...options, headers});
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.detail;
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(x => x.msg).join('; ') : 'Error al realizar la solicitud');
  }
  return data;
}
