// Configuración central: lee las variables de entorno (archivo .env) una sola vez.
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');

function bool(v, def = false) {
  if (v === undefined || v === '') return def;
  return ['1', 'true', 'si', 'sí', 'yes'].includes(String(v).toLowerCase());
}

function loadConfig(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.startsWith('cambia-esto')) {
    if (isProd) throw new Error('Falta JWT_SECRET en el archivo .env (obligatorio en producción).');
    // En desarrollo se genera uno temporal: las sesiones se cierran al reiniciar el servidor.
    jwtSecret = crypto.randomBytes(48).toString('hex');
    console.warn('[aviso] JWT_SECRET no está configurado: se usa uno temporal.');
  }
  return {
    root: ROOT,
    isProd,
    port: Number(env.PORT) || 3000,
    tz: env.APP_TZ || 'America/Costa_Rica',
    jwtSecret,
    cookieName: 'enfoque_token',
    sessionHours: 2,
    dbDriver: env.DB_DRIVER || 'mssql',
    db: {
      server: env.DB_SERVER || 'localhost',
      instance: env.DB_INSTANCE || '',
      port: env.DB_PORT ? Number(env.DB_PORT) : undefined,
      database: env.DB_NAME || 'EnfoqueDB',
      user: env.DB_USER || '',
      password: env.DB_PASSWORD || '',
      encrypt: bool(env.DB_ENCRYPT, false),
      file: env.SQLITE_FILE || ':memory:',
    },
    storage: {
      portafolio: path.join(ROOT, 'storage', 'portafolio'),
      sesiones: path.join(ROOT, 'storage', 'sesiones'),
    },
    admin: {
      email: env.ADMIN_EMAIL || 'felix@felixhernandez.com',
      password: env.ADMIN_PASSWORD || 'Cambiame123',
    },
    contacto: {
      whatsapp: env.WHATSAPP_URL || 'https://wa.link/h2q630',
      instagram: env.INSTAGRAM_URL || 'https://www.instagram.com/felohernandez_fotografia',
    },
    limits: { fotoBytes: 10 * 1024 * 1024, lote: 30, destacadas: 6, paginaPortafolio: 12 },
  };
}

module.exports = { loadConfig };
