// Estado compartido de la aplicación (en memoria): usuario actual y datos que se reutilizan.
import { api } from './api.js';

export const state = {
  user: null,          // { id, email, rol, nombre, debeCambiarPassword } o null
  config: null,        // { contacto, categorias }
  portafolio: null,    // todas las fotos públicas (se carga una vez)
};

export async function loadSession() {
  const r = await api.get('/api/auth/me');
  state.user = r.user;
  return r.user;
}

// Orden en que Félix quiere mostrar sus categorías (las que no estén en la lista van al final, por nombre)
const ORDEN = ['Retrato', 'Boudoir', 'Fotografía conceptual', 'Proyectos'];
const pos = (n) => { const i = ORDEN.indexOf(n); return i < 0 ? 99 : i; };

export async function loadConfig() {
  if (!state.config) {
    const c = await api.get('/api/config');
    c.categorias.sort((a, b) => pos(a.nombre) - pos(b.nombre) || a.nombre.localeCompare(b.nombre));
    state.config = c;
  }
  return state.config;
}

// Carga TODAS las fotos públicas (el servidor entrega máximo 60 por página) y las guarda
export async function loadPortafolio(force = false) {
  if (state.portafolio && !force) return state.portafolio;
  const todas = [];
  let pagina = 1, total = 0;
  do {
    const r = await api.get(`/api/portafolio?limite=60&pagina=${pagina}`);
    total = r.total;
    todas.push(...r.fotos);
    pagina++;
    if (r.fotos.length === 0) break;
  } while (todas.length < total);
  state.portafolio = todas;
  return todas;
}
export const invalidatePortafolio = () => { state.portafolio = null; };
