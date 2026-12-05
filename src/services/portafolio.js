// Portafolio público: fotos que cualquier visitante puede ver. Máximo 6 destacadas visibles (RN).
const v = require('../util/validators');
const { badRequest, notFound, conflict } = require('../util/errors');

function createPortafolioService({ repos, storage, config }) {
  const publico = (f) => ({
    id: f.id_foto_portafolio, idCategoria: f.id_categoria, categoria: f.categoria_nombre, titulo: f.titulo,
    descripcion: f.descripcion, imagen: `/media/portafolio/${f.ruta_archivo}`, miniatura: `/media/portafolio/${f.ruta_miniatura}`,
    visible: f.visible, destacada: f.destacada, orden: f.orden,
  });

  async function categoriaActiva(id) {
    const c = await repos.categorias.byId(v.positiveId(id, 'idCategoria'));
    if (!c) throw badRequest('La categoría no existe.', 'idCategoria');
    return c;
  }

  async function validarDestacadas(destacada, visible, excluirId) {
    if (destacada && !visible) throw badRequest('Una foto oculta no puede ser destacada.', 'destacada');
    if (destacada && (await repos.portafolio.countDestacadasVisibles(excluirId)) >= config.limits.destacadas) {
      throw conflict(`Solo puede haber ${config.limits.destacadas} fotos destacadas. Quita una antes de destacar otra.`, 'destacada');
    }
  }

  return {
    // Vista pública: solo fotos visibles y de categorías activas, con paginación
    async listPublico(q = {}) {
      const idCategoria = q.categoria ? v.positiveId(q.categoria, 'categoria') : null;
      const limit = Math.min(Math.max(Number(q.limite) || config.limits.paginaPortafolio, 1), 60);
      const pagina = Math.max(Number(q.pagina) || 1, 1);
      const r = await repos.portafolio.list({ soloVisibles: true, idCategoria, limit, offset: (pagina - 1) * limit });
      return { total: r.total, pagina, limite: limit, fotos: r.rows.map(publico) };
    },
    async destacadas() {
      const r = await repos.portafolio.list({ soloVisibles: true, soloDestacadas: true, limit: config.limits.destacadas });
      return r.rows.map(publico);
    },
    // Vista del administrador: todas, incluidas las ocultas
    async listAdmin(q = {}) {
      const idCategoria = q.categoria ? v.positiveId(q.categoria, 'categoria') : null;
      return (await repos.portafolio.list({ idCategoria })).rows.map(publico);
    },

    async create({ idCategoria, titulo, descripcion, buffer, destacada = false, visible = true }) {
      await categoriaActiva(idCategoria);
      const t = v.text(titulo, { campo: 'titulo', label: 'El título', max: 100, required: true });
      const d = v.text(descripcion, { campo: 'descripcion', label: 'La descripción', max: 300 });
      const dest = v.bool(destacada), vis = v.bool(visible, true);
      await validarDestacadas(dest, vis, null);
      const g = await storage.savePortfolio(buffer);
      try {
        const id = await repos.portafolio.create({
          id_categoria: Number(idCategoria), titulo: t, descripcion: d, ruta_archivo: g.ruta_archivo, ruta_miniatura: g.ruta_miniatura,
          visible: vis, destacada: dest, orden: await repos.portafolio.nextOrden(),
        });
        return publico(await repos.portafolio.byId(id));
      } catch (e) {
        await storage.remove('portafolio', g.ruta_archivo, g.ruta_miniatura); // si falla la BD, no deja archivos huérfanos
        throw e;
      }
    },

    async update(id, body) {
      const f = await repos.portafolio.byId(v.positiveId(id));
      if (!f) throw notFound('Foto no encontrada.');
      body = body || {};
      const fields = {};
      if (body.titulo !== undefined) fields.titulo = v.text(body.titulo, { campo: 'titulo', label: 'El título', max: 100, required: true });
      if (body.descripcion !== undefined) fields.descripcion = v.text(body.descripcion, { campo: 'descripcion', label: 'La descripción', max: 300 });
      if (body.idCategoria !== undefined) { await categoriaActiva(body.idCategoria); fields.id_categoria = Number(body.idCategoria); }
      if (body.orden !== undefined) fields.orden = v.integer(body.orden, { campo: 'orden', label: 'El orden', min: 0, max: 100000 });
      const visible = body.visible !== undefined ? v.bool(body.visible) : f.visible;
      let destacada = body.destacada !== undefined ? v.bool(body.destacada) : f.destacada;
      if (!visible) destacada = false; // al ocultar una foto deja de ser destacada
      if (destacada && !f.destacada) await validarDestacadas(destacada, visible, f.id_foto_portafolio);
      fields.visible = visible; fields.destacada = destacada;
      await repos.portafolio.update(f.id_foto_portafolio, fields);
      return publico(await repos.portafolio.byId(f.id_foto_portafolio));
    },

    async remove(id) {
      const f = await repos.portafolio.byId(v.positiveId(id));
      if (!f) throw notFound('Foto no encontrada.');
      await repos.portafolio.remove(f.id_foto_portafolio);
      await storage.remove('portafolio', f.ruta_archivo, f.ruta_miniatura);
      return { ok: true };
    },
  };
}

module.exports = { createPortafolioService };
