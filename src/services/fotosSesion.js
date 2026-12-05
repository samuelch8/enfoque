// Fotos privadas de cada sesión. El administrador las sube; el cliente solo ve y descarga las suyas.
const v = require('../util/validators');
const { badRequest, notFound, conflict, forbidden } = require('../util/errors');

function createFotosSesionService({ repos, storage, config }) {
  const publico = (f) => ({
    id: f.id_foto_sesion, idSesion: f.id_sesion, nombre: f.nombre_original, tamano: f.tamano_bytes, fecha: String(f.fecha_subida).slice(0, 19),
  });

  async function sesionValida(idSesion) {
    const s = await repos.sesiones.raw(v.positiveId(idSesion));
    if (!s) throw notFound('Sesión no encontrada.');
    return s;
  }

  return {
    async list(idSesion) {
      const s = await sesionValida(idSesion);
      return (await repos.fotosSesion.bySesion(s.id_sesion)).map(publico);
    },

    // files: [{ originalname, buffer, size }]. Cada archivo se valida; si alguno falla se informa cuál y por qué.
    async upload(idSesion, files) {
      const s = await sesionValida(idSesion);
      // RN-07: solo se suben fotos de entrega a sesiones realizadas
      if (s.estado !== 'Realizada') throw conflict('Solo se pueden subir fotos a sesiones realizadas.');
      if (!files || files.length === 0) throw badRequest('Selecciona al menos una foto.', 'archivo');
      if (files.length > config.limits.lote) throw badRequest(`Máximo ${config.limits.lote} fotos por envío.`, 'archivo');

      const subidas = [], rechazadas = [];
      for (const f of files) {
        try {
          if (f.size > config.limits.fotoBytes) throw badRequest(`Supera el máximo de ${config.limits.fotoBytes / 1024 / 1024} MB.`);
          const g = await storage.saveSession(s.id_sesion, f.buffer);
          const id = await repos.fotosSesion.create({
            id_sesion: s.id_sesion,
            nombre_original: String(f.originalname || 'foto').replace(/[^\w.\- áéíóúÁÉÍÓÚñÑ()]/g, '_').slice(0, 150),
            ruta_archivo: g.ruta_archivo, ruta_miniatura: g.ruta_miniatura, tamano_bytes: g.tamano_bytes,
          });
          subidas.push(publico(await repos.fotosSesion.byId(id)));
        } catch (e) {
          rechazadas.push({ archivo: String(f.originalname || ''), motivo: e.message });
        }
      }
      return { subidas, rechazadas };
    },

    async remove(idFoto) {
      const f = await repos.fotosSesion.byId(v.positiveId(idFoto));
      if (!f) throw notFound('Foto no encontrada.');
      await repos.fotosSesion.remove(f.id_foto_sesion);
      await storage.remove('sesiones', f.ruta_archivo, f.ruta_miniatura);
      return { ok: true };
    },

    // Devuelve la foto SOLO si pertenece al cliente (403 si es de otro: regla de propiedad)
    async paraCliente(idCliente, idFoto, variante = 'archivo') {
      const f = await repos.fotosSesion.byId(v.positiveId(idFoto));
      if (!f) throw notFound('Foto no encontrada.');
      const s = await repos.sesiones.raw(f.id_sesion);
      if (!s || s.id_cliente !== idCliente) throw forbidden('No tienes permiso para ver esa foto.');
      return this.archivo(f, variante);
    },
    async paraAdmin(idFoto, variante = 'archivo') {
      const f = await repos.fotosSesion.byId(v.positiveId(idFoto));
      if (!f) throw notFound('Foto no encontrada.');
      return this.archivo(f, variante);
    },
    archivo(f, variante) {
      const nombre = variante === 'miniatura' ? f.ruta_miniatura : f.ruta_archivo;
      return { ruta: storage.sessionPath(nombre), nombreDescarga: f.nombre_original, miniatura: variante === 'miniatura' };
    },

    // Lista de fotos de una sesión del cliente (con comprobación de propiedad)
    async listDeCliente(idCliente, idSesion) {
      const s = await sesionValida(idSesion);
      if (s.id_cliente !== idCliente) throw forbidden('No tienes permiso para ver esas fotos.');
      return (await repos.fotosSesion.bySesion(s.id_sesion)).map(publico);
    },
    // Para armar el ZIP de descarga del cliente
    async todasDeCliente(idCliente, idSesion) {
      const s = await sesionValida(idSesion);
      if (s.id_cliente !== idCliente) throw forbidden('No tienes permiso para descargar esas fotos.');
      const fotos = await repos.fotosSesion.bySesion(s.id_sesion);
      if (fotos.length === 0) throw notFound('Esta sesión todavía no tiene fotos.');
      return fotos.map((f) => ({ ruta: storage.sessionPath(f.ruta_archivo), nombre: f.nombre_original, id: f.id_foto_sesion }));
    },
  };
}

module.exports = { createFotosSesionService };
