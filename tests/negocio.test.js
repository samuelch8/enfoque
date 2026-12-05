const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, imagen, datosSesion, rejects } = require('./helpers');

// ---------- Clientes y categorías ----------
test('clientes: validaciones y correo único', async () => {
  const t = await setup();
  await rejects(t.svc.clientes.create({ nombre: '', apellidos: 'X', email: 'a@b.com' }), 400, /nombre/i);
  await rejects(t.svc.clientes.create({ nombre: 'A', apellidos: 'B', email: 'no-es-correo' }), 400, /correo/i);
  await rejects(t.svc.clientes.create({ nombre: 'A', apellidos: 'B', email: 'x@y.com', telefono: 'abc' }), 400, /teléfono/i);
  await rejects(t.svc.clientes.create({ nombre: 'A', apellidos: 'B', email: 'ANA@test.com' }), 409);
  const lista = await t.svc.clientes.list('mora');
  assert.equal(lista.length, 1);
  assert.equal(lista[0].email, 'ana@test.com');
  await t.cleanup();
});

test('clientes: la transacción deshace el usuario si falla el cliente', async () => {
  const t = await setup();
  const antes = await t.db.get('SELECT COUNT(*) AS n FROM Usuario');
  await rejects(t.svc.clientes.create({ nombre: 'A'.repeat(61), apellidos: 'B', email: 'z@z.com' }), 400);
  const despues = await t.db.get('SELECT COUNT(*) AS n FROM Usuario');
  assert.equal(antes.n, despues.n);
  await t.cleanup();
});

test('categorías: nombre único y se pueden desactivar', async () => {
  const t = await setup();
  await rejects(t.svc.categorias.create({ nombre: 'retrato' }), 409);
  const c = await t.svc.categorias.update(t.cat.id, { nombre: 'Retrato', activa: false });
  assert.equal(c.activa, false);
  assert.equal((await t.svc.categorias.list({ soloActivas: true })).length, 1);
  await rejects(t.svc.sesiones.create(datosSesion(t)), 400, /desactivada/);
  await t.cleanup();
});

// ---------- Sesiones ----------
test('sesión: se crea programada con estado de pago Pendiente', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  assert.equal(s.estado, 'Programada');
  assert.equal(s.estadoPago, 'Pendiente');
  assert.equal(s.saldo, 100000);
  assert.equal(s.inicio, '2026-12-10T10:00:00');
  await t.cleanup();
});

test('sesión: validaciones de fecha, duración, precio y cliente', async () => {
  const t = await setup();
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-02T10:00' })), 400, /futura/);
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-02-30T10:00' })), 400, /válida/);
  await rejects(t.svc.sesiones.create(datosSesion(t, { duracionMin: 10 })), 400, /duración/i);
  await rejects(t.svc.sesiones.create(datosSesion(t, { duracionMin: 721 })), 400, /duración/i);
  await rejects(t.svc.sesiones.create(datosSesion(t, { precioTotal: -5 })), 400, /precio/i);
  await rejects(t.svc.sesiones.create(datosSesion(t, { precioTotal: 10.123 })), 400, /decimales/);
  await rejects(t.svc.sesiones.create(datosSesion(t, { idCliente: 999 })), 400, /cliente/i);
  await t.svc.clientes.setActivo(t.cliente.id, false);
  await rejects(t.svc.sesiones.create(datosSesion(t)), 400, /desactivado/);
  await t.cleanup();
});

test('sesión: no se permiten horarios cruzados entre sesiones programadas', async () => {
  const t = await setup();
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T10:00', duracionMin: 90 })); // 10:00-11:30
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T11:00' })), 409, /cruza/);
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T09:30', duracionMin: 60 })), 409);
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T10:30', duracionMin: 15 })), 409);
  // pegadas pero sin cruzarse: permitido
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T11:30', duracionMin: 60 }));
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T09:00', duracionMin: 60 }));
  await t.cleanup();
});

