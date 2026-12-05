// Administración de clientes: buscar, crear, editar, activar/desactivar y restablecer contraseña.
import { $, html, raw, formData, debounce, toast, copyText, fmtFecha } from '../util.js';
import { api, qs, reportError } from '../api.js';
import { modal, confirmar, onSubmit } from '../ui.js';

export async function renderClientes(app) {
  app.innerHTML = html`<main>
    <div class="wrap a-head"><div><div class="eyebrow">Administración</div><h2>Clientes</h2></div>
      <button type="button" class="bt pri" id="nuevo">+ Nuevo cliente</button></div>
    <div class="wrap a-body">
      <div class="tools"><div><label for="q">Buscar</label><input id="q" type="search" placeholder="Nombre, correo o teléfono" style="min-width:260px"></div></div>
      <div id="lista"></div>
    </div></main>`.toString();

  async function cargar() {
    const q = $('#q', app).value.trim();
    const clientes = await api.get('/api/admin/clientes' + qs({ buscar: q }));
    $('#lista', app).innerHTML = clientes.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Cliente</th><th>Contacto</th><th class="num">Sesiones</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
      ${clientes.map((c) => html`<tr>
        <td><b>${c.nombre} ${c.apellidos}</b><small>Desde ${fmtFecha(c.fechaRegistro)}</small></td>
        <td>${c.email}<small>${c.telefono || 'Sin teléfono'}</small></td>
        <td class="num">${c.totalSesiones}</td>
        <td>${c.activo ? html`<span class="badge ok">Activo</span>` : html`<span class="badge off">Desactivado</span>`}${c.debeCambiarPassword ? html`<br><span class="tip">Contraseña temporal</span>` : ''}</td>
        <td><div class="row"><button type="button" class="bt sm" data-a="editar" data-id="${c.id}">Editar</button>
          <button type="button" class="bt sm" data-a="clave" data-id="${c.id}">Nueva contraseña</button>
          <button type="button" class="bt sm ${c.activo ? 'dng' : ''}" data-a="activo" data-id="${c.id}" data-v="${c.activo ? '0' : '1'}">${c.activo ? 'Desactivar' : 'Activar'}</button></div></td></tr>`)}
    </tbody></table></div>` : html`<div class="empty">No hay clientes${q ? ' que coincidan con la búsqueda' : ' todavía'}.</div>`;
    $('#lista', app)._clientes = clientes;
  }

  function formCliente(c) {
    return html`<form id="cf" novalidate><div class="fgrid">
      <div><label for="nombre">Nombre</label><input id="nombre" name="nombre" maxlength="60" required value="${c?.nombre || ''}"></div>
      <div><label for="apellidos">Apellidos</label><input id="apellidos" name="apellidos" maxlength="80" required value="${c?.apellidos || ''}"></div>
      <div><label for="email">Correo</label><input id="email" name="email" type="email" maxlength="120" required value="${c?.email || ''}"></div>
      <div><label for="telefono">Teléfono</label><input id="telefono" name="telefono" maxlength="20" placeholder="8888-8888" value="${c?.telefono || ''}"></div>
      <div class="full"><label for="notas">Notas (solo las ve Felix)</label><textarea id="notas" name="notas" maxlength="500">${c?.notas || ''}</textarea></div></div>
      <p class="err" role="alert" hidden></p>
      <div class="btn-row"><button type="submit" class="bt pri">${c ? 'Guardar cambios' : 'Crear cliente'}</button><button type="button" class="bt" data-close>Cancelar</button></div></form>`;
  }

  function mostrarClave(titulo, nombre, clave) {
    const m = modal({ titulo, cuerpo: html`<p class="muted" style="margin-top:10px">Entregale esta contraseña temporal a <b>${nombre}</b>. Se muestra <b>una sola vez</b>; el cliente deberá cambiarla al entrar.</p>
      <div class="secret">${clave}</div><div class="btn-row"><button type="button" class="bt pri" id="cp">Copiar</button><button type="button" class="bt" data-close>Listo</button></div>` });
    $('#cp', m.el).addEventListener('click', () => copyText(clave));
  }

  $('#nuevo', app).addEventListener('click', () => {
    const m = modal({ titulo: 'Nuevo cliente', cuerpo: formCliente(null) });
    onSubmit($('#cf', m.el), async () => {
      const r = await api.post('/api/admin/clientes', formData($('#cf', m.el)));
      m.close(); await cargar();
      mostrarClave('Cliente creado', `${r.cliente.nombre} ${r.cliente.apellidos}`, r.passwordTemporal);
    });
  });

  $('#q', app).addEventListener('input', debounce(() => cargar().catch(reportError), 300));

  $('#lista', app).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const c = $('#lista', app)._clientes.find((x) => x.id === Number(b.dataset.id));
    try {
      if (b.dataset.a === 'editar') {
        const m = modal({ titulo: 'Editar cliente', cuerpo: formCliente(c) });
        onSubmit($('#cf', m.el), async () => { await api.put(`/api/admin/clientes/${c.id}`, formData($('#cf', m.el))); m.close(); toast('Cliente actualizado.'); await cargar(); });
      } else if (b.dataset.a === 'clave') {
        if (await confirmar({ titulo: 'Nueva contraseña temporal', mensaje: `Se generará una contraseña temporal para ${c.nombre} ${c.apellidos}. La anterior dejará de funcionar y se desbloqueará la cuenta si estaba bloqueada.`, textoOk: 'Generar' })) {
          const r = await api.post(`/api/admin/clientes/${c.id}/restablecer`);
          mostrarClave('Contraseña restablecida', `${c.nombre} ${c.apellidos}`, r.passwordTemporal); await cargar();
        }
      } else if (b.dataset.a === 'activo') {
        const activar = b.dataset.v === '1';
        if (activar || await confirmar({ titulo: 'Desactivar cliente', mensaje: `${c.nombre} ${c.apellidos} ya no podrá iniciar sesión ni se le podrán agendar sesiones. Su historial se conserva y podés activarlo de nuevo.`, textoOk: 'Desactivar', peligro: true })) {
          await api.patch(`/api/admin/clientes/${c.id}/activo`, { activo: activar });
          toast(activar ? 'Cliente activado.' : 'Cliente desactivado.'); await cargar();
        }
      }
    } catch (err) { reportError(err); }
  });

  await cargar();
}
