// Almacenamiento de imágenes en disco.
//   storage/portafolio -> foto original (sin recomprimir, RN-13) + miniatura. Es PÚBLICO.
//   storage/sesiones   -> fotos privadas de clientes. NUNCA se sirve como carpeta pública:
//                         solo a través de endpoints que comprueban que la foto es del cliente (RN de propiedad).
// El nombre del archivo lo genera el servidor (aleatorio); jamás se usa el nombre que manda el usuario.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { badRequest } = require('./util/errors');

const FORMATOS = { jpeg: 'jpg', png: 'png', webp: 'webp' };

function createStorage(config) {
  const sharp = require('sharp');
  const { portafolio, sesiones } = config.storage;

  const rid = () => crypto.randomBytes(16).toString('hex');

  // Comprueba que el archivo es una imagen REAL (no basta con la extensión): sharp lee la cabecera.
  async function inspect(buffer) {
    let meta;
    try { meta = await sharp(buffer, { failOn: 'error' }).metadata(); } catch { meta = null; }
    if (!meta || !FORMATOS[meta.format]) throw badRequest('El archivo no es una imagen válida. Formatos permitidos: JPG, PNG o WebP.', 'archivo');
    if (!meta.width || !meta.height || meta.width * meta.height > 100_000_000) throw badRequest('La imagen es demasiado grande en píxeles.', 'archivo');
    return meta;
  }

  async function ensureDirs() {
    await fs.mkdir(portafolio, { recursive: true });
    await fs.mkdir(sesiones, { recursive: true });
  }

  // Resuelve un nombre de archivo guardado a una ruta segura dentro de la carpeta base (evita "../")
  function safePath(base, name) {
    if (!/^[A-Za-z0-9_\-./]+$/.test(name) || name.includes('..')) throw badRequest('Ruta de archivo no válida.');
    const full = path.resolve(base, name);
    if (!full.startsWith(path.resolve(base) + path.sep)) throw badRequest('Ruta de archivo no válida.');
    return full;
  }

  return {
    inspect,
    ensureDirs,

    // Portafolio: conserva el archivo original sin recomprimirlo (RN-13) y genera aparte una miniatura para mostrar
    async savePortfolio(buffer) {
      const meta = await inspect(buffer);
      await ensureDirs();
      const id = rid();
      const ext = FORMATOS[meta.format];
      const archivo = `${id}.${ext}`, mini = `${id}_t.jpg`;
      await fs.writeFile(path.join(portafolio, archivo), buffer);
      const thumb = await sharp(buffer).rotate().resize({ width: 480, height: 600, fit: 'cover' }).jpeg({ quality: 74 }).toBuffer();
      await fs.writeFile(path.join(portafolio, mini), thumb);
      return { ruta_archivo: archivo, ruta_miniatura: mini, tamano_bytes: buffer.length };
    },

    // Sesión privada: se guarda la foto tal cual (para entregar al cliente en buena calidad) + miniatura
    async saveSession(idSesion, buffer) {
      const meta = await inspect(buffer);
      await ensureDirs();
      const dir = path.join(sesiones, String(Number(idSesion)));
      await fs.mkdir(dir, { recursive: true });
      const id = rid();
      const ext = FORMATOS[meta.format];
      const archivo = `${Number(idSesion)}/${id}.${ext}`, mini = `${Number(idSesion)}/${id}_t.jpg`;
      await fs.writeFile(path.join(sesiones, archivo), buffer);
      const thumb = await sharp(buffer).rotate().resize({ width: 480, height: 480, fit: 'cover' }).jpeg({ quality: 74 }).toBuffer();
      await fs.writeFile(path.join(sesiones, mini), thumb);
      return { ruta_archivo: archivo, ruta_miniatura: mini, tamano_bytes: buffer.length, formato: ext };
    },

    portfolioPath: (name) => safePath(portafolio, name),
    sessionPath: (name) => safePath(sesiones, name),

    async remove(kind, ...names) {
      const base = kind === 'portafolio' ? portafolio : sesiones;
      for (const n of names) {
        if (!n) continue;
        try { await fs.unlink(safePath(base, n)); } catch { /* ya no existía */ }
      }
    },
    async read(kind, name) {
      return fs.readFile(safePath(kind === 'portafolio' ? portafolio : sesiones, name));
    },
  };
}

module.exports = { createStorage };