test('sesión: una sesión larga previa también bloquea (hasta 12 horas)', async () => {
  const t = await setup();
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-11T06:00', duracionMin: 720 })); // 06:00-18:00
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-11T17:00' })), 409);
  await t.cleanup();
});

test('sesión: una cancelada libera el horario', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  await t.svc.sesiones.cambiarEstado(s.id, 'Cancelada');
  await t.svc.sesiones.create(datosSesion(t)); // mismo horario: ahora sí
  await t.cleanup();
});

test('sesión: editar excluye a la propia sesión del cruce y solo aplica a programadas', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  const e = await t.svc.sesiones.update(s.id, datosSesion(t, { duracionMin: 120, lugar: 'Parque' }));
  assert.equal(e.duracionMin, 120);
  await t.svc.sesiones.cambiarEstado(s.id, 'Cancelada');
  await rejects(t.svc.sesiones.update(s.id, datosSesion(t)), 409, /programadas/);
  await t.cleanup();
});

test('sesión: se puede registrar un trabajo anterior como Realizada con fecha pasada (RN-12)', async () => {
  const t = await setup();
  const r = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-11-20T10:00', estado: 'Realizada' }));
  assert.equal(r.estado, 'Realizada');
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-20T10:00', estado: 'Realizada' })), 400, /pasadas/);
  await rejects(t.svc.sesiones.create(datosSesion(t, { inicio: '2026-11-21T10:00', estado: 'Cancelada' })), 400);
  // una realizada pasada no bloquea el horario de una programada (RN-05 solo entre programadas)
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T10:00' }));
  await t.cleanup();
});

test('estados: Programada -> Realizada | Cancelada; los finales no cambian', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  await rejects(t.svc.sesiones.cambiarEstado(s.id, 'Programada'), 400);
  await rejects(t.svc.sesiones.cambiarEstado(s.id, 'Realizada'), 400, /aún no ha empezado/);
  t.clock.set('2026-12-10T12:00:00');
  const r = await t.svc.sesiones.cambiarEstado(s.id, 'Realizada');
  assert.equal(r.estado, 'Realizada');
  await rejects(t.svc.sesiones.cambiarEstado(s.id, 'Cancelada'), 409, /realizada/);
  await rejects(t.svc.sesiones.cambiarEstado(9999, 'Cancelada'), 404);
  await t.cleanup();
});

test('estados: no se cancela una sesión que ya tiene pagos', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  await t.svc.pagos.create(s.id, { monto: 1000, metodo: 'Efectivo' });
  await rejects(t.svc.sesiones.cambiarEstado(s.id, 'Cancelada'), 409, /pagos/);
  await t.cleanup();
});

test('sesión: el precio no puede bajar de lo ya pagado', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  await t.svc.pagos.create(s.id, { monto: 60000, metodo: 'Tarjeta' });
  await rejects(t.svc.sesiones.update(s.id, datosSesion(t, { precioTotal: 50000 })), 400, /pagado/);
  await t.cleanup();
});

test('agenda: filtros por mes, estado y cliente', async () => {
  const t = await setup();
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T10:00' }));
  await t.svc.sesiones.create(datosSesion(t, { inicio: '2027-01-05T10:00', idCliente: t.cliente2.id }));
  assert.equal((await t.svc.sesiones.list({ mes: '2026-12' })).length, 1);
  assert.equal((await t.svc.sesiones.list({ mes: '2027-01' })).length, 1);
  assert.equal((await t.svc.sesiones.list({ idCliente: t.cliente2.id })).length, 1);
  assert.equal((await t.svc.sesiones.list({ estado: 'Realizada' })).length, 0);
  await rejects(t.svc.sesiones.list({ mes: '2026-13' }), 400);
  await rejects(t.svc.sesiones.list({ estado: 'Otra' }), 400);
  await t.cleanup();
});

