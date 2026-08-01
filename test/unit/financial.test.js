const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Prisma } = require('@prisma/client');

const appointmentsService = require('../../src/modules/appointments/appointments.service');
const appointmentsRepository = require('../../src/modules/appointments/appointments.repository');
const usersRepository = require('../../src/modules/users/users.repository');
const { owner, professional, makeAppointment } = require('../helpers/fixtures');

/**
 * Monta os mocks comuns ao completar um atendimento (setStatus -> COMPLETED):
 * findById do atendimento, findById do profissional (com a comissão dada) e
 * completeWithPayment (a função de repository que faz a transação real) —
 * capturamos os argumentos passados a ela pra inspecionar o rateio calculado.
 * Mockar no limite do repository (não em prisma.* bruto) evita depender dos
 * internals de inicialização lazy do PrismaClient, que só populam os
 * métodos de verdade depois de uma conexão real com o banco.
 */
function mockCompletion(t, { value, commissionPercent, appointmentStatus = 'SCHEDULED' }) {
  t.mock.method(appointmentsRepository, 'findById', async () =>
    makeAppointment({ status: appointmentStatus, value: new Prisma.Decimal(value) }));
  t.mock.method(usersRepository, 'findById', async () => ({
    ...professional,
    commissionPercent: commissionPercent === null ? null : new Prisma.Decimal(commissionPercent),
  }));
  const completeWithPayment = t.mock.method(appointmentsRepository, 'completeWithPayment', async () => {});
  return { completeWithPayment };
}

test('completar atendimento gera Payment com rateio correto (valores exatos, sem arredondamento)', async (t) => {
  const { completeWithPayment } = mockCompletion(t, { value: '100.00', commissionPercent: '50' });
  await appointmentsService.setStatus(owner, 'appt-1', 'COMPLETED');

  const [, paymentData] = completeWithPayment.mock.calls[0].arguments;
  assert.equal(paymentData.professionalShare.toString(), '50');
  assert.equal(paymentData.clinicShare.toString(), '50');
  assert.equal(paymentData.amount.toString(), '100');
});

test('commissionPercent null é tratado como 0% (tudo fica com a clínica)', async (t) => {
  const { completeWithPayment } = mockCompletion(t, { value: '300.00', commissionPercent: null });
  await appointmentsService.setStatus(owner, 'appt-1', 'COMPLETED');

  const [, paymentData] = completeWithPayment.mock.calls[0].arguments;
  assert.equal(paymentData.professionalShare.toString(), '0');
  assert.equal(paymentData.clinicShare.toString(), '300');
});

test('arredondamento de professionalShare fica em 2 casas (ROUND_HALF_UP)', async (t) => {
  // 100.00 * 1.125% = 1.125 -> empate na 3a casa decimal, arredonda pra cima -> 1.13
  const { completeWithPayment } = mockCompletion(t, { value: '100.00', commissionPercent: '1.125' });
  await appointmentsService.setStatus(owner, 'appt-1', 'COMPLETED');

  const [, paymentData] = completeWithPayment.mock.calls[0].arguments;
  assert.equal(paymentData.professionalShare.toString(), '1.13');
  assert.equal(paymentData.clinicShare.toString(), '98.87');
});

test('commissionPercentApplied congela o percentual usado no momento da conclusão', async (t) => {
  const { completeWithPayment } = mockCompletion(t, { value: '200.00', commissionPercent: '37.5' });
  await appointmentsService.setStatus(owner, 'appt-1', 'COMPLETED');

  const [, paymentData] = completeWithPayment.mock.calls[0].arguments;
  assert.equal(paymentData.commissionPercentApplied.toString(), '37.5');
});

test('invariante: professionalShare + clinicShare === value, em vários casos', async (t) => {
  const cases = [
    ['99.99', '33'],
    ['10.00', '12.345'],
    ['0.01', '50'],
    ['1234.56', '17.3'],
    ['300.00', '100'],
  ];

  for (const [value, commissionPercent] of cases) {
    await t.test(`value=${value} commissionPercent=${commissionPercent}`, async (t) => {
      const { completeWithPayment } = mockCompletion(t, { value, commissionPercent });
      await appointmentsService.setStatus(owner, 'appt-1', 'COMPLETED');
      const [, paymentData] = completeWithPayment.mock.calls[0].arguments;
      const sum = paymentData.professionalShare.plus(paymentData.clinicShare);
      assert.equal(sum.toString(), new Prisma.Decimal(value).toString());
    });
  }
});

test('só COMPLETED gera Payment — outras transições não chamam completeWithPayment', async (t) => {
  t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ status: 'SCHEDULED' }));
  t.mock.method(appointmentsRepository, 'update', async () => {});
  const completeWithPayment = t.mock.method(appointmentsRepository, 'completeWithPayment', async () => {});

  await appointmentsService.setStatus(owner, 'appt-1', 'CANCELLED');

  assert.equal(completeWithPayment.mock.callCount(), 0);
});
