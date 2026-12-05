// Middleware de seguridad y de acceso. Cada función hace UNA cosa y se puede leer de arriba abajo.
const { HttpError, unauthorized, forbidden, translateDbError } = require('./util/errors');

// Envuelve una función async para que sus errores lleguen al manejador de errores de Express
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Lee la cookie de sesión sin librerías extra
function readCookie(req, name) {
  const h = req.headers.cookie;
  if (!h) return null;
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

function cookieOptions(config) {
  return {
    httpOnly: true,                 // JavaScript del navegador NO puede leer la cookie (protege contra XSS)
    sameSite: 'strict',             // el navegador no la envía desde otros sitios (protege contra CSRF)
    secure: config.isProd,          // en producción solo viaja por HTTPS
    maxAge: config.sessionHours * 3600 * 1000,
    path: '/',
  };
}

// Defensa extra contra CSRF: en peticiones que modifican datos, si el navegador manda "Origin", debe ser nuestro mismo sitio
function sameOriginOnly(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* origen ilegible */ }
    if (host !== req.headers.host) return next(forbidden('Origen no permitido.'));
  }
  next();
}

// Identifica al usuario a partir de la cookie. Si no hay sesión válida, req.auth queda en null.
function loadSession(services, config) {
  return wrap(async (req, res, next) => {
    req.auth = null;
    const token = readCookie(req, config.cookieName);
    if (token) req.auth = await services.auth.sessionFromToken(token);
    next();
  });
}

function requireAuth(req, res, next) {
  if (!req.auth) return next(unauthorized());
  next();
}

// Si la contraseña es temporal, solo se permite cambiarla (RN: contraseña temporal obliga a cambiar)
function blockUntilPasswordChanged(req, res, next) {
  if (req.auth && req.auth.user.debeCambiarPassword) {
    const e = new HttpError(403, 'Debes cambiar tu contraseña temporal antes de continuar.');
    e.codigo = 'CAMBIAR_PASSWORD';
    return next(e);
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.auth) return next(unauthorized());
  if (req.auth.usuario.rol !== 'Administrador') return next(forbidden());
  next();
}

// Para el área de cliente: además de ser Cliente, carga SU id de cliente (se usa para todas las comprobaciones de propiedad)
function requireClient(services) {
  return wrap(async (req, res, next) => {
    if (!req.auth) throw unauthorized();
    if (req.auth.usuario.rol !== 'Cliente') throw forbidden();
    const c = await services.repos.clientes.byUsuario(req.auth.usuario.id_usuario);
    if (!c) throw forbidden();
    req.idCliente = c.id_cliente;
    next();
  });
}

function notFoundApi(req, res, next) {
  next(new HttpError(404, 'Ruta no encontrada.'));
}

// Convierte cualquier error en una respuesta JSON limpia. Los errores internos NO muestran detalles al usuario.
function errorHandler(config) {
  return (err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (res.headersSent) return next(err);
    err = translateDbError(err);
    if (err && err.code === 'LIMIT_FILE_SIZE') err = new HttpError(400, 'Una de las fotos supera el máximo de 10 MB.');
    else if (err && (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE')) err = new HttpError(400, 'Demasiados archivos en un solo envío (máximo 30).');
    else if (err && err.type === 'entity.parse.failed') err = new HttpError(400, 'El formato de los datos enviados no es válido.');
    else if (err && err.type === 'entity.too.large') err = new HttpError(413, 'La petición es demasiado grande.');

    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, campo: err.campo || undefined, codigo: err.codigo || undefined });
    }
    console.error('[error interno]', err);
    res.status(500).json({ error: 'Ocurrió un error inesperado. Intenta de nuevo.' });
  };
}

module.exports = {
  wrap, readCookie, cookieOptions, sameOriginOnly, loadSession, requireAuth,
  blockUntilPasswordChanged, requireAdmin, requireClient, notFoundApi, errorHandler,
};
