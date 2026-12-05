const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, rejects } = require('./helpers');

test('login correcto devuelve token y usuario', async () => {
  const t = await setup();
  const r = await t.svc.auth.login({ email: 'FELIX@test.com ', password: 'Admin12345' });
  assert.ok(r.token);
  assert.equal(r.user.rol, 'Administrador');
  const s = await t.svc.auth.sessionFromToken(r.token);
  assert.equal(s.user.email, 'felix@test.com');
  await t.cleanup();
});

test('mensaje genérico: correo inexistente y contraseña mala dicen lo mismo', async () => {
  const t = await setup();
  const a = await rejects(t.svc.auth.login({ email: 'nadie@test.com', password: 'Whatever123' }), 401);
  const b = await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'mala12345' }), 401);
  assert.equal(a.message, b.message);
  assert.equal(a.message, 'Correo o contraseña incorrectos.');
  await t.cleanup();
});

test('5 intentos fallidos bloquean 15 minutos, incluso con la contraseña correcta', async () => {
  const t = await setup();
  for (let i = 0; i < 4; i++) await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'mala' + i }), 401);
  await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'mala5' }), 429, /bloqueada/);
  await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'Admin12345' }), 429, /minuto/);
  t.clock.set('2026-12-03T10:14:00'); // todavía bloqueada
  await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'Admin12345' }), 429);
  t.clock.set('2026-12-03T10:16:00'); // ya pasó el bloqueo
  const r = await t.svc.auth.login({ email: 'felix@test.com', password: 'Admin12345' });
  assert.ok(r.token);
  await t.cleanup();
});

test('un login correcto reinicia el contador de intentos', async () => {
  const t = await setup();
  for (let i = 0; i < 4; i++) await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'mala' + i }), 401);
  await t.svc.auth.login({ email: 'felix@test.com', password: 'Admin12345' });
  for (let i = 0; i < 4; i++) await rejects(t.svc.auth.login({ email: 'felix@test.com', password: 'mala' + i }), 401);
  const r = await t.svc.auth.login({ email: 'felix@test.com', password: 'Admin12345' });
  assert.ok(r.token);
  await t.cleanup();
});

test('cliente nuevo entra con contraseña temporal y debe cambiarla', async () => {
  const t = await setup();
  const r = await t.svc.auth.login({ email: 'ana@test.com', password: t.passwordTemporal });
  assert.equal(r.user.rol, 'Cliente');
  assert.equal(r.user.debeCambiarPassword, true);
  assert.equal(r.user.nombre, 'Ana Mora Solano');
  await t.cleanup();
});

test('cambio de contraseña: reglas de formato, distinta de la actual y quita la marca de temporal', async () => {
  const t = await setup();
  const { usuario } = await t.svc.auth.sessionFromToken(
    (await t.svc.auth.login({ email: 'ana@test.com', password: t.passwordTemporal })).token);
  await rejects(t.svc.auth.changePassword(usuario, { actual: 'incorrecta1', nueva: 'NuevaClave1' }), 400, /actual/);
  await rejects(t.svc.auth.changePassword(usuario, { actual: t.passwordTemporal, nueva: 'corta1' }), 400, /8 caracteres/);
  await rejects(t.svc.auth.changePassword(usuario, { actual: t.passwordTemporal, nueva: 'soloLetrasAqui' }), 400, /número/);
  await rejects(t.svc.auth.changePassword(usuario, { actual: t.passwordTemporal, nueva: '1234567890' }), 400, /letra/);
  await rejects(t.svc.auth.changePassword(usuario, { actual: t.passwordTemporal, nueva: t.passwordTemporal }), 400, /distinta/);
  await t.svc.auth.changePassword(usuario, { actual: t.passwordTemporal, nueva: 'NuevaClave1' });
  const r = await t.svc.auth.login({ email: 'ana@test.com', password: 'NuevaClave1' });
  assert.equal(r.user.debeCambiarPassword, false);
  await rejects(t.svc.auth.login({ email: 'ana@test.com', password: t.passwordTemporal }), 401);
  await t.cleanup();
});

test('cliente desactivado no puede entrar y su token deja de servir', async () => {
  const t = await setup();
  const r = await t.svc.auth.login({ email: 'ana@test.com', password: t.passwordTemporal });
  await t.svc.clientes.setActivo(t.cliente.id, false);
  await rejects(t.svc.auth.login({ email: 'ana@test.com', password: t.passwordTemporal }), 401);
  assert.equal(await t.svc.auth.sessionFromToken(r.token), null);
  await t.cleanup();
});

test('token manipulado o vacío no abre sesión', async () => {
  const t = await setup();
  const r = await t.svc.auth.login({ email: 'felix@test.com', password: 'Admin12345' });
  assert.equal(await t.svc.auth.sessionFromToken(r.token + 'x'), null);
  assert.equal(await t.svc.auth.sessionFromToken(''), null);
  assert.equal(await t.svc.auth.sessionFromToken(undefined), null);
  await t.cleanup();
});

test('restablecer contraseña de un cliente desbloquea la cuenta y exige cambiarla', async () => {
  const t = await setup();
  for (let i = 0; i < 5; i++) await t.svc.auth.login({ email: 'ana@test.com', password: 'mala' + i }).catch(() => {});
  await rejects(t.svc.auth.login({ email: 'ana@test.com', password: t.passwordTemporal }), 429);
  const { passwordTemporal } = await t.svc.clientes.resetPassword(t.cliente.id);
  const r = await t.svc.auth.login({ email: 'ana@test.com', password: passwordTemporal });
  assert.equal(r.user.debeCambiarPassword, true);
  await t.cleanup();
});
