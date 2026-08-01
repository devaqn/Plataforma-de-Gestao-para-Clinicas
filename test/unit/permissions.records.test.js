const { test } = require('node:test');
const assert = require('node:assert/strict');

const recordsService = require('../../src/modules/records/records.service');
const recordsRepository = require('../../src/modules/records/records.repository');
const appointmentsRepository = require('../../src/modules/appointments/appointments.repository');
const {
  owner, receptionist, professional, otherProfessional, patient, makeAppointment,
} = require('../helpers/fixtures');

function assertForbidden(err) {
  assert.equal(err.statusCode, 403);
  return true;
}

const sampleRecord = {
  id: 'record-1',
  appointmentId: 'appt-1',
  patientId: patient.id,
  professionalId: professional.id,
  notes: 'texto livre',
};

test('records.service.list — recepção nunca acessa prontuário', async (t) => {
  await assert.rejects(() => recordsService.list(receptionist), assertForbidden);
});

test('records.service.list — profissional só vê os próprios; owner vê todos', async (t) => {
  await t.test('profissional: filtro forçado pro próprio id', async (t) => {
    const findMany = t.mock.method(recordsRepository, 'findMany', async () => []);
    t.mock.method(recordsRepository, 'count', async () => 0);
    await recordsService.list(professional, {});
    assert.equal(findMany.mock.callCount(), 1);
    assert.deepEqual(findMany.mock.calls[0].arguments[1], {
      patientId: undefined, professionalId: professional.id, skip: 0, take: 20,
    });
  });

  await t.test('owner: sem filtro de professionalId', async (t) => {
    const findMany = t.mock.method(recordsRepository, 'findMany', async () => []);
    t.mock.method(recordsRepository, 'count', async () => 0);
    await recordsService.list(owner, {});
    assert.deepEqual(findMany.mock.calls[0].arguments[1], {
      patientId: undefined, professionalId: undefined, skip: 0, take: 20,
    });
  });
});

test('records.service.getById — acesso por role', async (t) => {
  await t.test('recepção: rejeitada mesmo com o registro existindo', async (t) => {
    t.mock.method(recordsRepository, 'findById', async () => sampleRecord);
    await assert.rejects(() => recordsService.getById(receptionist, 'record-1'), assertForbidden);
  });

  await t.test('profissional dono: acessa', async (t) => {
    t.mock.method(recordsRepository, 'findById', async () => sampleRecord);
    const result = await recordsService.getById(professional, 'record-1');
    assert.equal(result.id, 'record-1');
  });

  await t.test('profissional que não é dono: rejeitado', async (t) => {
    t.mock.method(recordsRepository, 'findById', async () => sampleRecord);
    await assert.rejects(() => recordsService.getById(otherProfessional, 'record-1'), assertForbidden);
  });

  await t.test('owner: acessa prontuário de qualquer profissional', async (t) => {
    t.mock.method(recordsRepository, 'findById', async () => sampleRecord);
    const result = await recordsService.getById(owner, 'record-1');
    assert.equal(result.id, 'record-1');
  });

  await t.test('inexistente: 404', async (t) => {
    t.mock.method(recordsRepository, 'findById', async () => null);
    await assert.rejects(() => recordsService.getById(owner, 'nope'), (err) => {
      assert.equal(err.statusCode, 404);
      return true;
    });
  });
});

test('records.service.create — só quem atendeu (ou owner) registra', async (t) => {
  await t.test('recepção: rejeitada antes de tocar o repositório', async (t) => {
    const findById = t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment());
    await assert.rejects(
      () => recordsService.create(receptionist, { appointmentId: 'appt-1', notes: 'x' }),
      assertForbidden
    );
    assert.equal(findById.mock.callCount(), 0);
  });

  await t.test('atendimento inexistente: 400', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => null);
    await assert.rejects(
      () => recordsService.create(owner, { appointmentId: 'nope', notes: 'x' }),
      (err) => { assert.equal(err.statusCode, 400); return true; }
    );
  });

  await t.test('profissional tentando registrar atendimento de outro: rejeitado', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id }));
    await assert.rejects(
      () => recordsService.create(otherProfessional, { appointmentId: 'appt-1', notes: 'x' }),
      assertForbidden
    );
  });

  await t.test('atendimento já tem prontuário: 409', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id }));
    t.mock.method(recordsRepository, 'findByAppointment', async () => sampleRecord);
    await assert.rejects(
      () => recordsService.create(professional, { appointmentId: 'appt-1', notes: 'x' }),
      (err) => { assert.equal(err.statusCode, 409); return true; }
    );
  });

  await t.test('profissional dono: cria com patientId/professionalId herdados do atendimento (não do body)', async (t) => {
    const appt = makeAppointment({ professionalId: professional.id, patientId: 'patient-real' });
    t.mock.method(appointmentsRepository, 'findById', async () => appt);
    t.mock.method(recordsRepository, 'findByAppointment', async () => null);
    const create = t.mock.method(recordsRepository, 'create', async (clinicId, data) => ({ id: 'new-record', ...data }));

    // Mesmo que um patientId/professionalId "malicioso" viesse no body, a
    // assinatura do service só aceita appointmentId + notes — não há como
    // injetar aqui, mas o teste documenta a garantia.
    await recordsService.create(professional, { appointmentId: 'appt-1', notes: 'evoluiu bem' });

    assert.equal(create.mock.callCount(), 1);
    const [, data] = create.mock.calls[0].arguments;
    assert.equal(data.patientId, 'patient-real');
    assert.equal(data.professionalId, professional.id);
    assert.equal(data.notes, 'evoluiu bem');
  });
});
