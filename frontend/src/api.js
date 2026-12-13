const BASE = import.meta.env.VITE_API_URL || 'http://localhost:30080';
export const getToken = () => sessionStorage.getItem('hq_token');
export function setToken(token) { if (token) sessionStorage.setItem('hq_token', token); else sessionStorage.removeItem('hq_token'); }
export async function api(path, options = {}) {
  const headers = {'Content-Type': 'application/json', ...options.headers};
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {...options, headers});
  } catch (error) {
    if (error instanceof TypeError) throw new Error(`No se pudo conectar con la API (${BASE}). Comprueba el servidor y CORS.`);
    throw error;
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (response.ok && data === null) throw new Error(`Respuesta no válida de la API (${BASE}).`);
  if (!response.ok) {
    const detail = data?.detail;
    if (response.status === 404 && detail === 'Not Found') throw new Error(`Ruta no encontrada: ${path}. Comprueba que la API (${BASE}) esté actualizada.`);
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(x => x.msg).join('; ') : `Error al realizar la solicitud (${response.status})`);
  }
  return data;
}
