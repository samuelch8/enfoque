// Panel del administrador: resumen del mes y próximas sesiones.
import { $, html, fmtMoney, fmtFechaHora, mesLargo } from '../util.js';
import { api } from '../api.js';

export async function renderPanel(app) {
  async function dibujar(mes) {
    const r = await api.get('/api/admin/panel' + (mes ? `?mes=${mes}` : ''));
    app.innerHTML = html`<main>
    <div class="wrap a-head"><div><div class="eyebrow">Panel de Felix</div><h2>Resumen de <span class="grad">${mesLargo(r.mes)}</span></h2></div>
      <div><label for="mes" style="margin:0 0 4px">Mes</label><input id="mes" type="month" value="${r.mes}"></div></div>
    <div class="wrap a-body">
      <div class="sum">
        <div class="stat"><span>Clientes activos</span><b>${r.clientesActivos}</b></div>
        <div class="stat"><span>Sesiones del mes</span><b>${r.sesionesMes}</b></div>
        <div class="stat"><span>Facturado</span><b>${fmtMoney(r.facturadoMes)}</b></div>
        <div class="stat"><span>Cobrado</span><b>${fmtMoney(r.cobradoMes)}</b></div>
        <div class="stat"><span>Por cobrar del mes</span><b>${fmtMoney(r.pendienteMes)}</b></div>
        <div class="stat"><span>Saldo pendiente total</span><b>${fmtMoney(r.saldoPendienteTotal)}</b></div>
      </div>
      <p class="tip">Las sesiones canceladas no se cuentan en estos totales.</p>
      <h3 style="font-family:var(--display);font-weight:400;font-size:34px;margin:30px 0 14px">Próximas sesiones</h3>
      ${r.proximas.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Cuándo</th><th>Cliente</th><th>Categoría</th><th>Lugar</th><th>Pago</th></tr></thead><tbody>
        ${r.proximas.map((s) => html`<tr><td>${fmtFechaHora(s.inicio)}</td><td>${s.cliente}</td><td>${s.categoria}</td><td>${s.lugar || '—'}</td><td><span class="badge ${{ Pagado: 'ok', Parcial: 'warn' }[s.estadoPago] || 'off'}">${s.estadoPago}</span></td></tr>`)}</tbody></table></div>`
        : html`<div class="empty">No hay sesiones programadas. Creá una en <a href="#/admin/sesiones" style="color:var(--teal)">Sesiones</a>.</div>`}
    </div></main>`.toString();
    $('#mes', app).addEventListener('change', (e) => { if (e.target.value) dibujar(e.target.value).catch(() => {}); });
  }
  await dibujar();
}
