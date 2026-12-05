// Comunicación con el servidor. Todas las llamadas pasan por aquí.
// La sesión viaja en una cookie httpOnly: este código NUNCA ve ni guarda el token.
import { toast } from './util.js';

export class ApiError extends Error {
  constructor(status, body) { super(body.error || 'Error de conexión'); this.status = status; this.campo = body.campo; this.codigo = body.codigo; }
}

let onSessionLost = () => {};
export const setSessionLostHandler = (fn) => { onSessionLost = fn; };

async function call(method, url, body, isForm = false) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) {
    if (isForm) opts.body = body;
    else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  }
  let res;
  try { res = await fetch(url, opts); } catch { throw new ApiError(0, { error: 'No hay conexión con el servidor. Revisá tu internet e intentá de nuevo.' }); }
  let data = null;
  try { data = await res.json(); } catch { /* sin cuerpo JSON */ }
  if (!res.ok) {
    const err = new ApiError(res.status, data || {});
    if (res.status === 401 && !url.startsWith('/api/auth/login')) { onSessionLost(); }
    if (err.codigo === 'CAMBIAR_PASSWORD') onSessionLost('cambiar');
    throw err;
  }
  return data;
}

export const api = {
  get: (u) => call('GET', u),
  post: (u, b) => call('POST', u, b ?? {}),
  put: (u, b) => call('PUT', u, b),
  patch: (u, b) => call('PATCH', u, b),
  del: (u) => call('DELETE', u),
  upload: (u, formData) => call('POST', u, formData, true),
};

export const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== '' && v !== null && v !== undefined) p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
};

// Muestra el mensaje de un error como aviso (para acciones sin formulario)
export function reportError(e) { toast(e.message || 'Algo salió mal.'); }
