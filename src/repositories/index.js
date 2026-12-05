// Repositorios: ÚNICA capa que escribe SQL. Los servicios nunca arman consultas; solo llaman estas funciones.
// Todas las consultas usan parámetros @nombre (nunca se pega texto del usuario dentro del SQL).

const bool = (v) => v === true || v === 1 || v === '1';

function mapUsuario(r) {
  if (!r) return null;
  return { ...r, activo: bool(r.activo), debe_cambiar_password: bool(r.debe_cambiar_password) };
}
function mapCategoria(r) { return r ? { ...r, activa: bool(r.activa) } : null; }
function mapFotoPortafolio(r) { return r ? { ...r, visible: bool(r.visible), destacada: bool(r.destacada) } : null; }
function mapPago(r) { return r ? { ...r, fecha_pago: String(r.fecha_pago).slice(0, 10) } : null; }

const SESION_SELECT = `
  SELECT s.id_sesion, s.id_cliente, s.id_categoria, s.fecha_hora_inicio, s.duracion_min, s.lugar, s.estado,
         s.precio_total, s.notas,
         c.nombre AS cliente_nombre, c.apellidos AS cliente_apellidos,
         k.nombre AS categoria_nombre,
         v.total_pagado, v.saldo, v.estado_pago,
         (SELECT COUNT(*) FROM FotoSesion f WHERE f.id_sesion = s.id_sesion) AS total_fotos
  FROM Sesion s
  JOIN Cliente c ON c.id_cliente = s.id_cliente
  JOIN Categoria k ON k.id_categoria = s.id_categoria
  JOIN vw_SesionPago v ON v.id_sesion = s.id_sesion`;

