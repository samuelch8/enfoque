// "npm run setup-db": crea la base de datos (si no existe) y todas las tablas.
// Se puede ejecutar varias veces sin borrar datos.
const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('../src/config');
const { createDb } = require('../src/db');

async function main() {
  const config = loadConfig();
  const nombre = config.db.database;
  if (!/^[A-Za-z0-9_]+$/.test(nombre)) throw new Error('DB_NAME solo puede tener letras, números y guion bajo.');

  console.log(`1) Conectando a SQL Server (${config.db.server}${config.db.instance ? '\\' + config.db.instance : ''})...`);
  const master = await createDb({ ...config, db: { ...config.db, database: 'master' } });
  await master.exec(`IF DB_ID(N'${nombre}') IS NULL CREATE DATABASE [${nombre}];`);
  await master.close();
  console.log(`2) Base de datos "${nombre}" lista.`);

  const db = await createDb(config);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8'));
  await db.close();
  console.log('3) Tablas y vista creadas.\n\nListo. Siguiente paso: npm run seed');
}

main().catch((e) => {
  console.error('\nError:', e.message);
  console.error('Pistas: ¿SQL Server está encendido? ¿DB_USER y DB_PASSWORD son correctos? ¿TCP/IP habilitado? ¿DB_INSTANCE bien escrito?');
  process.exit(1);
});
