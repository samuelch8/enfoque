// Agenda de sesiones: crear/editar, cambiar estado, registrar pagos y subir fotos privadas del cliente.
import { $, $$, html, raw, formData, toast, fmtFechaHora, fmtFecha, fmtMoney, fmtMB, toInputDT, hoyLocal } from '../util.js';
import { api, qs, reportError } from '../api.js';
import { modal, confirmar, onSubmit, openLightbox } from '../ui.js';

const bE = (e) => ({ Programada: 'prog', Realizada: 'ok', Cancelada: 'off' }[e] || '');
const bP = (e) => ({ Pagado: 'ok', Parcial: 'warn', Pendiente: 'off' }[e] || '');
const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro'];

export async function renderSesiones(app) {
  const [clientes, categorias] = await Promise.all([api.get('/api/admin/clientes'), api.get('/api/admin/categorias')]);
  const hoyMes = hoyLocal().slice(0, 7);

  app.innerHTML = html`<main>
    <div class="wrap a-head"><div><div class="eyebrow">Administración</div><h2>Sesiones</h2></div>
      <button type="button" class="bt pri" id="nueva">+ Nueva sesión</button></div>
    <div class="wrap a-body">
      <div class="tools" id="filtros">
        <div><label for="fm">Mes</label><input id="fm" type="month" value="${hoyMes}"></div>
        <div><label for="fe">Estado</label><select id="fe"><option value="">Todos</option><option>Programada</option><option>Realizada</option><option>Cancelada</option></select></div>
        <div><label for="fc">Cliente</label><select id="fc"><option value="">Todos</option>${clientes.map((c) => html`<option value="${c.id}">${c.nombre} ${c.apellidos}</option>`)}</select></div>
        <button type="button" class="bt sm" id="todos">Ver todas las fechas</button>
      </div>
      <div id="lista"></div>
    </div></main>`.toString();

  let sesiones = [];
  async function cargar() {
    sesiones = await api.get('/api/admin/sesiones' + qs({ mes: $('#fm', app).value, estado: $('#fe', app).value, idCliente: $('#fc', app).value }));
    $('#lista', app).innerHTML = sesiones.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Cuándo</th><th>Cliente</th><th>Categoría</th><th>Estado</th><th>Pago</th><th class="num">Precio</th><th class="num">Saldo</th><th>Acciones</th></tr></thead><tbody>
      ${sesiones.map((s) => html`<tr>
        <td><b>${fmtFecha(s.inicio)}</b><small>${fmtFechaHora(s.inicio).split('·')[1].trim()} · ${s.duracionMin} min${s.lugar ? ' · ' + s.lugar : ''}</small></td>
        <td>${s.cliente}</td><td>${s.categoria}</td>
        <td><span class="badge ${bE(s.estado)}">${s.estado}</span></td>
        <td>${s.estado === 'Cancelada' ? '—' : html`<span class="badge ${bP(s.estadoPago)}">${s.estadoPago}</span>`}</td>
        <td class="num">${fmtMoney(s.precioTotal)}</td><td class="num">${s.estado === 'Cancelada' ? '—' : fmtMoney(s.saldo)}</td>
        <td><div class="row">
          ${s.estado === 'Programada' ? html`<button type="button" class="bt sm" data-a="editar" data-id="${s.id}">Editar</button>` : ''}
          ${s.estado !== 'Cancelada' ? html`<button type="button" class="bt sm" data-a="pagos" data-id="${s.id}">Pagos</button>` : ''}
          ${s.estado === 'Realizada' ? html`<button type="button" class="bt sm" data-a="fotos" data-id="${s.id}">Fotos (${s.totalFotos})</button>` : ''}
          ${s.estado === 'Programada' ? html`<button type="button" class="bt sm" data-a="realizada" data-id="${s.id}">Marcar realizada</button><button type="button" class="bt sm dng" data-a="cancelar" data-id="${s.id}">Cancelar</button>` : ''}
        </div></td></tr>`)}</tbody></table></div>` : html`<div class="empty">No hay sesiones con esos filtros.</div>`;
  }

  // ---------- crear / editar ----------
  function formSesion(s) {
    const sel = (lista, val, lbl) => lista.map((x) => html`<option value="${x.id}" ${x.id === val ? 'selected' : ''}>${lbl(x)}</option>`);
    return html`<form id="sf" novalidate><div class="fgrid">
      <div><label for="idCliente">Cliente</label><select id="idCliente" name="idCliente" required><option value="">Elegí…</option>${sel(clientes.filter((c) => c.activo || (s && c.id === s.idCliente)), s?.idCliente, (c) => `${c.nombre} ${c.apellidos}`)}</select></div>
      <div><label for="idCategoria">Categoría</label><select id="idCategoria" name="idCategoria" required><option value="">Elegí…</option>${sel(categorias.filter((c) => c.activa || (s && c.id === s.idCategoria)), s?.idCategoria, (c) => c.nombre)}</select></div>
      <div><label for="inicio">Fecha y hora de inicio</label><input id="inicio" name="inicio" type="datetime-local" required value="${s ? toInputDT(s.inicio) : ''}"></div>
      <div><label for="duracionMin">Duración (minutos)</label><input id="duracionMin" name="duracionMin" type="number" min="15" max="720" step="5" required value="${s?.duracionMin ?? 60}"></div>
      <div><label for="lugar">Lugar</label><input id="lugar" name="lugar" maxlength="150" value="${s?.lugar || ''}"></div>
      <div><label for="precioTotal">Precio total (₡)</label><input id="precioTotal" name="precioTotal" type="number" min="0" step="0.01" required class="price-in" value="${s?.precioTotal ?? ''}"></div>
      ${s ? '' : html`<div><label for="estado">Tipo de registro</label><select id="estado" name="estado"><option value="Programada">Sesión futura (programada)</option><option value="Realizada">Trabajo ya realizado (fecha pasada)</option></select></div>`}
      <div class="full"><label for="notas">Notas</label><textarea id="notas" name="notas" maxlength="500">${s?.notas || ''}</textarea></div></div>
      <p class="hint">Una sesión programada debe ser futura y no cruzarse con otra programada. Un trabajo ya realizado se registra con fecha pasada.</p>
      <p class="err" role="alert" hidden></p>
      <div class="btn-row"><button type="submit" class="bt pri">${s ? 'Guardar cambios' : 'Crear sesión'}</button><button type="button" class="bt" data-close>Cancelar</button></div></form>`;
  }
  function abrirForm(s) {
    const m = modal({ titulo: s ? 'Editar sesión' : 'Nueva sesión', cuerpo: formSesion(s) });
    onSubmit($('#sf', m.el), async () => {
      const d = formData($('#sf', m.el));
      if (s) await api.put(`/api/admin/sesiones/${s.id}`, d); else await api.post('/api/admin/sesiones', d);
      m.close(); toast(s ? 'Sesión actualizada.' : 'Sesión creada.');
      if (!s && d.inicio) { $('#fm', app).value = d.inicio.slice(0, 7); }
      await cargar();
    });
  }

  // ---------- pagos ----------
  async function abrirPagos(s) {
    const m = modal({ titulo: `Pagos · ${s.cliente}`, ancho: true, cuerpo: html`<div id="pg"></div>` });
    async function pintar() {
      const r = await api.get(`/api/admin/sesiones/${s.id}/pagos`);
      $('#pg', m.el).innerHTML = html`
        <div class="sum" style="margin:14px 0"><div class="stat"><span>Precio</span><b>${fmtMoney(r.resumen.precioTotal)}</b></div><div class="stat"><span>Pagado</span><b>${fmtMoney(r.resumen.totalPagado)}</b></div><div class="stat"><span>Saldo</span><b>${fmtMoney(r.resumen.saldo)}</b></div></div>
        <div class="tags" style="margin-bottom:14px"><span class="badge ${bP(r.resumen.estadoPago)}">Estado de pago: ${r.resumen.estadoPago}</span></div>
        ${r.pagos.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Método</th><th>Referencia</th><th class="num">Monto</th></tr></thead><tbody>${r.pagos.map((p) => html`<tr><td>${fmtFecha(p.fecha)}</td><td>${p.metodo}</td><td>${p.referencia || '—'}</td><td class="num">${fmtMoney(p.monto)}</td></tr>`)}</tbody></table></div>` : html`<div class="empty">Sin pagos todavía.</div>`}
        ${r.resumen.saldo > 0 ? html`<form id="pf" novalidate style="margin-top:22px"><div class="eyebrow">Registrar pago</div><div class="fgrid">
          <div><label for="monto">Monto (₡)</label><input id="monto" name="monto" type="number" min="0.01" step="0.01" required max="${r.resumen.saldo}" value="${r.resumen.saldo}"></div>
          <div><label for="metodo">Método</label><select id="metodo" name="metodo">${METODOS.map((x) => html`<option>${x}</option>`)}</select></div>
          <div><label for="fecha">Fecha del pago</label><input id="fecha" name="fecha" type="date" max="${hoyLocal()}" value="${hoyLocal()}"></div>
          <div><label for="referencia">Referencia (opcional)</label><input id="referencia" name="referencia" maxlength="80" placeholder="N.º de SINPE, recibo..."></div></div>
          <p class="hint">No se puede pagar más que el saldo pendiente.</p><p class="err" role="alert" hidden></p>
          <div class="btn-row"><button type="submit" class="bt pri">Registrar pago</button></div></form>` : html`<p class="tip" style="margin-top:18px">Esta sesión ya está pagada por completo.</p>`}`.toString();
      const f = $('#pf', m.el);
      if (f) onSubmit(f, async () => { await api.post(`/api/admin/sesiones/${s.id}/pagos`, formData(f)); toast('Pago registrado.'); await pintar(); await cargar(); });
    }
    await pintar();
  }

  // ---------- fotos privadas ----------
  async function abrirFotos(s) {
    const m = modal({ titulo: `Fotos · ${s.cliente}`, ancho: true, cuerpo: html`<div id="ft"></div>` });
    async function pintar() {
      const fotos = await api.get(`/api/admin/sesiones/${s.id}/fotos`);
      $('#ft', m.el).innerHTML = html`
        <p class="muted" style="margin-top:10px">Estas fotos son <b>privadas</b>: solo las ve ${s.cliente} en su área de cliente. JPG, PNG o WebP, máximo 10 MB cada una y 30 por envío.</p>
        <form id="uf" novalidate><label for="fotos">Seleccionar fotos</label><input id="fotos" name="fotos" type="file" accept="image/jpeg,image/png,image/webp" multiple required>
          <p class="err" role="alert" hidden></p><div class="btn-row"><button type="submit" class="bt pri">Subir fotos</button></div></form>
        <div id="res"></div>
        ${fotos.length ? html`<div class="pgrid">${fotos.map((f, i) => html`<div class="pcard"><div class="th"><img src="/api/admin/fotos/${f.id}/miniatura" alt="${f.nombre}" loading="lazy"></div>
          <div class="bd"><b title="${f.nombre}">${f.nombre}</b><span class="tip">${fmtMB(f.tamano)}</span><div class="acts"><button type="button" class="bt sm" data-ver="${i}">Ver</button><button type="button" class="bt sm dng" data-del="${f.id}">Borrar</button></div></div></div>`)}</div>` : html`<div class="empty" style="margin-top:18px">Sin fotos todavía.</div>`}`.toString();
      const items = fotos.map((f) => ({ src: `/api/admin/fotos/${f.id}/archivo`, caption: f.nombre }));
      $('#ft', m.el).onclick = async (e) => {
        const v = e.target.closest('[data-ver]'); const d = e.target.closest('[data-del]');
        if (v) openLightbox(items, Number(v.dataset.ver), { protegida: false });
        if (d && await confirmar({ titulo: 'Borrar foto', mensaje: 'La foto se elimina del sistema y el cliente ya no podrá verla. No se puede deshacer.', textoOk: 'Borrar', peligro: true })) {
          try { await api.del(`/api/admin/fotos/${d.dataset.del}`); toast('Foto borrada.'); await pintar(); await cargar(); } catch (err) { reportError(err); }
        }
      };
      onSubmit($('#uf', m.el), async () => {
        const files = $('#fotos', m.el).files;
        if (!files.length) throw new Error('Seleccioná al menos una foto.');
        const fd = new FormData(); [...files].forEach((f) => fd.append('fotos', f));
        const r = await api.upload(`/api/admin/sesiones/${s.id}/fotos`, fd);
        await pintar(); await cargar();
        toast(`${r.subidas.length} foto(s) subida(s).`);
        if (r.rechazadas.length) $('#res', m.el).innerHTML = html`<div class="empty" style="margin-top:14px;text-align:left"><b>No se subieron ${r.rechazadas.length}:</b><ul>${r.rechazadas.map((x) => html`<li>${x.archivo}: ${x.motivo}</li>`)}</ul></div>`.toString();
      });
    }
    await pintar();
  }

  // ---------- eventos ----------
  $('#nueva', app).addEventListener('click', () => abrirForm(null));
  ['fm', 'fe', 'fc'].forEach((id) => $('#' + id, app).addEventListener('change', () => cargar().catch(reportError)));
  $('#todos', app).addEventListener('click', () => { $('#fm', app).value = ''; cargar().catch(reportError); });
  $('#lista', app).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const s = sesiones.find((x) => x.id === Number(b.dataset.id));
    try {
      if (b.dataset.a === 'editar') abrirForm(s);
      else if (b.dataset.a === 'pagos') await abrirPagos(s);
      else if (b.dataset.a === 'fotos') await abrirFotos(s);
      else if (b.dataset.a === 'realizada') {
        if (await confirmar({ titulo: 'Marcar como realizada', mensaje: 'La sesión pasará a "Realizada" y ya no se podrá editar ni cancelar.', textoOk: 'Marcar realizada' })) { await api.patch(`/api/admin/sesiones/${s.id}/estado`, { estado: 'Realizada' }); toast('Sesión realizada.'); await cargar(); }
      } else if (b.dataset.a === 'cancelar') {
        if (await confirmar({ titulo: 'Cancelar sesión', mensaje: 'La sesión pasará a "Cancelada" (libera el horario) y no cuenta en los totales. No se puede cancelar una sesión que ya tiene pagos.', textoOk: 'Cancelar sesión', peligro: true })) { await api.patch(`/api/admin/sesiones/${s.id}/estado`, { estado: 'Cancelada' }); toast('Sesión cancelada.'); await cargar(); }
      }
    } catch (err) { reportError(err); }
  });

  await cargar();
}
