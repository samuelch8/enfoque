// Autenticación: inicio de sesión, bloqueo por intentos, cambio de contraseña.
const v = require('../util/validators');
const { badRequest, unauthorized, forbidden, HttpError } = require('../util/errors');
const { addMinutes } = require('../util/time');

const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;
const MSG_GENERICO = 'Correo o contraseña incorrectos.'; // el mismo mensaje exista o no la cuenta (RN: no revelar usuarios)

function createAuthService({ repos, clock, hasher, tokens }) {
  async function nombreDe(usuario) {
    if (usuario.rol === 'Administrador') return 'Felix Hernández';
    const c = await repos.clientes.byUsuario(usuario.id_usuario);
    return c ? `${c.nombre} ${c.apellidos}` : usuario.email;
  }

  async function publicUser(u) {
    return {
      id: u.id_usuario,
      email: u.email,
      rol: u.rol,
      nombre: await nombreDe(u),
      debeCambiarPassword: u.debe_cambiar_password,
    };
  }

  return {
    async login(body) {
      const email = String((body && body.email) || '').trim().toLowerCase();
      const pass = String((body && body.password) || '');
      if (!email || !pass) throw badRequest('Escribe tu correo y tu contraseña.');

      const u = await repos.usuarios.byEmail(email);
      if (!u) {
        // Gasta el mismo tiempo que una comparación real para no delatar si el correo existe
        await hasher.compare(pass, await hasher.dummyHash());
        throw unauthorized(MSG_GENERICO);
      }
      const ahora = clock.nowIso();

      // Cuenta bloqueada temporalmente (RN: 5 intentos fallidos -> 15 minutos)
      if (u.bloqueado_hasta && String(u.bloqueado_hasta).slice(0, 19) > ahora) {
        const restante = Math.max(1, Math.ceil((new Date(String(u.bloqueado_hasta).slice(0, 19) + 'Z') - new Date(ahora + 'Z')) / 60000));
        throw new HttpError(429, `Cuenta bloqueada temporalmente por demasiados intentos. Intenta de nuevo en ${restante} minuto(s).`);
      }

      const ok = await hasher.compare(pass, u.password_hash);
      if (!ok) {
        const intentos = (u.intentos_fallidos || 0) + 1;
        if (intentos >= MAX_INTENTOS) {
          await repos.usuarios.update(u.id_usuario, { intentos_fallidos: 0, bloqueado_hasta: addMinutes(ahora, MINUTOS_BLOQUEO) });
          throw new HttpError(429, `Demasiados intentos fallidos. La cuenta quedó bloqueada ${MINUTOS_BLOQUEO} minutos.`);
        }
        await repos.usuarios.update(u.id_usuario, { intentos_fallidos: intentos });
        throw unauthorized(MSG_GENERICO);
      }
      if (!u.activo) throw unauthorized(MSG_GENERICO); // cuenta desactivada: mismo mensaje

      await repos.usuarios.update(u.id_usuario, { intentos_fallidos: 0, bloqueado_hasta: null });
      const token = tokens.sign({ sub: u.id_usuario, rol: u.rol });
      return { token, user: await publicUser(u) };
    },

    // Convierte el contenido del token en el usuario actual (y revisa que siga activo)
    async sessionFromToken(token) {
      const p = token && tokens.verify(token);
      if (!p) return null;
      const u = await repos.usuarios.byId(Number(p.sub));
      if (!u || !u.activo) return null;
      return { usuario: u, user: await publicUser(u) };
    },

    async changePassword(usuario, body) {
      const actual = String((body && body.actual) || '');
      const nueva = v.password(body && body.nueva, 'nueva');
      if (!(await hasher.compare(actual, usuario.password_hash))) {
        throw badRequest('La contraseña actual no es correcta.', 'actual');
      }
      if (nueva === actual) throw badRequest('La nueva contraseña debe ser distinta de la actual.', 'nueva');
      await repos.usuarios.update(usuario.id_usuario, {
        password_hash: await hasher.hash(nueva),
        debe_cambiar_password: false,
      });
      return { ok: true };
    },

    requireRole(usuario, rol) {
      if (!usuario) throw unauthorized();
      if (usuario.rol !== rol) throw forbidden();
    },
  };
}

module.exports = { createAuthService, MAX_INTENTOS, MINUTOS_BLOQUEO };
