// Ensambla todos los servicios con sus dependencias (inyección de dependencias manual).
// En las pruebas se pasan piezas falsas (reloj fijo, base SQLite); en producción, las reales.
const { createRepos } = require('../repositories');
const { createAuthService } = require('./auth');
const { createClientesService } = require('./clientes');
const { createCategoriasService } = require('./categorias');
const { createSesionesService } = require('./sesiones');
const { createPagosService } = require('./pagos');
const { createFotosSesionService } = require('./fotosSesion');
const { createPortafolioService } = require('./portafolio');
const { createPanelService } = require('./panel');

function createServices({ db, config, clock, hasher, tokens, storage }) {
  const repos = createRepos(db);
  return {
    repos,
    auth: createAuthService({ repos, clock, hasher, tokens }),
    clientes: createClientesService({ db, repos, hasher }),
    categorias: createCategoriasService({ repos }),
    sesiones: createSesionesService({ repos, clock }),
    pagos: createPagosService({ db, repos, clock }),
    fotosSesion: createFotosSesionService({ repos, storage, config }),
    portafolio: createPortafolioService({ repos, storage, config }),
    panel: createPanelService({ repos, clock }),
  };
}

module.exports = { createServices };
