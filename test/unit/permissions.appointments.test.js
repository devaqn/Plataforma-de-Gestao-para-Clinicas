const { test } = require('node:test');
const assert = require('node:assert/strict');

const appointmentsService = require('../../src/modules/appointments/appointments.service');
const appointmentsRepository = require('../../src/modules/appointments/appointments.repository');
const {
  owner, receptionist, professional, otherProfessional, makeAppointment,
} = require('../helpers/fixtures');

function assertStatusCode(expected) {
  return (err) => {
    assert.equal(err.statusCode, expected);
    return true;
  };
}

test('appointments.service.list — profissional só enxerga a própria agenda', async (t) => {
  await t.test('profissional: filtro professionalId forçado pro próprio id, mesmo tentando outro', async (t) => {
    const findMany = t.mock.method(appointmentsRepository, 'findMany', async () => []);
    t.mock.method(appointmentsRepository, 'count', async () => 0);
    await appointmentsService.list(professional, { professionalId: otherProfessional.id });
    const [, filters] = findMany.mock.calls[0].arguments;
    assert.equal(filters.professionalId, professional.id);
  });

  await t.test('recepção: filtro passa como veio (sem restrição)', async (t) => {
    const findMany = t.mock.method(appointmentsRepository, 'findMany', async () => []);
    t.mock.method(appointmentsRepository, 'count', async () => 0);
    await appointmentsService.list(receptionist, { professionalId: otherProfessional.id });
    const [, filters] = findMany.mock.calls[0].arguments;
    assert.equal(filters.professionalId, otherProfessional.id);
  });

  await t.test('owner: sem filtro nenhum também é permitido (vê tudo)', async (t) => {
    const findMany = t.mock.method(appointmentsRepository, 'findMany', async () => []);
    t.mock.method(appointmentsRepository, 'count', async () => 0);
    await appointmentsService.list(owner, {});
    const [, filters] = findMany.mock.calls[0].arguments;
    assert.equal(filters.professionalId, undefined);
  });
});

test('appointments.service.getById — profissional preso à própria agenda', async (t) => {
  await t.test('profissional dono: acessa', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id }));
    const appt = await appointmentsService.getById(professional, 'appt-1');
    assert.equal(appt.id, 'appt-1');
  });

  await t.test('profissional de outra consulta: rejeitado', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id }));
    await assert.rejects(() => appointmentsService.getById(otherProfessional, 'appt-1'), assertStatusCode(403));
  });

  await t.test('recepção: acessa qualquer consulta', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id }));
    const appt = await appointmentsService.getById(receptionist, 'appt-1');
    assert.equal(appt.id, 'appt-1');
  });
});

test('appointments.service.setStatus — matriz role × status', async (t) => {
  await t.test('recepção não pode marcar COMPLETED', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ status: 'SCHEDULED' }));
    await assert.rejects(
      () => appointmentsService.setStatus(receptionist, 'appt-1', 'COMPLETED'),
      assertStatusCode(403)
    );
  });

  await t.test('recepção pode marcar CONFIRMED', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ status: 'SCHEDULED' }));
    t.mock.method(appointmentsRepository, 'update', async () => {});
    const appt = await appointmentsService.setStatus(receptionist, 'appt-1', 'CONFIRMED');
    assert.equal(appt.status, 'SCHEDULED'); // findById mock não muda; só confere que não lançou
  });

  await t.test('profissional não pode marcar CONFIRMED (só COMPLETED/NO_SHOW)', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id, status: 'SCHEDULED' }));
    await assert.rejects(
      () => appointmentsService.setStatus(professional, 'appt-1', 'CONFIRMED'),
      assertStatusCode(403)
    );
  });

  await t.test('profissional não pode agir na consulta de outro profissional', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ professionalId: professional.id, status: 'SCHEDULED' }));
    await assert.rejects(
      () => appointmentsService.setStatus(otherProfessional, 'appt-1', 'COMPLETED'),
      assertStatusCode(403)
    );
  });

  await t.test('owner pode marcar qualquer status permitido pela transição', async (t) => {
    t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ status: 'SCHEDULED' }));
    t.mock.method(appointmentsRepository, 'update', async () => {});
    await appointmentsService.setStatus(owner, 'appt-1', 'CANCELLED');
    // não lançou = suficiente pra este teste (a matriz de transição tem teste dedicado)
  });
});

test('appointments.service.setStatus — status finais não aceitam nova transição', async (t) => {
  for (const finalStatus of ['COMPLETED', 'NO_SHOW', 'CANCELLED']) {
    await t.test(`${finalStatus} -> CONFIRMED é rejeitado (409)`, async (t) => {
      t.mock.method(appointmentsRepository, 'findById', async () => makeAppointment({ status: finalStatus }));
      await assert.rejects(
        () => appointmentsService.setStatus(owner, 'appt-1', 'CONFIRMED'),
        assertStatusCode(409)
      );
    });
  }
});
