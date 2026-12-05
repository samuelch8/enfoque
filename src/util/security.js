// Contraseñas (bcrypt), tokens de sesión (JWT) y contraseñas temporales.
const crypto = require('node:crypto');

// bcrypt con costo 10 (RNF-03). Se usa bcryptjs: es el mismo algoritmo, escrito en JavaScript puro,
// y se instala sin compiladores en Windows.
function createHasher(rounds = 10) {
  const bcrypt = require('bcryptjs');
  let dummy = null;
  return {
    hash: (plain) => bcrypt.hash(plain, rounds),
    compare: (plain, hash) => bcrypt.compare(plain, hash),
    // Hash falso para gastar el mismo tiempo cuando el correo no existe (evita adivinar cuentas por el tiempo de respuesta)
    async dummyHash() {
      if (!dummy) dummy = await bcrypt.hash('contraseña-inexistente-1', rounds);
      return dummy;
    },
  };
}

// JWT firmado con HS256 que dura 2 horas (RNF-06). Solo guarda el id y el rol.
function createTokens(secret, hours = 2) {
  const jwt = require('jsonwebtoken');
  return {
    sign: (payload) => jwt.sign(payload, secret, { algorithm: 'HS256', expiresIn: `${hours}h` }),
    verify(token) {
      try { return jwt.verify(token, secret, { algorithms: ['HS256'] }); } catch { return null; }
    },
  };
}

// Contraseña temporal de 10 caracteres con letras y números (sin caracteres confusos como 0/O o 1/l)
function tempPassword() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
  const numeros = '23456789';
  const todo = letras + numeros;
  const pick = (set) => set[crypto.randomInt(set.length)];
  const chars = [pick(letras), pick(numeros)];
  while (chars.length < 10) chars.push(pick(todo));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

module.exports = { createHasher, createTokens, tempPassword };
