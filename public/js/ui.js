// Piezas de interfaz reutilizables: ventanas modales, visor de fotos (lightbox) y formularios con errores.
import { html, $, $$, esc } from './util.js';

// ---------- Ventana modal ----------
// modal({ titulo, cuerpo: html``, ancho: true }) -> { el, close }
export function modal({ titulo, cuerpo, ancho = false, onClose }) {
  const root = $('#modal-root');
  const previo = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'mo';
  wrap.innerHTML = html`<div class="md ${ancho ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${titulo}">
      <div class="md-h"><h3>${titulo}</h3><button type="button" class="md-x" data-close aria-label="Cerrar">×</button></div>
      <div class="md-b">${cuerpo}</div></div>`.toString();
  root.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  const close = () => {
    wrap.remove();
    if (!root.children.length) document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    if (previo && previo.focus) previo.focus();
    if (onClose) onClose();
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && root.lastElementChild === wrap) close();
    if (e.key === 'Tab') { // el foco se queda dentro de la ventana
      const f = $$('button,input,select,textarea,a[href]', wrap).filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  const first = $('input:not([type=hidden]),select,textarea,button.bt', wrap) || $('.md-x', wrap);
  if (first) first.focus();
  return { el: wrap, close, body: $('.md-b', wrap) };
}

// Confirmación en pantalla (reemplaza al confirm() del navegador). Devuelve una promesa true/false.
export function confirmar({ titulo, mensaje, textoOk = 'Confirmar', peligro = false }) {
  return new Promise((resolve) => {
    let hecho = false;
    const fin = (v) => { if (!hecho) { hecho = true; resolve(v); } };
    const m = modal({
      titulo,
      cuerpo: html`<p class="muted" style="margin-top:12px">${mensaje}</p>
        <div class="btn-row"><button type="button" class="bt ${peligro ? 'dng' : 'pri'}" data-ok>${textoOk}</button>
        <button type="button" class="bt" data-close>Cancelar</button></div>`,
      onClose: () => fin(false),
    });
    $('[data-ok]', m.el).addEventListener('click', () => { fin(true); m.close(); });
  });
}

// ---------- Formularios ----------
export function showFormError(form, e) {
  const box = $('.err', form);
  $$('.field-err', form).forEach((x) => x.classList.remove('field-err'));
  if (e.campo) { const el = form.elements[e.campo]; if (el) el.classList.add('field-err'); }
  if (box) { box.textContent = e.message; box.hidden = false; }
}
export function clearFormError(form) {
  const box = $('.err', form); if (box) box.hidden = true;
  $$('.field-err', form).forEach((x) => x.classList.remove('field-err'));
}
// Ejecuta una acción async desde un formulario: bloquea el botón y muestra el error si falla
export function onSubmit(form, fn) {
  form.setAttribute('novalidate', '');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    clearFormError(form);
    const btn = $('button[type=submit]', form);
    if (btn) btn.disabled = true;
    try { await fn(ev); } catch (e) { showFormError(form, e); } finally { if (btn) btn.disabled = false; }
  });
}

// ---------- Visor de fotos (lightbox) ----------
// items: [{ src, caption }]. Teclado: ← → Esc. En el celular: botones o deslizar.
const lb = { items: [], i: 0 };
function lbRender() {
  const it = lb.items[lb.i];
  const box = $('#lbimg');
  box.innerHTML = '';
  const img = new Image();
  img.alt = it.caption || 'Fotografía';
  img.draggable = false;
  img.src = it.src;
  box.appendChild(img);
  $('#lbc').textContent = `${it.caption ? it.caption + ' · ' : ''}${lb.i + 1} / ${lb.items.length}`;
  const solo = lb.items.length < 2;
  $('#lbp').hidden = solo; $('#lbn').hidden = solo;
}
export function openLightbox(items, index = 0, { protegida = true } = {}) {
  lb.items = items; lb.i = index; lb.protegida = protegida;
  $('#lb').hidden = false;
  document.body.style.overflow = 'hidden';
  lbRender();
  $('#lbx').focus();
}
function lbClose() { $('#lb').hidden = true; if (!$('#modal-root').children.length) document.body.style.overflow = ''; $('#lbimg').innerHTML = ''; }
function lbMove(d) { lb.i = (lb.i + d + lb.items.length) % lb.items.length; lbRender(); }

export function initLightbox() {
  $('#lbx').addEventListener('click', lbClose);
  $('#lbp').addEventListener('click', () => lbMove(-1));
  $('#lbn').addEventListener('click', () => lbMove(1));
  $('#lb').addEventListener('click', (e) => { if (e.target.id === 'lb') lbClose(); });
  // Disuasión de copia en la galería pública (es solo una disuasión: no impide descargar la imagen desde el navegador)
  $('#lb').addEventListener('contextmenu', (e) => { if (lb.protegida) e.preventDefault(); });
  document.addEventListener('keydown', (e) => {
    if ($('#lb').hidden) return;
    if (e.key === 'Escape') lbClose();
    else if (e.key === 'ArrowLeft') lbMove(-1);
    else if (e.key === 'ArrowRight') lbMove(1);
  });
  let x0 = null;
  $('#lb').addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  $('#lb').addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50 && lb.items.length > 1) lbMove(dx < 0 ? 1 : -1);
  });
}

export { esc };
