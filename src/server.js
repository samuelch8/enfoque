// Punto de entrada: "npm start" ejecuta este archivo.
const { loadConfig } = require('./config');
const { createDb } = require('./db');
const { createStorage } = require('./storage');
const { createServices } = require('./services');
const { createApp } = require('./app');
const { createClock } = require('./util/time');
const { createHasher, createTokens } = require('./util/security');

async function main() {
  const config = loadConfig();
  console.log(`Conectando a SQL Server (${config.db.server}${config.db.instance ? '\\' + config.db.instance : ':' + (config.db.port || 1433)}, base ${config.db.database})...`);
  let db;
  try {
    db = await createDb(config);
  } catch (e) {
    console.error('\nNo se pudo conectar a la base de datos:', e.message);
    console.error('Revisa: 1) que SQL Server esté en ejecución, 2) los datos DB_* del archivo .env,');
    console.error('3) que TCP/IP esté habilitado en SQL Server Configuration Manager, 4) que ya corriste "npm run setup-db".');
    process.exit(1);
  }
  const storage = createStorage(config);
  await storage.ensureDirs();
  const services = createServices({
    db, config, storage, clock: createClock(config.tz), hasher: createHasher(10), tokens: createTokens(config.jwtSecret, config.sessionHours),
  });
  const app = createApp({ services, config });
  const server = app.listen(config.port, () => {
    console.log(`\nFelix Hernández Fotografía listo en http://localhost:${config.port}`);
    console.log('Presiona Ctrl+C para detener el servidor.');
  });
  const stop = async () => { server.close(); await db.close().catch(() => {}); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e) => { console.error(e); process.exit(1); });
