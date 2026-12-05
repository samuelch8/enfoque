// Validaciones de entrada. Todo lo que llega del navegador se revisa AQUÍ, en el servidor,
// porque las validaciones del navegador se pueden saltar.
const { badRequest } = require('./errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function text(v, { campo, label, max = 0, min = 0, required = false }) {
  const nombre = label || campo;
  const s = v === undefined || v === null ? '' : String(v).trim();
  if (!s) {
    if (required) throw badRequest(`${nombre} es obligatorio.`, campo);
    return null;
  }
  if (max && s.length > max) throw badRequest(`${nombre} no puede superar ${max} caracteres.`, campo);
  if (min && s.length < min) throw badRequest(`${nombre} debe tener al menos ${min} caracteres.`, campo);
  return s;
}

function email(v, campo = 'email') {
  const s = text(v, { campo, label: 'El correo', max: 120, required: true }).toLowerCase();
  if (!EMAIL_RE.test(s)) throw badRequest('El correo no tiene un formato válido.', campo);
  return s;
}

function phone(v, campo = 'telefono') {
  const s = text(v, { campo, label: 'El teléfono', max: 20 });
  if (s === null) return null;
  if (!/^[0-9 +\-]{8,20}$/.test(s)) {
    throw badRequest('El teléfono debe tener entre 8 y 20 caracteres: dígitos, espacios, + y -.', campo);
  }
  return s;
}

function integer(v, { campo, label, min = -Infinity, max = Infinity }) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n)) throw badRequest(`${label || campo} debe ser un número entero.`, campo);
  if (n < min || n > max) throw badRequest(`${label || campo} debe estar entre ${min} y ${max}.`, campo);
  return n;
}

function positiveId(v, campo = 'id') {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) throw badRequest('Identificador no válido.', campo);
  return n;
}

// Dinero con máximo 2 decimales. exclusiveMin: true => debe ser mayor que 'min' (por ejemplo, un pago > 0).
function money(v, { campo, label, min = 0, exclusiveMin = false }) {
  const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw badRequest(`${label || campo} debe ser un número.`, campo);
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) throw badRequest(`${label || campo} admite como máximo 2 decimales.`, campo);
  if (exclusiveMin ? n <= min : n < min) {
    throw badRequest(exclusiveMin ? `${label || campo} debe ser mayor que ${min}.` : `${label || campo} no puede ser menor que ${min}.`, campo);
  }
  return Math.round(n * 100) / 100;
}

function password(v, campo = 'nueva') {
  if (typeof v !== 'string' || v.length < 8 || !/[A-Za-z]/.test(v) || !/\d/.test(v)) {
    throw badRequest('La contraseña debe tener al menos 8 caracteres, con al menos una letra y un número.', campo);
  }
  return v;
}

function isRealDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Devuelve 'AAAA-MM-DDTHH:mm:00'. Acepta 'AAAA-MM-DDTHH:mm' o con espacio.
function dateTime(v, { campo, label }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/.exec(String(v || '').trim());
  if (!m || !isRealDate(+m[1], +m[2], +m[3]) || +m[4] > 23 || +m[5] > 59) {
    throw badRequest(`${label || campo} no es una fecha y hora válida.`, campo);
  }
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00`;
}

function date(v, { campo, label }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim());
  if (!m || !isRealDate(+m[1], +m[2], +m[3])) throw badRequest(`${label || campo} no es una fecha válida.`, campo);
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function oneOf(v, lista, { campo, label }) {
  if (!lista.includes(v)) throw badRequest(`${label || campo} no es válido. Opciones: ${lista.join(', ')}.`, campo);
  return v;
}

function bool(v, def = false) {
  if (v === undefined || v === null || v === '') return def;
  if (typeof v === 'boolean') return v;
  return ['1', 'true', 'si', 'sí', 'on'].includes(String(v).toLowerCase());
}

module.exports = { text, email, phone, integer, positiveId, money, password, dateTime, date, oneOf, bool, EMAIL_RE };
