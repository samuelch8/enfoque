// Fechas "ingenuas" (sin zona): texto 'AAAA-MM-DDTHH:mm:ss' en la hora local del estudio.
// Se guardan tal cual en la base de datos, así que no hay conversiones de zona horaria que se descuadren.

function pad(n) { return String(n).padStart(2, '0'); }

function formatInTz(date, tz) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).reduce((a, p) => { a[p.type] = p.value; return a; }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

// Reloj inyectable: en producción usa la hora real; en las pruebas se reemplaza por una fija.
function createClock(tz = 'America/Costa_Rica') {
  return {
    nowIso: () => formatInTz(new Date(), tz),
    today: () => formatInTz(new Date(), tz).slice(0, 10),
  };
}

function addMinutes(iso, minutes) {
  const d = new Date(iso + 'Z');
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 19);
}

function addDays(iso, days) {
  return addMinutes(iso, days * 1440);
}

// Primer día del mes siguiente a 'AAAA-MM' (para consultas por mes)
function nextMonthStart(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01T00:00:00`;
}

module.exports = { createClock, addMinutes, addDays, nextMonthStart, formatInTz };
