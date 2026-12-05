// Gestión de clientes (solo administrador). Crear un cliente también crea su usuario con contraseña temporal.
const v = require('../util/validators');
const { notFound, conflict } = require('../util/errors');
const { tempPassword } = require('../util/security');

function createClientesService({ db, repos, hasher }) {
  const publico = (c) => ({
    id: c.id_cliente, nombre: c.nombre, apellidos: c.apellidos, telefono: c.telefono, notas: c.notas,
    email: c.email, activo: c.activo, debeCambiarPassword: c.debe_cambiar_password,
    totalSesiones: c.total_sesiones, fechaRegistro: c.fecha_registro,
  });

  function datos(body) {
    return {
      nombre: v.text(body.nombre, { campo: 'nombre', label: 'El nombre', max: 60, required: true }),
      apellidos: v.text(body.apellidos, { campo: 'apellidos', label: 'Los apellidos', max: 80, required: true }),
      telefono: v.phone(body.telefono),
      notas: v.text(body.notas, { campo: 'notas', label: 'Las notas', max: 500 }),
    };
  }

  return {
    async list(search) {
      const s = v.text(search, { campo: 'buscar', max: 60 });
      return (await repos.clientes.list(s)).map(publico);
    },

    async get(id) {
      const c = await repos.clientes.byId(v.positiveId(id));
      if (!c) throw notFound('Cliente no encontrado.');
      return publico(c);
    },

    // Devuelve la contraseña temporal UNA sola vez: el administrador se la entrega al cliente.
    async create(body) {
      const d = datos(body || {});
      const email = v.email(body.email);
      if (await repos.usuarios.byEmail(email)) throw conflict('Ya existe una cuenta con ese correo.', 'email');
      const temporal = tempPassword();
      const hash = await hasher.hash(temporal);
      const id = await db.transaction(async (tx) => {
        const r = createRepos(tx);
        const idUsuario = await r.usuarios.create({
          email, password_hash: hash, rol: 'Cliente', activo: true, debe_cambiar_password: true, intentos_fallidos: 0,
        });
        return r.clientes.create({ id_usuario: idUsuario, ...d });
      });
      return { cliente: await this.get(id), passwordTemporal: temporal };
    },

    async update(id, body) {
      const c = await repos.clientes.byId(v.positiveId(id));
      if (!c) throw notFound('Cliente no encontrado.');
      await repos.clientes.update(c.id_cliente, datos(body || {}));
      if (body && body.email !== undefined && String(body.email).toLowerCase().trim() !== c.email) {
        const email = v.email(body.email);
        const otro = await repos.usuarios.byEmail(email);
        if (otro && otro.id_usuario !== c.id_usuario) throw conflict('Ya existe una cuenta con ese correo.', 'email');
        await repos.usuarios.update(c.id_usuario, { email });
      }
      return this.get(c.id_cliente);
    },

    // Activar / desactivar el acceso (no se borra al cliente: conserva su historial)
    async setActivo(id, activo) {
      const c = await repos.clientes.byId(v.positiveId(id));
      if (!c) throw notFound('Cliente no encontrado.');
      await repos.usuarios.update(c.id_usuario, { activo: !!activo });
      return this.get(c.id_cliente);
    },

    // Genera otra contraseña temporal y obliga a cambiarla al entrar (también desbloquea la cuenta)
    async resetPassword(id) {
      const c = await repos.clientes.byId(v.positiveId(id));
      if (!c) throw notFound('Cliente no encontrado.');
      const temporal = tempPassword();
      await repos.usuarios.update(c.id_usuario, {
        password_hash: await hasher.hash(temporal), debe_cambiar_password: true, intentos_fallidos: 0, bloqueado_hasta: null,
      });
      return { passwordTemporal: temporal };
    },
  };
}

const { createRepos } = require('../repositories');
module.exports = { createClientesService };
