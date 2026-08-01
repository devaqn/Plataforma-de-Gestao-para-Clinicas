const appointmentsService = require('../appointments/appointments.service');
const reportsService = require('../reports/reports.service');
const env = require('../../config/env');
const { dayRangeInZone, zonedDateString } = require('../../lib/timezone');
const { MAX_PAGE_SIZE } = require('../../lib/pagination');

/**
 * Monta o painel conforme o papel do usuário — a mesma rota, respostas
 * diferentes. Reaproveita os services (que já aplicam escopo por tenant e
 * por role), então nada de dado sensível vaza aqui.
 *
 * - OWNER: agenda do dia (clínica toda) + resumo financeiro do mês
 * - RECEPTIONIST: agenda do dia (clínica toda), sem financeiro
 * - PROFESSIONAL: só a própria agenda do dia (o service filtra pelo id)
 */
async function overview(requester) {
  const now = new Date();
  const { start, end } = dayRangeInZone(now, env.defaultTimezone);
  // pageSize no máximo: o painel do dia precisa de TODOS os atendimentos de
  // hoje, não uma página — 100 é folgado pra 3-8 profissionais num único dia.
  const dayQuery = { from: start.toISOString(), to: end.toISOString(), pageSize: MAX_PAGE_SIZE };

  // appointmentsService.list já restringe o PROFESSIONAL à própria agenda
  const { data: todays } = await appointmentsService.list(requester, dayQuery);

  const base = {
    role: requester.role,
    date: zonedDateString(now, env.defaultTimezone),
    appointments: todays,
    summary: summarize(todays),
  };

  if (requester.role === 'OWNER') {
    base.finance = await reportsService.monthly(requester); // mês corrente
  }

  return base;
}

/** Contadores rápidos por status para os cards do topo do painel. */
function summarize(appointments) {
  const counts = { SCHEDULED: 0, CONFIRMED: 0, COMPLETED: 0, NO_SHOW: 0, CANCELLED: 0 };
  for (const a of appointments) counts[a.status] += 1;
  return { total: appointments.length, byStatus: counts };
}

module.exports = { overview };
