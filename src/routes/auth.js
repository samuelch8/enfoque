// Rutas de autenticación: iniciar y cerrar sesión, ver quién soy, cambiar contraseña.
const express = require('express');
const rateLimit = require('express-rate-limit');
const { wrap, cookieOptions, requireAuth } = require('../middleware');

module.exports = function authRoutes({ services, config }) {
  const r = express.Router();

  // Límite por IP además del bloqueo por cuenta: frena ataques de fuerza bruta (RNF de seguridad)
  const limitLogin = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Demasiados intentos desde esta conexión. Espera unos minutos.' },
  });

  r.post('/login', limitLogin, wrap(async (req, res) => {
    const { token, user } = await services.auth.login(req.body);
    res.cookie(config.cookieName, token, cookieOptions(config));
    res.json({ user });
  }));

  r.post('/logout', (req, res) => {
    res.clearCookie(config.cookieName, { ...cookieOptions(config), maxAge: undefined });
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => {
    res.json({ user: req.auth ? req.auth.user : null });
  });

  r.post('/password', requireAuth, wrap(async (req, res) => {
    await services.auth.changePassword(req.auth.usuario, req.body);
    res.json({ ok: true });
  }));

  return r;
};
