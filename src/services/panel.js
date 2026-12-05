// Resumen del panel del administrador (RF de dashboard). Las sesiones canceladas no cuentan en los totales.
const { nextMonthStart } = require('../util/time');

function createPanelService({ repos, clock }) {
  return {
    async resumen(mes) {
      const hoy = clock.nowIso();
      const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(mes || '') ? mes : clock.today().slice(0, 7);
      const r = await repos.panel.resumen(`${ym}-01T00:00:00`, nextMonthStart(ym), hoy);
      return {
        mes: ym,
        clientesActivos: r.clientesActivos,
        sesionesMes: r.sesionesMes,
        facturadoMes: r.facturadoMes,
        cobradoMes: r.cobradoMes,
        pendienteMes: Math.round((r.facturadoMes - r.cobradoMes) * 100) / 100,
        saldoPendienteTotal: r.saldoPendienteTotal,
        proximas: r.proximas.map((s) => ({
          id: s.id_sesion, cliente: `${s.cliente_nombre} ${s.cliente_apellidos}`, categoria: s.categoria_nombre,
          inicio: String(s.fecha_hora_inicio).slice(0, 19), lugar: s.lugar, estadoPago: s.estado_pago,
        })),
      };
    },
  };
}

module.exports = { createPanelService };
