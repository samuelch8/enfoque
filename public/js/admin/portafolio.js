// Administración del portafolio público: subir fotos, ocultar, destacar (máx. 6), editar y borrar.
import { $, html, formData, toast } from '../util.js';
import { api, reportError } from '../api.js';
import { modal, confirmar, onSubmit, openLightbox } from '../ui.js';
import { invalidatePortafolio } from '../state.js';

export async function renderPortafolioAdmin(app) {
  const categorias = (await api.get('/api/admin/categorias'));
  let fotos = [];

  app.innerHTML = html`<main>
    <div class="wrap a-head"><div><div class="eyebrow">Administración</div><h2>Portafolio</h2></div>
      <button type="button" class="bt pri" id="subir">+ Subir foto</button></div>
    <div class="wrap a-body">
      <p class="tip">Las fotos del portafolio son públicas: sube solo las que quieras mostrar. Podés destacar hasta 6 (aparecen en el inicio).</p>
      <div class="tools"><div><label for="fc">Categoría</label><select id="fc"><option value="">Todas</option>${categorias.map((c) => html`<option value="${c.id}">${c.nombre}</option>`)}</select></div>
        <span class="tip" id="cuenta"></span></div>
      <div id="lista"></div>
    </div></main>`.toString();

  async function cargar() {
    const cat = $('#fc', app).value;
    fotos = await api.get('/api/admin/portafolio' + (cat ? `?categoria=${cat}` : ''));
    const dest = fotos.filter((f) => f.destacada).length;
    $('#cuenta', app).textContent = `${fotos.length} fotos · ${dest} destacadas${cat ? '' : ' de 6 permitidas'}`;
    $('#lista', app).innerHTML = fotos.length ? html`<div class="pgrid">${fotos.map((f, i) => html`<div class="pcard ${f.visible ? '' : 'hid'}">
      <div class="th"><img src="${f.miniatura}" alt="${f.titulo}" loading="lazy">${f.destacada ? html`<span class="star">★ Destacada</span>` : ''}</div>
      <div class="bd"><b title="${f.titulo}">${f.titulo}</b><span class="tip">${f.categoria}${f.visible ? '' : ' · Oculta'}</span>
        <div class="acts"><button type="button" class="bt sm" data-a="ver" data-i="${i}">Ver</button><button type="button" class="bt sm" data-a="editar" data-id="${f.id}">Editar</button>
          <button type="button" class="bt sm" data-a="visible" data-id="${f.id}">${f.visible ? 'Ocultar' : 'Mostrar'}</button>
          ${f.visible ? html`<button type="button" class="bt sm" data-a="destacar" data-id="${f.id}">${f.destacada ? 'Quitar ★' : 'Destacar ★'}</button>` : ''}
          <button type="button" class="bt sm dng" data-a="borrar" data-id="${f.id}">Borrar</button></div></div></div>`)}</div>`
      : html`<div class="empty">No hay fotos en el portafolio.</div>`;
  }

  async function refrescar() { invalidatePortafolio(); await cargar(); }

  $('#subir', app).addEventListener('click', () => {
    const m = modal({ titulo: 'Subir foto al portafolio', cuerpo: html`<form id="sf" novalidate><div class="fgrid">
      <div class="full"><label for="foto">Foto (JPG, PNG o WebP, máx. 10 MB)</label><input id="foto" name="foto" type="file" accept="image/jpeg,image/png,image/webp" required></div>
      <div><label for="idCategoria">Categoría</label><select id="idCategoria" name="idCategoria" required><option value="">Elegí…</option>${categorias.filter((c) => c.activa).map((c) => html`<option value="${c.id}">${c.nombre}</option>`)}</select></div>
      <div><label for="titulo">Título</label><input id="titulo" name="titulo" maxlength="100" required></div>
      <div class="full"><label for="descripcion">Descripción (opcional)</label><input id="descripcion" name="descripcion" maxlength="300"></div></div>
      <label class="chk"><input type="checkbox" name="destacada"> Destacar en el inicio</label>
      <p class="err" role="alert" hidden></p><div class="btn-row"><button type="submit" class="bt pri">Subir</button><button type="button" class="bt" data-close>Cancelar</button></div></form>` });
    onSubmit($('#sf', m.el), async () => {
      const file = $('#foto', m.el).files[0];
      if (!file) throw new Error('Seleccioná una foto.');
      const d = formData($('#sf', m.el));
      const fd = new FormData();
      fd.append('foto', file); fd.append('idCategoria', d.idCategoria); fd.append('titulo', d.titulo);
      fd.append('descripcion', d.descripcion || ''); fd.append('destacada', d.destacada ? 'true' : 'false');
      await api.upload('/api/admin/portafolio', fd);
      m.close(); toast('Foto publicada.'); await refrescar();
    });
  });

  $('#fc', app).addEventListener('change', () => cargar().catch(reportError));
  $('#lista', app).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const f = b.dataset.id ? fotos.find((x) => x.id === Number(b.dataset.id)) : null;
    try {
      if (b.dataset.a === 'ver') openLightbox(fotos.map((x) => ({ src: x.imagen, caption: x.titulo })), Number(b.dataset.i), { protegida: false });
      else if (b.dataset.a === 'visible') { await api.patch(`/api/admin/portafolio/${f.id}`, { visible: !f.visible }); await refrescar(); }
      else if (b.dataset.a === 'destacar') { await api.patch(`/api/admin/portafolio/${f.id}`, { destacada: !f.destacada }); await refrescar(); }
      else if (b.dataset.a === 'editar') {
        const m = modal({ titulo: 'Editar foto', cuerpo: html`<form id="ef" novalidate><div class="fgrid">
          <div><label for="titulo">Título</label><input id="titulo" name="titulo" maxlength="100" required value="${f.titulo}"></div>
          <div><label for="idCategoria">Categoría</label><select id="idCategoria" name="idCategoria">${categorias.filter((c) => c.activa || c.id === f.idCategoria).map((c) => html`<option value="${c.id}" ${c.id === f.idCategoria ? 'selected' : ''}>${c.nombre}</option>`)}</select></div>
          <div class="full"><label for="descripcion">Descripción</label><input id="descripcion" name="descripcion" maxlength="300" value="${f.descripcion || ''}"></div></div>
          <p class="err" role="alert" hidden></p><div class="btn-row"><button type="submit" class="bt pri">Guardar</button><button type="button" class="bt" data-close>Cancelar</button></div></form>` });
        onSubmit($('#ef', m.el), async () => { await api.patch(`/api/admin/portafolio/${f.id}`, formData($('#ef', m.el))); m.close(); toast('Foto actualizada.'); await refrescar(); });
      } else if (b.dataset.a === 'borrar') {
        if (await confirmar({ titulo: 'Borrar foto', mensaje: `Se elimina "${f.titulo}" del portafolio y del servidor. No se puede deshacer. Si solo querés quitarla de la web, usá "Ocultar".`, textoOk: 'Borrar', peligro: true })) {
          await api.del(`/api/admin/portafolio/${f.id}`); toast('Foto borrada.'); await refrescar();
        }
      }
    } catch (err) { reportError(err); }
  });

  await cargar();
}
