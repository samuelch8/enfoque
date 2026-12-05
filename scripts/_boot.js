// Prepara lo mismo que el servidor (config, base de datos, servicios) para los scripts de mantenimiento.
const { loadConfig } = require('../src/config');
const { createDb } = require('../src/db');
const { createStorage } = require('../src/storage');
const { createServices } = require('../src/services');
const { createClock } = require('../src/util/time');
const { createHasher, createTokens } = require('../src/util/security');

async function boot(overrides = {}) {
  const config = loadConfig();
  Object.assign(config.db, overrides);
  const db = await createDb(config);
  const storage = createStorage(config);
  await storage.ensureDirs();
  const hasher = createHasher(10);
  const services = createServices({
    db, config, storage, clock: createClock(config.tz), hasher, tokens: createTokens(config.jwtSecret, config.sessionHours),
  });
  return { config, db, storage, services, hasher };
}

module.exports = { boot };
