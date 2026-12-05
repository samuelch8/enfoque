// Administración de categorías de fotografía.
import { $, html, formData, toast } from '../util.js';
import { api, reportError } from '../api.js';
import { modal, onSubmit } from '../ui.js';
import { state, invalidatePortafolio } from '../state.js';

export async function renderCategorias(app) {
  app.innerHTML = html`<main>
    <div class="wrap a-head"><div><div class="eyebrow">Administración</div><h2>Categorías</h2></div>
      <button type="button" class="bt pri" id="nueva">+ Nueva categoría</button></div>
    <div class="wrap a-body"><p class="tip">Una categoría desactivada no se puede usar en sesiones nuevas y sus fotos dejan de verse en la web pública.</p><div id="lista"></div></div></main>`.toString();

  let cats = [];
  async function cargar() {
    cats = await api.get('/api/admin/categorias');
    state.config = null; invalidatePortafolio(); // para que el sitio público vea los cambios
    $('#lista', app).innerHTML = html`<div class="tbl-wrap"><table><thead><tr><th>Nombre</th><th>Descripción</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
      ${cats.map((c) => html`<tr><td><b>${c.nombre}</b></td><td>${c.descripcion || '—'}</td>
        <td>${c.activa ? html`<span class="badge ok">Activa</span>` : html`<span class="badge off">Desactivada</span>`}</td>
        <td><div class="row"><button type="button" class="bt sm" data-a="editar" data-id="${c.id}">Editar</button>
          <button type="button" class="bt sm" data-a="activa" data-id="${c.id}">${c.activa ? 'Desactivar' : 'Activar'}</button></div></td></tr>`)}</tbody></table></div>`.toString();
  }

  function abrir(c) {
    const m = modal({ titulo: c ? 'Editar categoría' : 'Nueva categoría', cuerpo: html`<form id="cf" novalidate>
      <label for="nombre">Nombre</label><input id="nombre" name="nombre" maxlength="50" required value="${c?.nombre || ''}">
      <label for="descripcion">Descripción</label><input id="descripcion" name="descripcion" maxlength="200" value="${c?.descripcion || ''}">
      ${c ? html`<label class="chk"><input type="checkbox" name="activa" ${c.activa ? 'checked' : ''}> Categoría activa</label>` : ''}
      <p class="err" role="alert" hidden></p><div class="btn-row"><button type="submit" class="bt pri">Guardar</button><button type="button" class="bt" data-close>Cancelar</button></div></form>` });
    onSubmit($('#cf', m.el), async () => {
      const d = formData($('#cf', m.el));
      if (c) await api.put(`/api/admin/categorias/${c.id}`, d); else await api.post('/api/admin/categorias', d);
      m.close(); toast('Categoría guardada.'); await cargar();
    });
  }

  $('#nueva', app).addEventListener('click', () => abrir(null));
  $('#lista', app).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const c = cats.find((x) => x.id === Number(b.dataset.id));
    try {
      if (b.dataset.a === 'editar') abrir(c);
      else { await api.put(`/api/admin/categorias/${c.id}`, { nombre: c.nombre, descripcion: c.descripcion, activa: !c.activa }); toast(c.activa ? 'Categoría desactivada.' : 'Categoría activada.'); await cargar(); }
    } catch (err) { reportError(err); }
  });
  await cargar();
}
