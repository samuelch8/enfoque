// Ayudantes para las pruebas: base de datos SQLite en memoria con el MISMO modelo de tablas,
// reloj controlable y piezas de seguridad simplificadas (las pruebas no necesitan bcrypt real).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { loadConfig } = require('../src/config');
const { createDb } = require('../src/db');
const { createServices } = require('../src/services');
const { createStorage } = require('../src/storage');

function fakeHasher() {
  const h = (p) => 'h$' + crypto.createHash('sha256').update(p).digest('hex');
  return { hash: async (p) => h(p), compare: async (p, hash) => h(p) === hash, dummyHash: async () => h('x') };
}

function fakeTokens() {
  const secret = 'prueba';
  return {
    sign: (payload) => {
      const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
      return body + '.' + crypto.createHmac('sha256', secret).update(body).digest('base64url');
    },
    verify: (t) => {
      const [body, sig] = String(t).split('.');
      if (!body || sig !== crypto.createHmac('sha256', secret).update(body).digest('base64url')) return null;
      return JSON.parse(Buffer.from(body, 'base64url').toString());
    },
  };
}

// Reloj que se puede mover: clock.set('2026-12-03T10:00:00')
function fakeClock(start = '2026-12-03T10:00:00') {
  let now = start;
  return {
    nowIso: () => now,
    today: () => now.slice(0, 10),
    set(v) { now = v; },
  };
}

async function setup() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'enfoque-test-'));
  const config = loadConfig({ NODE_ENV: 'test', DB_DRIVER: 'sqlite', JWT_SECRET: 'x'.repeat(40) });
  config.dbDriver = 'sqlite';
  config.storage = { portafolio: path.join(tmp, 'portafolio'), sesiones: path.join(tmp, 'sesiones') };
  const db = await createDb(config);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sqlite.sql'), 'utf8'));
  const clock = fakeClock();
  const hasher = fakeHasher();
  const tokens = fakeTokens();
  const storage = createStorage(config);
  const svc = createServices({ db, config, clock, hasher, tokens, storage });

  // Datos base
  const adminId = await svc.repos.usuarios.create({
    email: 'felix@test.com', password_hash: await hasher.hash('Admin12345'), rol: 'Administrador',
    activo: true, debe_cambiar_password: false, intentos_fallidos: 0,
  });
  const cat = await svc.categorias.create({ nombre: 'Retrato' });
  const cat2 = await svc.categorias.create({ nombre: 'Boudoir' });
  const { cliente, passwordTemporal } = await svc.clientes.create({
    nombre: 'Ana', apellidos: 'Mora Solano', email: 'ana@test.com', telefono: '8888-7777',
  });
  const { cliente: cliente2 } = await svc.clientes.create({ nombre: 'Luis', apellidos: 'Rojas Vega', email: 'luis@test.com' });

  return {
    db, svc, clock, hasher, tokens, storage, config, tmp, adminId, cat, cat2, cliente, cliente2, passwordTemporal,
    cleanup: async () => { await db.close(); fs.rmSync(tmp, { recursive: true, force: true }); },
  };
}

// Imagen de prueba real (PNG/JPEG) generada con sharp
async function imagen(formato = 'png', w = 800, h = 600) {
  const sharp = require('sharp');
  const img = sharp({ create: { width: w, height: h, channels: 3, background: { r: 90, g: 120, b: 160 } } });
  return formato === 'jpeg' ? img.jpeg().toBuffer() : img.png().toBuffer();
}

// Crea una sesión programada válida (en el futuro respecto al reloj de prueba)
function datosSesion(t, extra = {}) {
  return {
    idCliente: t.cliente.id, idCategoria: t.cat.id, inicio: '2026-12-10T10:00', duracionMin: 60,
    lugar: 'Estudio', precioTotal: 100000, ...extra,
  };
}

async function rejects(promise, status, textoOpcional) {
  const assert = require('node:assert/strict');
  try { await promise; } catch (e) {
    assert.equal(e.status, status, `Se esperaba código ${status} y llegó ${e.status}: ${e.message}`);
    if (textoOpcional) assert.match(e.message, textoOpcional);
    return e;
  }
  assert.fail(`Se esperaba un error ${status} pero la operación terminó bien`);
}

module.exports = { setup, imagen, datosSesion, rejects, fakeClock };