// ---------- Pagos ----------
test('pagos: parcial, pagado y no se pasa del precio', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  let r = await t.svc.pagos.create(s.id, { monto: 40000, metodo: 'Transferencia', referencia: 'SINPE 123' });
  assert.equal(r.resumen.estadoPago, 'Parcial');
  assert.equal(r.resumen.saldo, 60000);
  await rejects(t.svc.pagos.create(s.id, { monto: 60000.01, metodo: 'Efectivo' }), 400, /saldo/);
  r = await t.svc.pagos.create(s.id, { monto: 60000, metodo: 'Efectivo' });
  assert.equal(r.resumen.estadoPago, 'Pagado');
  assert.equal(r.resumen.saldo, 0);
  await rejects(t.svc.pagos.create(s.id, { monto: 1, metodo: 'Efectivo' }), 400, /saldo/);
  const lista = await t.svc.pagos.list(s.id);
  assert.equal(lista.pagos.length, 2);
  await t.cleanup();
});

test('pagos: validaciones de monto, método y fecha; no en sesiones canceladas', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t));
  await rejects(t.svc.pagos.create(s.id, { monto: 0, metodo: 'Efectivo' }), 400, /mayor que 0/);
  await rejects(t.svc.pagos.create(s.id, { monto: -5, metodo: 'Efectivo' }), 400);
  await rejects(t.svc.pagos.create(s.id, { monto: 'abc', metodo: 'Efectivo' }), 400);
  await rejects(t.svc.pagos.create(s.id, { monto: 100, metodo: 'Bitcoin' }), 400, /método/i);
  await rejects(t.svc.pagos.create(s.id, { monto: 100, metodo: 'Efectivo', fecha: '2026-12-25' }), 400, /futura/);
  await rejects(t.svc.pagos.create(9999, { monto: 100, metodo: 'Efectivo' }), 404);
  const s2 = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-12T10:00' }));
  await t.svc.sesiones.cambiarEstado(s2.id, 'Cancelada');
  await rejects(t.svc.pagos.create(s2.id, { monto: 100, metodo: 'Efectivo' }), 409, /cancelada/);
  await t.cleanup();
});

// ---------- Propiedad (el cliente solo ve lo suyo) ----------
test('propiedad: un cliente no puede ver sesiones, pagos ni fotos de otro', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-01T10:00', estado: 'Realizada' })); // de Ana
  const subida = await t.svc.fotosSesion.upload(s.id, [{ originalname: 'a.png', buffer: await imagen(), size: 5000 }]);
  const fotoId = subida.subidas[0].id;
  assert.equal((await t.svc.sesiones.listDeCliente(t.cliente2.id)).length, 0);
  assert.equal((await t.svc.sesiones.listDeCliente(t.cliente.id)).length, 1);
  await rejects(t.svc.sesiones.getDeCliente(t.cliente2.id, s.id), 403);
  await rejects(t.svc.pagos.listDeCliente(t.cliente2.id, s.id), 403);
  await rejects(t.svc.fotosSesion.listDeCliente(t.cliente2.id, s.id), 403);
  await rejects(t.svc.fotosSesion.paraCliente(t.cliente2.id, fotoId), 403);
  await rejects(t.svc.fotosSesion.todasDeCliente(t.cliente2.id, s.id), 403);
  assert.ok((await t.svc.fotosSesion.paraCliente(t.cliente.id, fotoId)).ruta);
  await t.cleanup();
});

// ---------- Fotos de sesión ----------
test('fotos de sesión: valida que sea imagen real, tamaño y cantidad', async () => {
  const t = await setup();
  const s = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-01T10:00', estado: 'Realizada' }));
  const r = await t.svc.fotosSesion.upload(s.id, [
    { originalname: 'buena.jpg', buffer: await imagen('jpeg'), size: 5000 },
    { originalname: 'falsa.jpg', buffer: Buffer.from('esto no es una imagen'), size: 20 },
    { originalname: 'enorme.png', buffer: await imagen(), size: 11 * 1024 * 1024 },
    { originalname: 'virus.exe.png', buffer: Buffer.from('MZ\x90\x00'), size: 4 },
  ]);
  assert.equal(r.subidas.length, 1);
  assert.equal(r.rechazadas.length, 3);
  assert.match(r.rechazadas[0].motivo, /imagen válida/);
  assert.match(r.rechazadas[1].motivo, /máximo/i);
  const nombres = await t.db.query('SELECT ruta_archivo FROM FotoSesion');
  assert.match(nombres[0].ruta_archivo, /^\d+\/[0-9a-f]{32}\.jpg$/); // nombre generado por el servidor
  await rejects(t.svc.fotosSesion.upload(s.id, []), 400);
  const muchas = Array.from({ length: 31 }, (_, i) => ({ originalname: `${i}.png`, buffer: Buffer.from('x'), size: 1 }));
  await rejects(t.svc.fotosSesion.upload(s.id, muchas), 400, /Máximo 30/);
  await t.cleanup();
});

