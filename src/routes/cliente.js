// Rutas del área de cliente. El cliente SOLO puede ver lo suyo: cada servicio recibe req.idCliente
// (que sale de la sesión, nunca de lo que escribe el usuario) y responde 403 si el dato es de otra persona.
const express = require('express');
const archiver = require('archiver');
const { wrap } = require('../middleware');

module.exports = function clienteRoutes({ services }) {
  const r = express.Router();

  r.get('/sesiones', wrap(async (req, res) => res.json(await services.sesiones.listDeCliente(req.idCliente))));
  r.get('/sesiones/:id', wrap(async (req, res) => res.json(await services.sesiones.getDeCliente(req.idCliente, req.params.id))));
  r.get('/sesiones/:id/pagos', wrap(async (req, res) => res.json(await services.pagos.listDeCliente(req.idCliente, req.params.id))));
  r.get('/sesiones/:id/fotos', wrap(async (req, res) => res.json(await services.fotosSesion.listDeCliente(req.idCliente, req.params.id))));

  r.get('/fotos/:id/miniatura', wrap(async (req, res) => {
    const f = await services.fotosSesion.paraCliente(req.idCliente, req.params.id, 'miniatura');
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(f.ruta, { dotfiles: "allow" });
  }));
  r.get('/fotos/:id/archivo', wrap(async (req, res) => {
    const f = await services.fotosSesion.paraCliente(req.idCliente, req.params.id, 'archivo');
    res.set('Cache-Control', 'private, no-store');
    if (req.query.descargar === '1') return res.download(f.ruta, f.nombreDescarga);
    res.sendFile(f.ruta, { dotfiles: "allow" });
  }));

  // Descarga de todas las fotos de una sesión en un ZIP
  r.get('/sesiones/:id/zip', wrap(async (req, res) => {
    const fotos = await services.fotosSesion.todasDeCliente(req.idCliente, req.params.id);
    res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="sesion-${Number(req.params.id)}.zip"`, 'Cache-Control': 'private, no-store' });
    const zip = archiver('zip', { zlib: { level: 1 } }); // las fotos ya están comprimidas
    zip.on('error', (e) => { console.error('[zip]', e); res.destroy(e); });
    zip.pipe(res);
    const usados = new Set();
    for (const f of fotos) {
      let nombre = f.nombre, n = 1;
      while (usados.has(nombre)) nombre = `${n++}-${f.nombre}`;
      usados.add(nombre);
      zip.file(f.ruta, { name: nombre });
    }
    await zip.finalize();
  }));

  return r;
};
