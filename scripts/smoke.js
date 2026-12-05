// "npm run smoke": con el servidor encendido en otra ventana, comprueba lo esencial por HTTP.
// No necesita contraseñas. Imprime OK / FALLÓ por cada prueba.
const base = process.env.SMOKE_URL || `http://localhost:${process.env.PORT || 3000}`;
let fallos = 0;
async function prueba(nombre, fn) {
  try { await fn(); console.log('  OK     ', nombre); } catch (e) { fallos++; console.log('  FALLÓ  ', nombre, '->', e.message); }
}
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m || 'valor'}: esperado ${b}, llegó ${a}`); };

(async () => {
  console.log('Prueba rápida contra', base);
  await prueba('La página principal carga', async () => { const r = await fetch(base + '/'); igual(r.status, 200, 'estado'); });
  await prueba('Cabeceras de seguridad (CSP, nosniff)', async () => {
    const r = await fetch(base + '/');
    if (!r.headers.get('content-security-policy')) throw new Error('falta CSP');
    igual(r.headers.get('x-content-type-options'), 'nosniff', 'nosniff');
    if (r.headers.get('x-powered-by')) throw new Error('muestra X-Powered-By');
  });
  await prueba('API pública: configuración y categorías', async () => {
    const r = await fetch(base + '/api/config'); igual(r.status, 200, 'estado');
    const j = await r.json(); if (!Array.isArray(j.categorias)) throw new Error('sin categorías');
  });
  await prueba('API pública: portafolio', async () => {
    const r = await fetch(base + '/api/portafolio'); igual(r.status, 200, 'estado');
    const j = await r.json(); if (typeof j.total !== 'number') throw new Error('respuesta inesperada');
  });
  await prueba('Zona de administrador sin sesión => 401', async () => { igual((await fetch(base + '/api/admin/panel')).status, 401, 'estado'); });
  await prueba('Zona de cliente sin sesión => 401', async () => { igual((await fetch(base + '/api/cliente/sesiones')).status, 401, 'estado'); });
  await prueba('Login con datos malos => 401 con mensaje genérico', async () => {
    const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nadie@nada.com', password: 'Incorrecta1' }) });
    igual(r.status, 401, 'estado'); igual((await r.json()).error, 'Correo o contraseña incorrectos.', 'mensaje');
  });
  await prueba('Origen distinto bloqueado en peticiones que modifican datos => 403', async () => {
    const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://sitio-malo.example' }, body: '{}' });
    igual(r.status, 403, 'estado');
  });
  await prueba('Las fotos privadas NO son accesibles como archivos públicos', async () => {
    for (const p of ['/media/sesiones/1/x.jpg', '/storage/sesiones/1/x.jpg', '/media/portafolio/../sesiones/1/x.jpg']) {
      const r = await fetch(base + p); if (r.status === 200) throw new Error('accesible: ' + p);
    }
  });
  await prueba('Ruta de API inexistente => 404 JSON', async () => { const r = await fetch(base + '/api/no-existe'); igual(r.status, 404, 'estado'); await r.json(); });
  console.log(fallos ? `\n${fallos} prueba(s) fallaron.` : '\nTodo en orden.');
  process.exit(fallos ? 1 : 0);
})();
