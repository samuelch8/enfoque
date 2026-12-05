// Controlador de SQL Server (paquete "mssql").
const sql = require('mssql');
const { ident } = require('./index');

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

// Convierte cada valor de JavaScript al tipo de SQL Server correcto.
function bind(request, params) {
  for (const [name, v] of Object.entries(params || {})) {
    if (v === undefined || v === null) request.input(name, sql.NVarChar, null);
    else if (typeof v === 'boolean') request.input(name, sql.Bit, v);
    else if (typeof v === 'string' && ISO_DATETIME.test(v)) request.input(name, sql.DateTime2, new Date(v + 'Z'));
    else if (typeof v === 'string') request.input(name, sql.NVarChar, v);
    else if (typeof v === 'number' && Number.isInteger(v)) request.input(name, sql.Int, v);
    else if (typeof v === 'number') request.input(name, sql.Decimal(12, 2), v);
    else request.input(name, v);
  }
}

// Las fechas vuelven como texto 'AAAA-MM-DDTHH:mm:ss' (igual que en el resto de la app).
function normalizeRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? v.toISOString().slice(0, 19) : v;
  return out;
}

function makeApi(newRequest) {
  const api = {
    async query(text, params = {}) {
      const request = newRequest();
      bind(request, params);
      const result = await request.query(text);
      return (result.recordset || []).map(normalizeRow);
    },
    async get(text, params = {}) {
      const rows = await api.query(text, params);
      return rows[0] || null;
    },
    async run(text, params = {}) {
      const request = newRequest();
      bind(request, params);
      const result = await request.query(text);
      return { changes: (result.rowsAffected || []).reduce((a, b) => a + b, 0) };
    },
    async insert(table, row, idColumn) {
      const cols = Object.keys(row);
      const text = `INSERT INTO ${ident(table)} (${cols.map(ident).join(', ')}) OUTPUT INSERTED.${ident(idColumn)} AS id VALUES (${cols.map((c) => '@' + c).join(', ')})`;
      const rows = await api.query(text, row);
      return rows[0].id;
    },
    async update(table, idColumn, id, fields) {
      const cols = Object.keys(fields);
      if (cols.length === 0) return;
      const sets = cols.map((c) => `${ident(c)} = @${c}`).join(', ');
      await api.run(`UPDATE ${ident(table)} SET ${sets} WHERE ${ident(idColumn)} = @__id`, { ...fields, __id: id });
    },
  };
  return api;
}

async function create(config) {
  const c = config.db;
  const pool = new sql.ConnectionPool({
    server: c.server,
    port: c.instance ? undefined : c.port,
    database: c.database,
    user: c.user,
    password: c.password,
    connectionTimeout: 15000,
    requestTimeout: 30000,
    options: {
      encrypt: c.encrypt,
      trustServerCertificate: true,
      instanceName: c.instance || undefined,
      enableArithAbort: true,
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  });
  await pool.connect();

  const api = makeApi(() => pool.request());

  // Transacción: si algo falla dentro de fn, se deshace todo.
  api.transaction = async (fn) => {
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const txApi = makeApi(() => new sql.Request(tx));
      txApi.transaction = (f) => f(txApi); // dentro de una transacción, reutiliza la misma
      const out = await fn(txApi);
      await tx.commit();
      return out;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ya estaba deshecha */ }
      throw err;
    }
  };

  // Ejecuta un script con varios lotes separados por líneas "GO".
  api.exec = async (script) => {
    const batches = script.split(/^\s*GO\s*$/gim).map((b) => b.trim()).filter(Boolean);
    for (const batch of batches) await pool.request().batch(batch);
  };

  api.close = () => pool.close();
  api.driver = 'mssql';
  api.pool = pool;
  return api;
}

module.exports = { create };
