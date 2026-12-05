// "npm run seed": crea el administrador y las 4 categorías de Félix. Con --demo agrega datos de ejemplo.
const { boot } = require('./_boot');

const CATEGORIAS = [
  ['Retrato', 'Retratos de estudio y de autor, con luz dirigida y color.'],
  ['Boudoir', 'Sesiones íntimas y elegantes, trabajadas con calma y confianza.'],
  ['Fotografía conceptual', 'Ideas puestas en escena: atmósferas, color y narrativa.'],
  ['Proyectos', 'Campañas, grupos, danza, bandas y trabajos por encargo.'],
];

async function main() {
  const demo = process.argv.includes('--demo');
  const { config, db, services, hasher, storage } = await boot();
  const { repos } = services;

  if (!(await repos.usuarios.byEmail(config.admin.email))) {
    await repos.usuarios.create({
      email: config.admin.email, password_hash: await hasher.hash(config.admin.password), rol: 'Administrador',
      activo: true, debe_cambiar_password: true, intentos_fallidos: 0,
    });
    console.log(`Administrador creado: ${config.admin.email}  (contraseña inicial del archivo .env; el sistema te pedirá cambiarla al entrar)`);
  } else console.log('El administrador ya existía.');

  for (const [nombre, descripcion] of CATEGORIAS) {
    if (!(await repos.categorias.byNombre(nombre))) { await repos.categorias.create({ nombre, descripcion, activa: true }); console.log('Categoría creada:', nombre); }
  }

  if (demo) {
    const sharp = require('sharp');
    if (!(await repos.usuarios.byEmail('cliente@demo.com'))) {
      const { cliente } = await services.clientes.create({ nombre: 'Cliente', apellidos: 'Demostración', email: 'cliente@demo.com', telefono: '8888-0000' });
      const c = await repos.clientes.byId(cliente.id);
      await repos.usuarios.update(c.id_usuario, { password_hash: await hasher.hash('Demo12345'), debe_cambiar_password: false });
      const cat = await repos.categorias.byNombre('Retrato');
      // Las sesiones de demo se insertan directo en la tabla porque incluyen una en el pasado
      const hoy = new Date(); const f = (dias, h) => { const d = new Date(hoy.getTime() + dias * 86400000); d.setHours(h, 0, 0, 0); return d.toISOString().slice(0, 19).replace(/T.*/, `T${String(h).padStart(2, '0')}:00:00`); };
      const pasada = await repos.sesiones.create({ id_cliente: cliente.id, id_categoria: cat.id_categoria, fecha_hora_inicio: f(-20, 10), duracion_min: 90, lugar: 'Estudio', estado: 'Realizada', precio_total: 85000 });
      await repos.sesiones.create({ id_cliente: cliente.id, id_categoria: cat.id_categoria, fecha_hora_inicio: f(10, 15), duracion_min: 60, lugar: 'Parque La Sabana', estado: 'Programada', precio_total: 60000 });
      await repos.pagos.create({ id_sesion: pasada, monto: 85000, fecha_pago: f(-20, 10).slice(0, 10), metodo: 'Transferencia', referencia: 'SINPE demo' });
      for (let i = 0; i < 3; i++) {
        const buf = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: { r: 30 + i * 40, g: 60, b: 110 + i * 30 } } }).jpeg().toBuffer();
        const g = await storage.saveSession(pasada, buf);
        await repos.fotosSesion.create({ id_sesion: pasada, nombre_original: `demo-${i + 1}.jpg`, ruta_archivo: g.ruta_archivo, ruta_miniatura: g.ruta_miniatura, tamano_bytes: g.tamano_bytes });
      }
      console.log('Datos de demostración creados. Cliente: cliente@demo.com / Demo12345');
    } else console.log('Los datos de demostración ya existían.');
  }
  await db.close();
}

main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
