const paymentsRepository = require('./payments.repository');
const AppError = require('../../errors/AppError');

async function getByAppointment(requester, appointmentId) {
  const payment = await paymentsRepository.findByAppointment(requester.clinicId, appointmentId);
  if (!payment) throw AppError.notFound('Pagamento não encontrado para este atendimento');
  return payment;
}

/**
 * Registra o pagamento/repasse de um atendimento concluído: grava o método
 * e a data. Marcar paidAt move o repasse de "a receber" para "pago" no
 * relatório financeiro. Só o OWNER quita (garantido na rota).
 */
async function settle(requester, appointmentId, { method, paidAt }) {
  const payment = await getByAppointment(requester, appointmentId);
  return paymentsRepository.update(payment.id, {
    method,
    paidAt: paidAt ? new Date(paidAt) : new Date(),
  });
}

module.exports = { getByAppointment, settle };
