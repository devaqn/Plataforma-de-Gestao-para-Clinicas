const { Prisma } = require('@prisma/client');
const reportsRepository = require('./reports.repository');

const ZERO = new Prisma.Decimal(0);
const money = (d) => (d ?? ZERO).toFixed(2); // string "1234.56" na resposta

/**
 * Resolve a janela do mês em UTC. month é 1-12.
 * Retorna [start, end) onde end é o primeiro instante do mês seguinte.
 */
function monthRange(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  return { start, end };
}

/**
 * Relatório financeiro mensal consolidado da clínica.
 *
 * Para cada profissional:
 *   - faturado: soma do valor dos atendimentos concluídos
 *   - repasseTotal: soma do professionalShare (o que ele ganhou no mês)
 *   - repasseAReceber: professionalShare de pagamentos ainda não quitados
 *     (payment.paidAt == null) — quanto a clínica ainda deve repassar
 *   - repasseJaPago: complemento de repasseAReceber
 * E os totais da clínica (faturamento e o que fica com a clínica).
 */
async function monthly(requester, { year, month } = {}) {
  const now = new Date();
  const y = year ?? now.getUTCFullYear();
  const m = month ?? now.getUTCMonth() + 1;
  const { start, end } = monthRange(y, m);

  const appointments = await reportsRepository.findCompletedWithPayment(
    requester.clinicId, start, end
  );

  // Acumula por profissional
  const byProfessional = new Map();

  const totals = {
    faturado: ZERO,        // total faturado pela clínica
    repasseTotal: ZERO,    // total que vai para os profissionais
    clinica: ZERO,         // total que fica com a clínica
    repasseAReceber: ZERO, // repasse ainda pendente de pagamento
    atendimentos: 0,
  };

  for (const appt of appointments) {
    const key = appt.professional.id;
    if (!byProfessional.has(key)) {
      byProfessional.set(key, {
        professionalId: appt.professional.id,
        name: appt.professional.name,
        specialty: appt.professional.specialty,
        atendimentos: 0,
        faturado: ZERO,
        repasseTotal: ZERO,
        repasseAReceber: ZERO,
        repasseJaPago: ZERO,
      });
    }
    const row = byProfessional.get(key);

    // O Payment é a fonte de verdade do rateio; se por algum motivo não
    // existir, cai no valor do atendimento como faturamento sem repasse.
    const amount = appt.payment?.amount ?? appt.value;
    const profShare = appt.payment?.professionalShare ?? ZERO;
    const clinicShare = appt.payment?.clinicShare ?? amount;
    const pending = appt.payment && !appt.payment.paidAt;

    row.atendimentos += 1;
    row.faturado = row.faturado.plus(amount);
    row.repasseTotal = row.repasseTotal.plus(profShare);
    if (pending) row.repasseAReceber = row.repasseAReceber.plus(profShare);
    else row.repasseJaPago = row.repasseJaPago.plus(profShare);

    totals.atendimentos += 1;
    totals.faturado = totals.faturado.plus(amount);
    totals.repasseTotal = totals.repasseTotal.plus(profShare);
    totals.clinica = totals.clinica.plus(clinicShare);
    if (pending) totals.repasseAReceber = totals.repasseAReceber.plus(profShare);
  }

  return {
    period: { year: y, month: m },
    professionals: Array.from(byProfessional.values())
      .sort((a, b) => b.faturado.minus(a.faturado).toNumber())
      .map((r) => ({
        professionalId: r.professionalId,
        name: r.name,
        specialty: r.specialty,
        atendimentos: r.atendimentos,
        faturado: money(r.faturado),
        repasseTotal: money(r.repasseTotal),
        repasseAReceber: money(r.repasseAReceber),
        repasseJaPago: money(r.repasseJaPago),
      })),
    totals: {
      atendimentos: totals.atendimentos,
      faturado: money(totals.faturado),
      repasseTotal: money(totals.repasseTotal),
      clinica: money(totals.clinica),
      repasseAReceber: money(totals.repasseAReceber),
    },
  };
}

module.exports = { monthly };