test('fotos de sesión: solo en realizadas (RN-07); borrar elimina archivo y registro', async () => {
  const t = await setup();
  const fs = require('node:fs');
  const s = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-01T10:00', estado: 'Realizada' }));
  const { subidas } = await t.svc.fotosSesion.upload(s.id, [{ originalname: 'a.png', buffer: await imagen(), size: 5000 }]);
  const { ruta } = await t.svc.fotosSesion.paraAdmin(subidas[0].id);
  assert.ok(fs.existsSync(ruta));
  await t.svc.fotosSesion.remove(subidas[0].id);
  assert.ok(!fs.existsSync(ruta));
  assert.equal((await t.svc.fotosSesion.list(s.id)).length, 0);
  await rejects(t.svc.fotosSesion.paraAdmin(subidas[0].id), 404);
  // RN-07: no se suben fotos a sesiones programadas ni canceladas
  const prog = await t.svc.sesiones.create(datosSesion(t));
  await rejects(t.svc.fotosSesion.upload(prog.id, [{ originalname: 'a.png', buffer: await imagen(), size: 5000 }]), 409, /realizadas/);
  await t.svc.sesiones.cambiarEstado(prog.id, 'Cancelada');
  await rejects(t.svc.fotosSesion.upload(prog.id, [{ originalname: 'a.png', buffer: await imagen(), size: 5000 }]), 409);
  await t.cleanup();
});

test('almacenamiento: rutas con "../" o caracteres raros se rechazan', async () => {
  const t = await setup();
  assert.throws(() => t.storage.sessionPath('../../etc/passwd'), /no válida/);
  assert.throws(() => t.storage.sessionPath('1/../../x.jpg'), /no válida/);
  assert.throws(() => t.storage.portfolioPath('a b.jpg'), /no válida/);
  assert.ok(t.storage.sessionPath('1/abc.jpg').startsWith(t.config.storage.sesiones));
  await t.cleanup();
});

// ---------- Portafolio ----------
test('portafolio: conserva el original, crea miniatura y solo muestra lo visible', async () => {
  const t = await setup();
  const fs = require('node:fs');
  const sharp = require('sharp');
  const f = await t.svc.portafolio.create({ idCategoria: t.cat.id, titulo: 'Retrato 1', buffer: await imagen('png', 2400, 1800) });
  assert.match(f.imagen, /^\/media\/portafolio\/[0-9a-f]{32}\.png$/);
  const web = t.storage.portfolioPath(f.imagen.split('/').pop());
  const meta = await sharp(web).metadata();
  assert.equal(meta.format, 'png');
  assert.equal(meta.width, 2400); // RN-13: el original se conserva sin recomprimir ni reducir
  assert.ok(fs.existsSync(t.storage.portfolioPath(f.miniatura.split('/').pop())));
  const pub = await t.svc.portafolio.listPublico();
  assert.equal(pub.total, 1);
  await t.svc.portafolio.update(f.id, { visible: false });
  assert.equal((await t.svc.portafolio.listPublico()).total, 0);
  assert.equal((await t.svc.portafolio.listAdmin()).length, 1);
  await t.cleanup();
});

