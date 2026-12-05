// Pagos de una sesión. El estado (Pendiente / Parcial / Pagado) NO se guarda: lo calcula la vista vw_SesionPago.
const v = require('../util/validators');
const { notFound, conflict, forbidden, badRequest } = require('../util/errors');

const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro'];

function createPagosService({ db, repos, clock }) {
  const publico = (p) => ({
    id: p.id_pago, idSesion: p.id_sesion, monto: Number(p.monto), fecha: p.fecha_pago, metodo: p.metodo, referencia: p.referencia,
  });

  async function resumen(idSesion) {
    const s = await repos.sesiones.byId(idSesion);
    return { precioTotal: Number(s.precio_total), totalPagado: Number(s.total_pagado), saldo: Number(s.saldo), estadoPago: s.estado_pago };
  }

  return {
    async list(idSesion) {
      const id = v.positiveId(idSesion);
      if (!(await repos.sesiones.raw(id))) throw notFound('Sesión no encontrada.');
      return { pagos: (await repos.pagos.bySesion(id)).map(publico), resumen: await resumen(id) };
    },

    async create(idSesion, body) {
      const id = v.positiveId(idSesion);
      const monto = v.money(body && body.monto, { campo: 'monto', label: 'El monto', min: 0, exclusiveMin: true });
      const metodo = v.oneOf(body && body.metodo, METODOS, { campo: 'metodo', label: 'El método de pago' });
      const referencia = v.text(body && body.referencia, { campo: 'referencia', label: 'La referencia', max: 80 });
      const fecha = body && body.fecha ? v.date(body.fecha, { campo: 'fecha', label: 'La fecha del pago' }) : clock.today();
      if (fecha > clock.today()) throw badRequest('La fecha del pago no puede ser futura.', 'fecha');

      // La revisión del saldo y el registro del pago van en UNA transacción: dos pagos simultáneos no pueden pasarse del precio
      const pagoId = await db.transaction(async (tx) => {
        const r = require('../repositories').createRepos(tx);
        const s = await r.sesiones.raw(id);
        if (!s) throw notFound('Sesión no encontrada.');
        if (s.estado === 'Cancelada') throw conflict('No se pueden registrar pagos en una sesión cancelada.');
        const pagado = await r.pagos.totalSesion(id);
        const saldo = Math.round((Number(s.precio_total) - pagado) * 100) / 100;
        if (monto > saldo) throw badRequest(`El monto supera el saldo pendiente (${saldo}).`, 'monto');
        return r.pagos.create({ id_sesion: id, monto, fecha_pago: fecha, metodo, referencia });
      });
      return { pago: publico(await repos.pagos.byId(pagoId)), resumen: await resumen(id) };
    },

    // Para el cliente: solo los pagos de SUS sesiones
    async listDeCliente(idCliente, idSesion) {
      const id = v.positiveId(idSesion);
      const s = await repos.sesiones.raw(id);
      if (!s) throw notFound('Sesión no encontrada.');
      if (s.id_cliente !== idCliente) throw forbidden('No tienes permiso para ver esos pagos.');
      return { pagos: (await repos.pagos.bySesion(id)).map(publico), resumen: await resumen(id) };
    },
  };
}

module.exports = { createPagosService, METODOS };
