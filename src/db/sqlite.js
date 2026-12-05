// Controlador SQLite: SOLO para pruebas automáticas (usa el módulo integrado de Node, sin instalar nada).
const { DatabaseSync } = require('node:sqlite');
const { ident } = require('./index');

// Deja solo los parámetros que el SQL realmente usa, y adapta tipos que SQLite no acepta.
function prepare(text, params) {
  const used = new Set([...text.matchAll(/@([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]));
  const out = {};
  for (const name of used) {
    let v = params ? params[name] : undefined;
    if (v === undefined) v = null;
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (v instanceof Date) v = v.toISOString().slice(0, 19);
    out[name] = v;
  }
  return out;
}

function create(config) {
  const db = new DatabaseSync(config.db.file || ':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  let inTx = false;

  const api = {
    async query(text, params = {}) {
      return db.prepare(text).all(prepare(text, params)).map((r) => ({ ...r }));
    },
    async get(text, params = {}) {
      const r = db.prepare(text).get(prepare(text, params));
      return r ? { ...r } : null;
    },
    async run(text, params = {}) {
      const r = db.prepare(text).run(prepare(text, params));
      return { changes: Number(r.changes) };
    },
    async insert(table, row, idColumn) {
      ident(idColumn);
      const cols = Object.keys(row);
      const text = `INSERT INTO ${ident(table)} (${cols.map(ident).join(', ')}) VALUES (${cols.map((c) => '@' + c).join(', ')})`;
      const r = db.prepare(text).run(prepare(text, row));
      return Number(r.lastInsertRowid);
    },
    async update(table, idColumn, id, fields) {
      const cols = Object.keys(fields);
      if (cols.length === 0) return;
      const sets = cols.map((c) => `${ident(c)} = @${c}`).join(', ');
      await api.run(`UPDATE ${ident(table)} SET ${sets} WHERE ${ident(idColumn)} = @__id`, { ...fields, __id: id });
    },
    async transaction(fn) {
      if (inTx) return fn(api);
      db.exec('BEGIN');
      inTx = true;
      try {
        const out = await fn(api);
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      } finally {
        inTx = false;
      }
    },
    async exec(script) { db.exec(script); },
    async close() { db.close(); },
    driver: 'sqlite',
  };
  return api;
}

module.exports = { create };