function createRepos(db) {
  return {
    usuarios: {
      byEmail: async (email) => mapUsuario(await db.get('SELECT * FROM Usuario WHERE email = @email', { email })),
      byId: async (id) => mapUsuario(await db.get('SELECT * FROM Usuario WHERE id_usuario = @id', { id })),
      create: (row) => db.insert('Usuario', row, 'id_usuario'),
      update: (id, fields) => db.update('Usuario', 'id_usuario', id, fields),
      countAdmins: async () => (await db.get("SELECT COUNT(*) AS n FROM Usuario WHERE rol = 'Administrador'")).n,
    },

    clientes: {
      list: async (search) => {
        const q = search ? `%${search}%` : null;
        const rows = await db.query(
          `SELECT c.id_cliente, c.id_usuario, c.nombre, c.apellidos, c.telefono, c.notas, c.fecha_registro,
                  u.email, u.activo, u.debe_cambiar_password, u.bloqueado_hasta,
                  (SELECT COUNT(*) FROM Sesion s WHERE s.id_cliente = c.id_cliente) AS total_sesiones
           FROM Cliente c JOIN Usuario u ON u.id_usuario = c.id_usuario
           WHERE (@q IS NULL OR c.nombre LIKE @q OR c.apellidos LIKE @q OR u.email LIKE @q OR c.telefono LIKE @q)
           ORDER BY c.apellidos, c.nombre`, { q });
        return rows.map((r) => ({ ...r, activo: bool(r.activo), debe_cambiar_password: bool(r.debe_cambiar_password) }));
      },
      byId: async (id) => {
        const r = await db.get(
          `SELECT c.*, u.email, u.activo, u.debe_cambiar_password
           FROM Cliente c JOIN Usuario u ON u.id_usuario = c.id_usuario WHERE c.id_cliente = @id`, { id });
        return r ? { ...r, activo: bool(r.activo), debe_cambiar_password: bool(r.debe_cambiar_password) } : null;
      },
      byUsuario: (idUsuario) => db.get('SELECT * FROM Cliente WHERE id_usuario = @idUsuario', { idUsuario }),
      create: (row) => db.insert('Cliente', row, 'id_cliente'),
      update: (id, fields) => db.update('Cliente', 'id_cliente', id, fields),
    },

    categorias: {
      list: async ({ soloActivas = false } = {}) =>
        (await db.query(`SELECT * FROM Categoria ${soloActivas ? 'WHERE activa = 1' : ''} ORDER BY nombre`)).map(mapCategoria),
      byId: async (id) => mapCategoria(await db.get('SELECT * FROM Categoria WHERE id_categoria = @id', { id })),
      byNombre: async (nombre) => mapCategoria(await db.get('SELECT * FROM Categoria WHERE nombre = @nombre', { nombre })),
      create: (row) => db.insert('Categoria', row, 'id_categoria'),
      update: (id, fields) => db.update('Categoria', 'id_categoria', id, fields),
    },

    sesiones: {
      list: ({ idCliente = null, estado = null, desde = null, hasta = null } = {}) =>
        db.query(
          `${SESION_SELECT}
           WHERE (@idCliente IS NULL OR s.id_cliente = @idCliente)
             AND (@estado IS NULL OR s.estado = @estado)
             AND (@desde IS NULL OR s.fecha_hora_inicio >= @desde)
             AND (@hasta IS NULL OR s.fecha_hora_inicio < @hasta)
           ORDER BY s.fecha_hora_inicio DESC`, { idCliente, estado, desde, hasta }),
      byId: (id) => db.get(`${SESION_SELECT} WHERE s.id_sesion = @id`, { id }),
      raw: (id) => db.get('SELECT * FROM Sesion WHERE id_sesion = @id', { id }),
      // Sesiones "Programadas" que podrían chocar con el rango (el cruce exacto se calcula en el servicio)
      programadasEntre: (desde, hasta, excluirId = null) =>
        db.query(
          `SELECT id_sesion, fecha_hora_inicio, duracion_min FROM Sesion
           WHERE estado = 'Programada' AND fecha_hora_inicio >= @desde AND fecha_hora_inicio < @hasta
             AND (@excluirId IS NULL OR id_sesion <> @excluirId)`, { desde, hasta, excluirId }),
      create: (row) => db.insert('Sesion', row, 'id_sesion'),
      update: (id, fields) => db.update('Sesion', 'id_sesion', id, fields),
    },

    pagos: {
      bySesion: async (idSesion) =>
        (await db.query('SELECT * FROM Pago WHERE id_sesion = @idSesion ORDER BY fecha_pago, id_pago', { idSesion })).map(mapPago),
      byId: async (id) => mapPago(await db.get('SELECT * FROM Pago WHERE id_pago = @id', { id })),
      create: (row) => db.insert('Pago', row, 'id_pago'),
      totalSesion: async (idSesion) =>
        Number((await db.get('SELECT COALESCE(SUM(monto), 0) AS t FROM Pago WHERE id_sesion = @idSesion', { idSesion })).t),
    },

    fotosSesion: {
      bySesion: (idSesion) =>
        db.query('SELECT * FROM FotoSesion WHERE id_sesion = @idSesion ORDER BY id_foto_sesion', { idSesion }),
      byId: (id) => db.get('SELECT * FROM FotoSesion WHERE id_foto_sesion = @id', { id }),
      count: async (idSesion) => (await db.get('SELECT COUNT(*) AS n FROM FotoSesion WHERE id_sesion = @idSesion', { idSesion })).n,
      create: (row) => db.insert('FotoSesion', row, 'id_foto_sesion'),
      remove: (id) => db.run('DELETE FROM FotoSesion WHERE id_foto_sesion = @id', { id }),
    },

    portafolio: {
      list: async ({ soloVisibles = false, idCategoria = null, soloDestacadas = false, limit = null, offset = 0 } = {}) => {
        const where = `WHERE (@vis = 0 OR (f.visible = 1 AND k.activa = 1))
                         AND (@cat IS NULL OR f.id_categoria = @cat)
                         AND (@dest = 0 OR f.destacada = 1)`;
        const params = { vis: soloVisibles ? 1 : 0, cat: idCategoria, dest: soloDestacadas ? 1 : 0 };
        const total = (await db.get(
          `SELECT COUNT(*) AS n FROM FotoPortafolio f JOIN Categoria k ON k.id_categoria = f.id_categoria ${where}`, params)).n;
        const page = limit
          ? ` OFFSET ${Number(offset) | 0} ROWS FETCH NEXT ${Number(limit) | 0} ROWS ONLY`
          : '';
        // OFFSET/FETCH es sintaxis de SQL Server; SQLite usa LIMIT. Se elige según el controlador.
        const rows = await db.query(
          `SELECT f.*, k.nombre AS categoria_nombre FROM FotoPortafolio f
           JOIN Categoria k ON k.id_categoria = f.id_categoria ${where}
           ORDER BY f.orden, f.id_foto_portafolio ${db.driver === 'sqlite' && limit ? `LIMIT ${Number(limit) | 0} OFFSET ${Number(offset) | 0}` : page}`,
          params);
        return { total, rows: rows.map(mapFotoPortafolio) };
      },
      byId: async (id) => mapFotoPortafolio(await db.get(
        `SELECT f.*, k.nombre AS categoria_nombre FROM FotoPortafolio f
         JOIN Categoria k ON k.id_categoria = f.id_categoria WHERE f.id_foto_portafolio = @id`, { id })),
      countDestacadasVisibles: async (excluirId = null) => (await db.get(
        `SELECT COUNT(*) AS n FROM FotoPortafolio WHERE destacada = 1 AND visible = 1
         AND (@excluirId IS NULL OR id_foto_portafolio <> @excluirId)`, { excluirId })).n,
      nextOrden: async () => Number((await db.get('SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM FotoPortafolio')).n),
      create: (row) => db.insert('FotoPortafolio', row, 'id_foto_portafolio'),
      update: (id, fields) => db.update('FotoPortafolio', 'id_foto_portafolio', id, fields),
      remove: (id) => db.run('DELETE FROM FotoPortafolio WHERE id_foto_portafolio = @id', { id }),
      countPorCategoria: (idCategoria) =>
        db.get('SELECT COUNT(*) AS n FROM FotoPortafolio WHERE id_categoria = @idCategoria', { idCategoria }),
    },

    panel: {
      // Totales del panel. Las sesiones canceladas NO cuentan (regla del dashboard).
      resumen: async (mesDesde, mesHasta, hoy) => {
        const clientes = (await db.get(`SELECT COUNT(*) AS n FROM Cliente c JOIN Usuario u ON u.id_usuario = c.id_usuario WHERE u.activo = 1`)).n;
        const sesionesMes = (await db.get(
          `SELECT COUNT(*) AS n FROM Sesion WHERE estado <> 'Cancelada' AND fecha_hora_inicio >= @d AND fecha_hora_inicio < @h`,
          { d: mesDesde, h: mesHasta })).n;
        const fin = await db.get(
          `SELECT COALESCE(SUM(precio_total), 0) AS facturado FROM Sesion WHERE estado <> 'Cancelada'
           AND fecha_hora_inicio >= @d AND fecha_hora_inicio < @h`, { d: mesDesde, h: mesHasta });
        const cobrado = await db.get(
          `SELECT COALESCE(SUM(p.monto), 0) AS cobrado FROM Pago p JOIN Sesion s ON s.id_sesion = p.id_sesion
           WHERE s.estado <> 'Cancelada' AND s.fecha_hora_inicio >= @d AND s.fecha_hora_inicio < @h`, { d: mesDesde, h: mesHasta });
        const pendiente = await db.get(
          `SELECT COALESCE(SUM(v.saldo), 0) AS saldo FROM vw_SesionPago v JOIN Sesion s ON s.id_sesion = v.id_sesion
           WHERE s.estado <> 'Cancelada'`);
        const proximas = await db.query(
          `${SESION_SELECT} WHERE s.estado = 'Programada' AND s.fecha_hora_inicio >= @hoy
           ORDER BY s.fecha_hora_inicio ASC ${db.driver === 'sqlite' ? 'LIMIT 5' : 'OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY'}`, { hoy });
        return {
          clientesActivos: clientes,
          sesionesMes,
          facturadoMes: Number(fin.facturado),
          cobradoMes: Number(cobrado.cobrado),
          saldoPendienteTotal: Number(pendiente.saldo),
          proximas,
        };
      },
    },
  };
}

module.exports = { createRepos };
