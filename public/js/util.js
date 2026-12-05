// Utilidades compartidas. LO MÁS IMPORTANTE DE ESTE ARCHIVO: la función html``.
// Todo valor que se inserta en una plantilla se "escapa" automáticamente (< > & " '),
// así un nombre como <script>alert(1)</script> se muestra como texto y nunca se ejecuta (protección contra XSS).

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);   // HTML ya seguro (por ejemplo, el resultado de otra plantilla html``)

function part(v) {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === false || v === null || v === undefined) return '';
  return esc(v);
}
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += part(v) + strings[i + 1]; });
  return new Raw(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---- formatos ----
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

// Las fechas llegan como 'AAAA-MM-DDTHH:mm:ss' (hora local del estudio): se leen por partes, sin convertir zonas horarias
export function parts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(iso || ''));
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] === undefined ? null : +m[4], mi: m[5] === undefined ? null : +m[5] };
}
export function fmtFecha(iso) {
  const p = parts(iso); if (!p) return '';
  const dow = DIAS[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()];
  return `${dow} ${p.d} ${MESES[p.mo - 1]} ${p.y}`;
}
export function fmtHora(iso) {
  const p = parts(iso); if (!p || p.h === null) return '';
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${h12}:${String(p.mi).padStart(2, '0')} ${p.h < 12 ? 'a. m.' : 'p. m.'}`;
}
export const fmtFechaHora = (iso) => `${fmtFecha(iso)} · ${fmtHora(iso)}`;
export const diaNum = (iso) => parts(iso)?.d ?? '';
export const mesCorto = (iso) => { const p = parts(iso); return p ? MESES[p.mo - 1] : ''; };
export const mesLargo = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MESES_L[m - 1]} ${y}`; };
const CRC = new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const fmtMoney = (n) => CRC.format(Number(n) || 0);
export const fmtMB = (b) => (b / 1024 / 1024).toFixed(1) + ' MB';
// Para <input type="datetime-local"> (acepta 'AAAA-MM-DDTHH:mm')
export const toInputDT = (iso) => String(iso || '').slice(0, 16);

// Fecha de HOY en la zona horaria del navegador (no usar toISOString(): devuelve la fecha UTC y de noche en Costa Rica ya sería "mañana")
export function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// ---- aviso breve (toast) ----
let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiado'); } catch { toast('No se pudo copiar: seleccionalo y copialo a mano'); }
}

// Datos de un formulario como objeto simple (los checkbox quedan true/false)
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'file') continue;
    else o[el.name] = el.value;
  }
  return o;
}
