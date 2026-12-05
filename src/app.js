// Construye la aplicación Express: seguridad, rutas y archivos estáticos.
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mw = require('./middleware');

function createApp({ services, config }) {
  const app = express();
  app.disable('x-powered-by');          // no anunciar que usamos Express
  if (process.env.TRUST_PROXY) app.set('trust proxy', 1); // solo si hay un proxy inverso delante (hosting)

  // Cabeceras de seguridad (helmet). La política CSP solo deja cargar scripts propios: frena inyección de código.
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:', 'blob:'],
        'connect-src': ["'self'"],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));

  // ----- API -----
  const api = express.Router();
  api.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Espera unos minutos.' } }));
  api.use(express.json({ limit: '100kb' }));
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use(mw.sameOriginOnly);
  api.use(mw.loadSession(services, config));

  api.use('/', require('./routes/public')({ services, config }));
  api.use('/auth', require('./routes/auth')({ services, config }));
  api.use('/admin', mw.requireAdmin, mw.blockUntilPasswordChanged, require('./routes/admin')({ services, config }));
  api.use('/cliente', mw.requireAuth, mw.blockUntilPasswordChanged, mw.requireClient(services), require('./routes/cliente')({ services }));
  api.use(mw.notFoundApi);
  app.use('/api', api);

  // ----- Archivos públicos -----
  // Solo el portafolio (fotos públicas). Las fotos de sesiones NO están aquí.
  app.use('/media/portafolio', express.static(config.storage.portafolio, {
    maxAge: '7d', immutable: true, index: false, dotfiles: 'allow',
    setHeaders: (res) => res.set('Content-Disposition', 'inline'),
  }));
  app.use(express.static(path.join(config.root, 'public'), { maxAge: config.isProd ? '1h' : 0, index: 'index.html', dotfiles: 'ignore' }));

  app.use(mw.errorHandler(config));
  return app;
}

module.exports = { createApp };
