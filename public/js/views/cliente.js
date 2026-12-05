// Área privada del cliente: sus sesiones, pagos y fotos. Todo lo pide al servidor, que comprueba que sea suyo.
import { $, html, raw, fmtFecha, fmtHora, fmtMoney, diaNum, mesCorto, fmtFechaHora } from '../util.js';
import { api, reportError } from '../api.js';
import { state } from '../state.js';
import { openLightbox } from '../ui.js';

const badgeEstado = (e) => ({ Programada: 'prog', Realizada: 'ok', Cancelada: 'off' }[e] || '');
const badgePago = (e) => ({ Pagado: 'ok', Parcial: 'warn', Pendiente: 'off' }[e] || '');

export async function renderClienteInicio(app) {
  const sesiones = await api.get('/api/cliente/sesiones');
  const validas = sesiones.filter((s) => s.estado !== 'Cancelada');
  const total = validas.reduce((a, s) => a + s.precioTotal, 0);
  const pagado = validas.reduce((a, s) => a + s.totalPagado, 0);
  const saldo = validas.reduce((a, s) => a + s.saldo, 0);
  const primerNombre = state.user.nombre.split(' ')[0];

  app.innerHTML = html`<main>
  <div class="wrap c-head">
    <div class="eyebrow">Mi cuenta</div>
    <h2>Hola, <span class="grad">${primerNombre}</span></h2>
    <p class="muted">Acá están tus sesiones con Felix, el estado de cada pago y tus fotos.</p>
    <div class="sum">
      <div class="stat"><span>Sesiones</span><b>${validas.length}</b></div>
      <div class="stat"><span>Total</span><b>${fmtMoney(total)}</b></div>
      <div class="stat"><span>Pagado</span><b>${fmtMoney(pagado)}</b></div>
      <div class="stat"><span>Saldo pendiente</span><b>${fmtMoney(saldo)}</b></div>
    </div>
    <a class="btn-link" href="#/cambiar-clave">Cambiar mi contraseña</a>
  </div>
  <div class="wrap"><div class="sess">
    ${sesiones.length ? sesiones.map((s) => {
      const pct = s.precioTotal > 0 ? Math.min(100, Math.round(s.totalPagado / s.precioTotal * 100)) : 0;
      return html`<article class="sc">
        <div class="dt"><b>${diaNum(s.inicio)}</b><span>${mesCorto(s.inicio)}</span></div>
        <div><h3>${s.categoria}</h3><div class="tags"><span class="badge ${badgeEstado(s.estado)}">${s.estado}</span>
          ${s.estado !== 'Cancelada' ? html`<span class="badge ${badgePago(s.estadoPago)}">Pago: ${s.estadoPago}</span>` : ''}</div>
          <p class="tip" style="margin:8px 0 0">${fmtFecha(s.inicio)} · ${fmtHora(s.inicio)}${s.lugar ? ' · ' + s.lugar : ''}</p></div>
        <div class="money"><div><span>Precio</span><br><b>${fmtMoney(s.precioTotal)}</b></div><div><span>Pagado</span><br><b>${fmtMoney(s.totalPagado)}</b></div><div><span>Saldo</span><br><b>${fmtMoney(s.saldo)}</b></div>
          <div class="bar2"><i style="width:${pct}%"></i></div></div>
        <div class="act">${s.totalFotos > 0 ? html`<a class="cta" href="#/cliente/sesion/${s.id}">Ver fotos (${s.totalFotos})</a>` : html`<a class="cta" href="#/cliente/sesion/${s.id}">Ver detalle</a>`}</div>
      </article>`;
    }) : html`<div class="empty">Todavía no tenés sesiones registradas. Cuando Felix agende la primera, la vas a ver acá.</div>`}
  </div></div></main>`.toString();
}

export async function renderClienteSesion(app, id) {
  const [s, fotos, pagos] = await Promise.all([
    api.get(`/api/cliente/sesiones/${id}`), api.get(`/api/cliente/sesiones/${id}/fotos`), api.get(`/api/cliente/sesiones/${id}/pagos`),
  ]);
  app.innerHTML = html`<main>
  <div class="wrap g-head">
    <a class="back" href="#/cliente">← Mis sesiones</a>
    <div class="eyebrow">${fmtFechaHora(s.inicio)}</div>
    <h2>${s.categoria}</h2>
    <p>${s.lugar || ''} <span class="badge ${badgeEstado(s.estado)}">${s.estado}</span>
      ${s.estado !== 'Cancelada' ? html`<span class="badge ${badgePago(s.estadoPago)}">Pago: ${s.estadoPago}</span>` : ''}</p>
    ${fotos.length ? html`<div class="row"><a class="cta fill" href="/api/cliente/sesiones/${s.id}/zip">Descargar todas (.zip)</a></div>` : ''}
  </div>
  <div class="wrap">
    ${fotos.length ? html`<div class="masonry" id="cpics">${fotos.map((f, i) => html`<div class="gx" style="--r:1">
      <button type="button" class="gz" data-i="${i}" aria-label="Ampliar ${f.nombre}"><img class="ph" src="/api/cliente/fotos/${f.id}/miniatura" alt="${f.nombre}" loading="lazy" draggable="false"></button>
      <a class="dl" href="/api/cliente/fotos/${f.id}/archivo?descargar=1" aria-label="Descargar ${f.nombre}" title="Descargar">↓</a></div>`)}</div>`
      : html`<div class="empty">${s.estado === 'Cancelada' ? 'Esta sesión fue cancelada.' : 'Tus fotos todavía no están listas. Felix las sube después de editarlas.'}</div>`}
  </div>
  <div class="wrap" style="padding-block:40px 80px">
    <h3 style="font-family:var(--display);font-weight:400;font-size:34px;margin:0 0 14px">Pagos</h3>
    <div class="sum"><div class="stat"><span>Precio</span><b>${fmtMoney(pagos.resumen.precioTotal)}</b></div><div class="stat"><span>Pagado</span><b>${fmtMoney(pagos.resumen.totalPagado)}</b></div><div class="stat"><span>Saldo</span><b>${fmtMoney(pagos.resumen.saldo)}</b></div></div>
    ${pagos.pagos.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Método</th><th>Referencia</th><th class="num">Monto</th></tr></thead><tbody>
      ${pagos.pagos.map((p) => html`<tr><td>${fmtFecha(p.fecha)}</td><td>${p.metodo}</td><td>${p.referencia || '—'}</td><td class="num">${fmtMoney(p.monto)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty">Todavía no hay pagos registrados.</div>`}
  </div></main>`.toString();

  const items = fotos.map((f) => ({ src: `/api/cliente/fotos/${f.id}/archivo`, caption: f.nombre }));
  $('#cpics', app)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) openLightbox(items, Number(b.dataset.i), { protegida: false });
  });
}
