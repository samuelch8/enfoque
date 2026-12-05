// Categorías de fotografía (Retrato, Boudoir, Fotografía conceptual, Proyectos...)
const v = require('../util/validators');
const { notFound, conflict } = require('../util/errors');

function createCategoriasService({ repos }) {
  const publico = (c) => ({ id: c.id_categoria, nombre: c.nombre, descripcion: c.descripcion, activa: c.activa });

  function datos(body) {
    return {
      nombre: v.text(body.nombre, { campo: 'nombre', label: 'El nombre', max: 50, required: true }),
      descripcion: v.text(body.descripcion, { campo: 'descripcion', label: 'La descripción', max: 200 }),
    };
  }

  return {
    async list({ soloActivas = false } = {}) {
      return (await repos.categorias.list({ soloActivas })).map(publico);
    },
    async create(body) {
      const d = datos(body || {});
      if (await repos.categorias.byNombre(d.nombre)) throw conflict('Ya existe una categoría con ese nombre.', 'nombre');
      const id = await repos.categorias.create({ ...d, activa: true });
      return publico(await repos.categorias.byId(id));
    },
    async update(id, body) {
      const c = await repos.categorias.byId(v.positiveId(id));
      if (!c) throw notFound('Categoría no encontrada.');
      const d = datos(body || {});
      const otra = await repos.categorias.byNombre(d.nombre);
      if (otra && otra.id_categoria !== c.id_categoria) throw conflict('Ya existe una categoría con ese nombre.', 'nombre');
      const fields = { ...d };
      if (body.activa !== undefined) fields.activa = v.bool(body.activa);
      await repos.categorias.update(c.id_categoria, fields);
      return publico(await repos.categorias.byId(c.id_categoria));
    },
  };
}

module.exports = { createCategoriasService };