test('portafolio: máximo 6 destacadas visibles', async () => {
  const t = await setup();
  const ids = [];
  for (let i = 0; i < 7; i++) {
    const f = await t.svc.portafolio.create({ idCategoria: t.cat.id, titulo: 'F' + i, buffer: await imagen('png', 200, 200), destacada: i < 6 });
    ids.push(f.id);
  }
  assert.equal((await t.svc.portafolio.destacadas()).length, 6);
  await rejects(t.svc.portafolio.update(ids[6], { destacada: true }), 409, /6 fotos destacadas/);
  await rejects(t.svc.portafolio.create({ idCategoria: t.cat.id, titulo: 'extra', buffer: await imagen('png', 200, 200), destacada: true }), 409);
  await t.svc.portafolio.update(ids[0], { destacada: false });
  await t.svc.portafolio.update(ids[6], { destacada: true });
  // ocultar una destacada la quita de destacadas
  const o = await t.svc.portafolio.update(ids[1], { visible: false });
  assert.equal(o.destacada, false);
  assert.equal((await t.svc.portafolio.destacadas()).length, 5);
  await t.cleanup();
});

test('portafolio: filtro por categoría, paginación, categorías desactivadas ocultas y borrado', async () => {
  const t = await setup();
  const fs = require('node:fs');
  for (let i = 0; i < 5; i++) await t.svc.portafolio.create({ idCategoria: i < 3 ? t.cat.id : t.cat2.id, titulo: 'F' + i, buffer: await imagen('png', 200, 200) });
  assert.equal((await t.svc.portafolio.listPublico({ categoria: t.cat.id })).total, 3);
  const p1 = await t.svc.portafolio.listPublico({ limite: 2, pagina: 1 });
  const p3 = await t.svc.portafolio.listPublico({ limite: 2, pagina: 3 });
  assert.equal(p1.fotos.length, 2); assert.equal(p3.fotos.length, 1); assert.equal(p1.total, 5);
  await t.svc.categorias.update(t.cat2.id, { nombre: 'Boudoir', activa: false });
  assert.equal((await t.svc.portafolio.listPublico()).total, 3);
  const f = (await t.svc.portafolio.listAdmin())[0];
  const archivo = t.storage.portfolioPath(f.imagen.split('/').pop());
  await t.svc.portafolio.remove(f.id);
  assert.ok(!fs.existsSync(archivo));
  await rejects(t.svc.portafolio.remove(f.id), 404);
  await rejects(t.svc.portafolio.create({ idCategoria: 999, titulo: 'x', buffer: await imagen() }), 400);
  await rejects(t.svc.portafolio.create({ idCategoria: t.cat.id, titulo: '', buffer: await imagen() }), 400);
  await rejects(t.svc.portafolio.create({ idCategoria: t.cat.id, titulo: 'x', buffer: Buffer.from('no') }), 400, /imagen válida/);
  await t.cleanup();
});

// ---------- Panel ----------
test('panel: los totales excluyen sesiones canceladas', async () => {
  const t = await setup();
  const a = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-10T10:00', precioTotal: 100000 }));
  const b = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-11T10:00', precioTotal: 50000 }));
  const c = await t.svc.sesiones.create(datosSesion(t, { inicio: '2026-12-12T10:00', precioTotal: 70000 }));
  await t.svc.pagos.create(a.id, { monto: 30000, metodo: 'Efectivo' });
  await t.svc.sesiones.cambiarEstado(c.id, 'Cancelada');
  void b;
  const r = await t.svc.panel.resumen('2026-12');
  assert.equal(r.clientesActivos, 2);
  assert.equal(r.sesionesMes, 2);
  assert.equal(r.facturadoMes, 150000);
  assert.equal(r.cobradoMes, 30000);
  assert.equal(r.pendienteMes, 120000);
  assert.equal(r.saldoPendienteTotal, 120000);
  assert.equal(r.proximas.length, 2);
  assert.equal(r.proximas[0].inicio, '2026-12-10T10:00:00');
  assert.equal((await t.svc.panel.resumen('2027-01')).sesionesMes, 0);
  await t.svc.clientes.setActivo(t.cliente2.id, false);
  assert.equal((await t.svc.panel.resumen('2026-12')).clientesActivos, 1);
  await t.cleanup();
});
