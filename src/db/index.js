// Elige el controlador de base de datos. Producción: SQL Server ("mssql").
// "sqlite" existe solo para las pruebas automáticas.
//
// Todos los controladores ofrecen la misma interfaz:
//   query(sql, params)      -> lista de filas
//   get(sql, params)        -> una fila o null
//   run(sql, params)        -> { changes }
//   insert(tabla, fila, pk) -> id nuevo
//   update(tabla, pk, id, campos)
//   transaction(fn)         -> ejecuta fn(db) y confirma, o deshace todo si hay error
//   exec(script)            -> ejecuta un script SQL completo (para crear tablas)
//   close()
// Las consultas usan parámetros con nombre (@nombre): nunca se concatenan valores en el SQL (RNF-05).
async function createDb(config) {
  if (config.dbDriver === 'sqlite') return require('./sqlite').create(config);
  return require('./mssql').create(config);
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
function ident(name) {
  if (!IDENT.test(name)) throw new Error(`Nombre de columna o tabla no válido: ${name}`);
  return name;
}

module.exports = { createDb, ident };
