// Errores con código HTTP. Los servicios los lanzan y el middleware de errores los convierte en respuestas.
class HttpError extends Error {
  constructor(status, message, campo = null) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.campo = campo;
  }
}

const badRequest = (msg, campo) => new HttpError(400, msg, campo);
const unauthorized = (msg = 'Inicia sesión para continuar.') => new HttpError(401, msg);
const forbidden = (msg = 'No tienes permiso para esta acción.') => new HttpError(403, msg);
const notFound = (msg = 'No se encontró lo que buscas.') => new HttpError(404, msg);
const conflict = (msg, campo) => new HttpError(409, msg, campo);

// Traduce errores de la base de datos (violaciones de UNIQUE, llaves foráneas, CHECK) a mensajes claros.
function translateDbError(err) {
  if (err instanceof HttpError) return err;
  const msg = String((err && err.message) || '');
  const num = err && (err.number || (err.originalError && err.originalError.info && err.originalError.info.number));
  if (num === 2627 || num === 2601 || /UNIQUE constraint failed/i.test(msg)) {
    return conflict('Ya existe un registro con esos datos.');
  }
  if (num === 547 || /FOREIGN KEY constraint failed/i.test(msg)) {
    return conflict('No se puede completar la acción porque hay datos relacionados.');
  }
  if (/CHECK constraint failed/i.test(msg)) {
    return badRequest('Los datos no cumplen las reglas del sistema.');
  }
  return err;
}

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict, translateDbError };
