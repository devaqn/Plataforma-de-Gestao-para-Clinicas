const prisma = require('../../lib/prisma');

/**
 * Atendimentos concluídos (COMPLETED) da clínica dentro da janela [start, end),
 * já com o Payment e dados do profissional. Base do relatório financeiro.
 *
 * O volume de uma clínica pequena (3-8 profissionais) é baixo, então
 * agregamos em memória no service — mais legível que SQL de agregação e
 * preserva a precisão de Decimal.
 */
function findCompletedWithPayment(clinicId, start, end) {
  return prisma.appointment.findMany({
    where: {
      clinicId,
      status: 'COMPLETED',
      datetime: { gte: start, lt: end },
    },
    select: {
      id: true,
      datetime: true,
      value: true,
      paymentType: true,
      professional: { select: { id: true, name: true, specialty: true } },
      payment: {
        select: {
          amount: true,
          professionalShare: true,
          clinicShare: true,
          paidAt: true,
          method: true,
        },
      },
    },
    orderBy: { datetime: 'asc' },
  });
}

module.exports = { findCompletedWithPayment };
