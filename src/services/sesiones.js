// Sesiones fotográficas: agenda, reglas de fechas, cruces de horario y cambios de estado.
const v = require('../util/validators');
const { badRequest, notFound, conflict, forbidden } = require('../util/errors');
const { addMinutes, addDays, nextMonthStart } = require('../util/time');

const ESTADOS = ['Programada', 'Realizada', 'Cancelada'];

function createSesionesService({ repos, clock }) {
  const publico = (s) => ({
    id: s.id_sesion, idCliente: s.id_cliente, idCategoria: s.id_categoria,
    cliente: `${s.cliente_nombre} ${s.cliente_apellidos}`, categoria: s.categoria_nombre,
    inicio: String(s.fecha_hora_inicio).slice(0, 19), duracionMin: s.duracion_min, lugar: s.lugar,
    estado: s.estado, precioTotal: Number(s.precio_total), totalPagado: Number(s.total_pagado),
    saldo: Number(s.saldo), estadoPago: s.estado_pago, totalFotos: s.total_fotos, notas: s.notas,
  });

  // RN: dos sesiones programadas no pueden cruzarse en el tiempo. Se comparan los rangos [inicio, fin).
  async function validarCruce(inicio, duracion, excluirId = null) {
    const fin = addMinutes(inicio, duracion);
    // Una sesión previa puede durar hasta 12 horas, por eso se mira 720 minutos antes
    const candidatas = await repos.sesiones.programadasEntre(addMinutes(inicio, -720), fin, excluirId);
    const choca = candidatas.find((o) => {
      const oi = String(o.fecha_hora_inicio).slice(0, 19);
      const of = addMinutes(oi, o.duracion_min);
      return inicio < of && oi < fin;
    });
    if (choca) throw conflict('Ese horario se cruza con otra sesión programada.', 'inicio');
  }

  async function validarCatalogos(idCliente, idCategoria) {
    const cliente = await repos.clientes.byId(idCliente);
    if (!cliente) throw badRequest('El cliente seleccionado no existe.', 'idCliente');
    if (!cliente.activo) throw badRequest('El cliente está desactivado: no se le pueden agendar sesiones.', 'idCliente');
    const cat = await repos.categorias.byId(idCategoria);
    if (!cat) throw badRequest('La categoría seleccionada no existe.', 'idCategoria');
    if (!cat.activa) throw badRequest('La categoría seleccionada está desactivada.', 'idCategoria');
  }

  function datos(body) {
    return {
      idCliente: v.positiveId(body.idCliente, 'idCliente'),
      idCategoria: v.positiveId(body.idCategoria, 'idCategoria'),
      inicio: v.dateTime(body.inicio, { campo: 'inicio', label: 'La fecha y hora de inicio' }),
      duracionMin: v.integer(body.duracionMin, { campo: 'duracionMin', label: 'La duración (minutos)', min: 15, max: 720 }),
      lugar: v.text(body.lugar, { campo: 'lugar', label: 'El lugar', max: 150 }),
      precioTotal: v.money(body.precioTotal, { campo: 'precioTotal', label: 'El precio', min: 0 }),
      notas: v.text(body.notas, { campo: 'notas', label: 'Las notas', max: 500 }),
    };
  }

  return {
    async list(q = {}) {
      const estado = q.estado ? v.oneOf(q.estado, ESTADOS, { campo: 'estado', label: 'El estado' }) : null;
      let desde = null, hasta = null;
      if (q.mes) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q.mes)) throw badRequest('El mes debe tener el formato AAAA-MM.', 'mes');
        desde = `${q.mes}-01T00:00:00`; hasta = nextMonthStart(q.mes);
      }
      const idCliente = q.idCliente ? v.positiveId(q.idCliente, 'idCliente') : null;
      return (await repos.sesiones.list({ idCliente, estado, desde, hasta })).map(publico);
    },

    async get(id) {
      const s = await repos.sesiones.byId(v.positiveId(id));
      if (!s) throw notFound('Sesión no encontrada.');
      return publico(s);
    },

    async create(body) {
      const d = datos(body || {});
      // RN-12: una sesión nueva es Programada (fecha futura) o, para registrar trabajos anteriores, Realizada (fecha pasada)
      const estado = body && body.estado ? v.oneOf(body.estado, ['Programada', 'Realizada'], { campo: 'estado', label: 'El estado' }) : 'Programada';
      const pasada = d.inicio <= clock.nowIso();
      if (estado === 'Programada' && pasada) throw badRequest('La fecha y hora de la sesión debe ser futura.', 'inicio');
      if (estado === 'Realizada' && !pasada) throw badRequest('Una sesión realizada debe tener fecha y hora pasadas.', 'inicio');
      await validarCatalogos(d.idCliente, d.idCategoria);
      if (estado === 'Programada') await validarCruce(d.inicio, d.duracionMin); // RN-05 aplica solo entre sesiones programadas
      const id = await repos.sesiones.create({
        id_cliente: d.idCliente, id_categoria: d.idCategoria, fecha_hora_inicio: d.inicio, duracion_min: d.duracionMin,
        lugar: d.lugar, estado, precio_total: d.precioTotal, notas: d.notas,
      });
      return this.get(id);
    },

    // Solo se puede editar una sesión "Programada"
    async update(id, body) {
      const s = await repos.sesiones.raw(v.positiveId(id));
      if (!s) throw notFound('Sesión no encontrada.');
      if (s.estado !== 'Programada') throw conflict('Solo se pueden editar sesiones programadas.');
      const d = datos(body || {});
      if (d.inicio <= clock.nowIso()) throw badRequest('La fecha y hora de la sesión debe ser futura.', 'inicio');
      await validarCatalogos(d.idCliente, d.idCategoria);
      await validarCruce(d.inicio, d.duracionMin, s.id_sesion);
      const pagado = await repos.pagos.totalSesion(s.id_sesion);
      if (d.precioTotal < pagado) throw badRequest(`El precio no puede ser menor que lo ya pagado (${pagado}).`, 'precioTotal');
      await repos.sesiones.update(s.id_sesion, {
        id_cliente: d.idCliente, id_categoria: d.idCategoria, fecha_hora_inicio: d.inicio, duracion_min: d.duracionMin,
        lugar: d.lugar, precio_total: d.precioTotal, notas: d.notas,
      });
      return this.get(s.id_sesion);
    },

    // Programada -> Realizada | Cancelada. Realizada y Cancelada son finales (RN de estados).
    async cambiarEstado(id, nuevo) {
      const s = await repos.sesiones.raw(v.positiveId(id));
      if (!s) throw notFound('Sesión no encontrada.');
      v.oneOf(nuevo, ['Realizada', 'Cancelada'], { campo: 'estado', label: 'El estado' });
      if (s.estado !== 'Programada') throw conflict(`Una sesión ${s.estado.toLowerCase()} ya no puede cambiar de estado.`);
      if (nuevo === 'Realizada' && String(s.fecha_hora_inicio).slice(0, 19) > clock.nowIso()) {
        throw badRequest('No se puede marcar como realizada una sesión que aún no ha empezado.', 'estado');
      }
      if (nuevo === 'Cancelada' && (await repos.pagos.totalSesion(s.id_sesion)) > 0) {
        throw conflict('La sesión ya tiene pagos registrados: no se puede cancelar.');
      }
      await repos.sesiones.update(s.id_sesion, { estado: nuevo });
      return this.get(s.id_sesion);
    },

    // Para el área del cliente: SOLO sus sesiones, y 403 si pide una ajena (RN de propiedad)
    async listDeCliente(idCliente) {
      return (await repos.sesiones.list({ idCliente })).map(publico);
    },
    async getDeCliente(idCliente, idSesion) {
      const s = await repos.sesiones.byId(v.positiveId(idSesion));
      if (!s) throw notFound('Sesión no encontrada.');
      if (s.id_cliente !== idCliente) throw forbidden('No tienes permiso para ver esa sesión.');
      return publico(s);
    },
  };
}

module.exports = { createSesionesService, ESTADOS };
