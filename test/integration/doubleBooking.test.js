/**
 * Prova, contra um Postgres DE VERDADE, que o advisory lock em
 * src/lib/advisoryLock.js realmente serializa duas requisições concorrentes
 * de agendamento para o mesmo profissional — a race condition que os testes
 * unitários (test/unit/conflictDetection.test.js) não conseguem provar,
 * porque lá o repository é mockado (não existe concorrência real de banco
 * pra testar).
 *
 * Precisa de DATABASE_URL apontando pra um Postgres alcançável e migrado
 * (`npx prisma migrate deploy`). Sem isso, os testes são pulados (não
 * falham) — rode `npm run test:integration` depois de subir um Postgres.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const prisma = require('../../src/lib/prisma');
const appointmentsService = require('../../src/modules/appointments/appointments.service');

let dbAvailable = false;
let clinicId;
let professionalId;
let patientId;

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbAvailable = true;
  } catch (err) {
    console.warn(
      '\n[test:integration] Postgres indisponível — pulando testes de integração.\n' +
      `                    (${err.message})\n` +
      '                    Rode contra um banco real (DATABASE_URL + prisma migrate deploy)\n' +
      '                    para provar de verdade a serialização do advisory lock.\n'
    );
    return;
  }

  const clinic = await prisma.clinic.create({ data: { name: '__test_clinic_integration__' } });
  clinicId = clinic.id;

  const professional = await prisma.user.create({
    data: {
      clinicId,
      name: 'Profissional de Teste',
      email: `test-prof-${Date.now()}@example.invalid`,
      passwordHash: 'x',
      role: 'PROFESSIONAL',
      active: true,
    },
  });
  professionalId = professional.id;

  const patient = await prisma.patient.create({
    data: { clinicId, name: 'Paciente de Teste', phone: '5511999998888' },
  });
  patientId = patient.id;
});

after(async () => {
  if (!dbAvailable) return;
  await prisma.payment.deleteMany({ where: { appointment: { clinicId } } });
  await prisma.appointment.deleteMany({ where: { clinicId } });
  await prisma.patient.deleteMany({ where: { clinicId } });
  await prisma.user.deleteMany({ where: { clinicId } });
  await prisma.clinic.delete({ where: { id: clinicId } });
  await prisma.$disconnect();
});

test('duas criações CONCORRENTES pro mesmo profissional/horário: só uma vence', async (t) => {
  if (!dbAvailable) { t.skip('Postgres indisponível neste ambiente'); return; }

  const requester = { clinicId, role: 'OWNER', id: 'n/a' };
  const datetime = new Date('2030-01-15T14:00:00Z').toISOString();
  const payload = {
    professionalId, patientId, datetime, durationMinutes: 60,
    paymentType: 'PARTICULAR', value: '100.00',
  };

  // Duas requisições literalmente ao mesmo tempo — é exatamente o cenário
  // de dois recepcionistas marcando pro mesmo profissional simultaneamente.
  const results = await Promise.allSettled([
    appointmentsService.create(requester, payload),
    appointmentsService.create(requester, payload),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');

  assert.equal(fulfilled.length, 1, 'exatamente uma das duas deveria ter sido criada');
  assert.equal(rejected.length, 1, 'a outra deveria ter sido rejeitada por conflito');
  assert.equal(rejected[0].reason.statusCode, 409);

  const inDb = await prisma.appointment.count({
    where: { clinicId, professionalId, datetime: new Date(datetime) },
  });
  assert.equal(inDb, 1, 'só pode existir 1 consulta gravada nesse horário — não 2 (duplo agendamento)');
});

test('depois que a primeira commita, uma segunda tentativa sequencial também é bloqueada', async (t) => {
  if (!dbAvailable) { t.skip('Postgres indisponível neste ambiente'); return; }

  const requester = { clinicId, role: 'OWNER', id: 'n/a' };
  const datetime = new Date('2030-01-16T09:00:00Z').toISOString();
  const payload = {
    professionalId, patientId, datetime, durationMinutes: 30,
    paymentType: 'PARTICULAR', value: '50.00',
  };

  await appointmentsService.create(requester, payload);
  await assert.rejects(
    () => appointmentsService.create(requester, payload),
    (err) => { assert.equal(err.statusCode, 409); return true; }
  );
});
