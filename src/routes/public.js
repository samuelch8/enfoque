// Rutas públicas: cualquiera puede verlas, sin iniciar sesión (nivel "Visitante").
const express = require('express');
const { wrap } = require('../middleware');

module.exports = function publicRoutes({ services, config }) {
  const r = express.Router();

  // Datos que necesita la página de inicio: contacto y categorías visibles
  r.get('/config', wrap(async (req, res) => {
    res.json({
      contacto: config.contacto,
      categorias: await services.categorias.list({ soloActivas: true }),
    });
  }));

  r.get('/portafolio', wrap(async (req, res) => {
    res.json(await services.portafolio.listPublico(req.query));
  }));

  r.get('/portafolio/destacadas', wrap(async (req, res) => {
    res.json(await services.portafolio.destacadas());
  }));

  return r;
};
