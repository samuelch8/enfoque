// "npm run import:fotos": carga al portafolio las fotos de la carpeta fotos-felix/ (una subcarpeta por categoría).
// Cada foto se guarda tal cual (original) y se crea su miniatura.
// Uso:  npm run import:fotos            (omite si el portafolio ya tiene fotos)
//       npm run import:fotos -- --forzar (agrega aunque ya haya fotos)
//       npm run import:fotos -- --reemplazar (borra las fotos del portafolio y las vuelve a cargar)
const fs = require('node:fs');
const path = require('node:path');
const { boot } = require('./_boot');

const CARPETAS = { retrato: 'Retrato', boudoir: 'Boudoir', conceptual: 'Fotografía conceptual', proyectos: 'Proyectos' };
// Cuántas fotos de cada carpeta se marcan como destacadas en el inicio (máximo 6 en total)
const DESTACADAS = { retrato: 2, boudoir: 1, conceptual: 1, proyectos: 2 };

async function main() {
  const reemplazar = process.argv.includes('--reemplazar');
  const forzar = process.argv.includes('--forzar') || reemplazar;
  const base = path.join(__dirname, '..', 'fotos-felix');
  if (!fs.existsSync(base)) { console.error('No existe la carpeta fotos-felix/. Colócala junto a package.json.'); process.exit(1); }
  const { db, services } = await boot();
  if (reemplazar) {
    const viejas = await services.portafolio.listAdmin();
    for (const f of viejas) await services.portafolio.remove(f.id);
    console.log(`Se borraron ${viejas.length} fotos anteriores del portafolio.`);
  }
  const existentes = (await services.portafolio.listAdmin()).length;
  if (existentes > 0 && !forzar) { console.log(`El portafolio ya tiene ${existentes} fotos. Usa --forzar para agregar más.`); await db.close(); return; }

  let total = 0, fallos = 0;
  for (const [carpeta, nombreCat] of Object.entries(CARPETAS)) {
    const dir = path.join(base, carpeta);
    if (!fs.existsSync(dir)) { console.log(`(sin carpeta ${carpeta})`); continue; }
    const cat = await services.repos.categorias.byNombre(nombreCat);
    if (!cat) { console.log(`Falta la categoría "${nombreCat}". Corre npm run seed primero.`); continue; }
    const archivos = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
    let n = 0;
    for (const a of archivos) {
      n++;
      try {
        await services.portafolio.create({
          idCategoria: cat.id_categoria, titulo: `${nombreCat} ${String(n).padStart(2, '0')}`,
          buffer: fs.readFileSync(path.join(dir, a)), destacada: n <= (DESTACADAS[carpeta] || 0), visible: true,
        });
        total++; process.stdout.write('.');
      } catch (e) { fallos++; console.log(`\n  ${carpeta}/${a}: ${e.message}`); }
    }
    console.log(` ${nombreCat}: ${n} fotos`);
  }
  console.log(`\nListo: ${total} fotos importadas, ${fallos} con error.`);
  await db.close();
}

main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
