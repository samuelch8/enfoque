// Punto de entrada del navegador: arranca la sesión, dibuja el menú y decide qué pantalla mostrar según la URL (#/ruta).
import { $, $$, html, esc, toast } from './util.js';
import { api, setSessionLostHandler } from './api.js';
import { state, loadSession, loadConfig } from './state.js';
import { initLightbox } from './ui.js';
import { renderHome } from './views/home.js';
import { renderGaleria } from './views/galeria.js';
import { renderLogin, renderCambiarClave } from './views/login.js';
import { renderLegal } from './views/legal.js';
import { renderClienteInicio, renderClienteSesion } from './views/cliente.js';
import { renderPanel } from './admin/panel.js';
import { renderClientes } from './admin/clientes.js';
import { renderSesiones } from './admin/sesiones.js';
import { renderPortafolioAdmin } from './admin/portafolio.js';
import { renderCategorias } from './admin/categorias.js';

// Tabla de rutas. "acceso" decide quién puede entrar: publico | cliente | admin
const RUTAS = [
  { re: /^\/?$/, acceso: 'publico', view: renderHome },
  { re: /^\/galeria(?:\/(\d+))?$/, acceso: 'publico', view: renderGaleria },
  { re: /^\/acceso$/, acceso: 'publico', view: renderLogin },
  { re: /^\/cambiar-clave$/, acceso: 'logueado', view: renderCambiarClave },
  { re: /^\/privacidad$/, acceso: 'publico', view: (app) => renderLegal(app, 'privacidad') },
  { re: /^\/terminos$/, acceso: 'publico', view: (app) => renderLegal(app, 'terminos') },
  { re: /^\/cliente$/, acceso: 'cliente', view: renderClienteInicio },
  { re: /^\/cliente\/sesion\/(\d+)$/, acceso: 'cliente', view: renderClienteSesion },
  { re: /^\/admin$/, acceso: 'admin', view: renderPanel },
  { re: /^\/admin\/clientes$/, acceso: 'admin', view: renderClientes },
  { re: /^\/admin\/sesiones$/, acceso: 'admin', view: renderSesiones },
  { re: /^\/admin\/portafolio$/, acceso: 'admin', view: renderPortafolioAdmin },
  { re: /^\/admin\/categorias$/, acceso: 'admin', view: renderCategorias },
];

export const go = (ruta) => { location.hash = '#' + ruta; };
const rutaActual = () => (location.hash.replace(/^#/, '') || '/');
const inicioDe = (u) => (u.rol === 'Administrador' ? '/admin' : '/cliente');

function renderNav() {
  const u = state.user;
  const act = rutaActual();
  const l = (ruta, texto) => html`<a class="l ${act === ruta || (ruta !== '/admin' && ruta.length > 1 && act.startsWith(ruta)) ? 'on' : ''}" href="#${ruta}">${texto}</a>`;
  let h;
  if (!u) {
    h = html`<a class="l" href="#/" data-scroll="portafolio">Portafolio</a>
      <a class="l" href="#/" data-scroll="destacadas">Destacadas</a>
      <a class="l" href="#/" data-scroll="sobre-mi">Sobre mí</a>
      <a class="l" href="#/" data-scroll="contacto">Contacto</a>
      <a class="btn" href="#/acceso">Acceso clientes</a>`;
  } else if (u.rol === 'Administrador') {
    h = html`${l('/admin', 'Panel')}${l('/admin/clientes', 'Clientes')}${l('/admin/sesiones', 'Sesiones')}${l('/admin/portafolio', 'Portafolio')}${l('/admin/categorias', 'Categorías')}
      <span class="who">${u.nombre}</span><button type="button" id="logout">Salir</button>`;
  } else {
    h = html`${l('/cliente', 'Mis sesiones')}<span class="who">${u.nombre}</span><button type="button" id="logout">Salir</button>`;
  }
  $('#nav').className = u ? 'staff' : '';
  $('#nav').innerHTML = h.toString();
}

async function logout() {
  try { await api.post('/api/auth/logout'); } catch { /* aunque falle, se cierra en pantalla */ }
  state.user = null;
  renderNav();
  go('/');
  toast('Cerraste sesión.');
}

let tokenRender = 0;
async function route() {
  const mi = ++tokenRender;            // si el usuario cambia de pantalla rápido, se ignora el render anterior
  const ruta = rutaActual();
  const app = $('#app');
  const r = RUTAS.find((x) => x.re.test(ruta));
  if (!r) { app.innerHTML = html`<div class="wrap" style="padding-block:80px"><div class="eyebrow">Error 404</div><h2>Esa página <span class="grad">no existe</span></h2><p class="muted">Volvé al <a href="#/" style="color:var(--teal)">inicio</a>.</p></div>`.toString(); return; }
  const u = state.user;

  // Guardias de acceso (el servidor TAMBIÉN las aplica: esto solo evita mostrar pantallas que no corresponden)
  if (u && u.debeCambiarPassword && ruta !== '/cambiar-clave') return go('/cambiar-clave');
  if (r.acceso === 'logueado' && !u) return go('/acceso');
  if (r.acceso === 'cliente' && (!u || u.rol !== 'Cliente')) return go(u ? inicioDe(u) : '/acceso');
  if (r.acceso === 'admin' && (!u || u.rol !== 'Administrador')) return go(u ? inicioDe(u) : '/acceso');
  if (ruta === '/acceso' && u) return go(inicioDe(u));

  renderNav();
  const params = r.re.exec(ruta).slice(1);
  window.scrollTo(0, 0);
  app.innerHTML = '';
  try {
    await r.view(app, ...params, { isCurrent: () => mi === tokenRender });
  } catch (e) {
    if (mi !== tokenRender) return;
    app.innerHTML = html`<div class="wrap" style="padding-block:80px"><div class="eyebrow">Algo salió mal</div><h2>No se pudo <span class="grad">cargar</span></h2><p class="muted">${e.message || 'Error inesperado.'}</p><a class="cta" href="#/">Volver al inicio</a></div>`.toString();
  }
}

async function main() {
  $('#year').textContent = new Date().getFullYear();
  initLightbox();
  setSessionLostHandler((motivo) => {
    const habia = !!state.user;
    state.user = null; renderNav();
    if (motivo === 'cambiar') { loadSession().then(() => route()); return; }
    if (habia) { toast('Tu sesión expiró. Iniciá sesión de nuevo.'); go('/acceso'); }
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#logout')) return void logout();
    const s = e.target.closest('[data-scroll]');
    if (s) {
      const id = s.dataset.scroll;
      if (rutaActual() === '/') { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); }
      else { window.__scrollTo = id; }
    }
  });
  // Disuasión de copia: sin menú contextual ni arrastre sobre fotos del portafolio (no es protección real: ver documentación)
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.noselect')) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (e.target.closest('.noselect')) e.preventDefault(); });
  window.addEventListener('hashchange', route);

  try { await Promise.all([loadSession(), loadConfig()]); } catch (e) { toast(e.message); }
  await route();
  if (window.__scrollTo) { setTimeout(() => document.getElementById(window.__scrollTo)?.scrollIntoView(), 80); window.__scrollTo = null; }
}

window.addEventListener('hashchange', () => {
  if (window.__scrollTo && rutaActual() === '/') {
    const id = window.__scrollTo; window.__scrollTo = null;
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 400);
  }
});

main();
