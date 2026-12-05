// Rutas del administrador (Félix). TODAS exigen sesión de Administrador (se aplica en app.js).
const express = require('express');
const multer = require('multer');
const { wrap } = require('../middleware');

module.exports = function adminRoutes({ services, config }) {
  const r = express.Router();
  // Las fotos llegan a memoria (no se escriben en disco hasta validarlas)
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.limits.fotoBytes, files: config.limits.lote, fields: 20 },
  });

  // ----- Panel -----
  r.get('/panel', wrap(async (req, res) => res.json(await services.panel.resumen(req.query.mes))));

  // ----- Clientes -----
  r.get('/clientes', wrap(async (req, res) => res.json(await services.clientes.list(req.query.buscar))));
  r.post('/clientes', wrap(async (req, res) => res.status(201).json(await services.clientes.create(req.body))));
  r.get('/clientes/:id', wrap(async (req, res) => res.json(await services.clientes.get(req.params.id))));
  r.put('/clientes/:id', wrap(async (req, res) => res.json(await services.clientes.update(req.params.id, req.body))));
  r.patch('/clientes/:id/activo', wrap(async (req, res) =>
    res.json(await services.clientes.setActivo(req.params.id, req.body && req.body.activo))));
  r.post('/clientes/:id/restablecer', wrap(async (req, res) => res.json(await services.clientes.resetPassword(req.params.id))));

  // ----- Categorías -----
  r.get('/categorias', wrap(async (req, res) => res.json(await services.categorias.list())));
  r.post('/categorias', wrap(async (req, res) => res.status(201).json(await services.categorias.create(req.body))));
  r.put('/categorias/:id', wrap(async (req, res) => res.json(await services.categorias.update(req.params.id, req.body))));

  // ----- Sesiones -----
  r.get('/sesiones', wrap(async (req, res) => res.json(await services.sesiones.list(req.query))));
  r.post('/sesiones', wrap(async (req, res) => res.status(201).json(await services.sesiones.create(req.body))));
  r.get('/sesiones/:id', wrap(async (req, res) => res.json(await services.sesiones.get(req.params.id))));
  r.put('/sesiones/:id', wrap(async (req, res) => res.json(await services.sesiones.update(req.params.id, req.body))));
  r.patch('/sesiones/:id/estado', wrap(async (req, res) =>
    res.json(await services.sesiones.cambiarEstado(req.params.id, req.body && req.body.estado))));

  // ----- Pagos -----
  r.get('/sesiones/:id/pagos', wrap(async (req, res) => res.json(await services.pagos.list(req.params.id))));
  r.post('/sesiones/:id/pagos', wrap(async (req, res) => res.status(201).json(await services.pagos.create(req.params.id, req.body))));

  // ----- Fotos de sesión (privadas) -----
  r.get('/sesiones/:id/fotos', wrap(async (req, res) => res.json(await services.fotosSesion.list(req.params.id))));
  r.post('/sesiones/:id/fotos', upload.array('fotos', config.limits.lote), wrap(async (req, res) =>
    res.status(201).json(await services.fotosSesion.upload(req.params.id, req.files))));
  r.delete('/fotos/:id', wrap(async (req, res) => res.json(await services.fotosSesion.remove(req.params.id))));
  r.get('/fotos/:id/miniatura', wrap(async (req, res) => {
    const f = await services.fotosSesion.paraAdmin(req.params.id, 'miniatura');
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(f.ruta, { dotfiles: "allow" });
  }));
  r.get('/fotos/:id/archivo', wrap(async (req, res) => {
    const f = await services.fotosSesion.paraAdmin(req.params.id, 'archivo');
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(f.ruta, { dotfiles: "allow" });
  }));

  // ----- Portafolio público (administración) -----
  r.get('/portafolio', wrap(async (req, res) => res.json(await services.portafolio.listAdmin(req.query))));
  r.post('/portafolio', upload.single('foto'), wrap(async (req, res) => {
    const b = req.body || {};
    if (!req.file) return res.status(400).json({ error: 'Selecciona una foto.', campo: 'foto' });
    res.status(201).json(await services.portafolio.create({
      idCategoria: b.idCategoria, titulo: b.titulo, descripcion: b.descripcion,
      destacada: b.destacada, visible: b.visible === undefined ? true : b.visible, buffer: req.file.buffer,
    }));
  }));
  r.patch('/portafolio/:id', wrap(async (req, res) => res.json(await services.portafolio.update(req.params.id, req.body))));
  r.delete('/portafolio/:id', wrap(async (req, res) => res.json(await services.portafolio.remove(req.params.id))));

  return r;
};
