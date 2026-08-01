const { test } = require('node:test');
const assert = require('node:assert/strict');

const appointmentsService = require('../../src/modules/appointments/appointments.service');
const appointmentsRepository = require('../../src/modules/appointments/appointments.repository');
const { CLINIC_ID, professional } = require('../helpers/fixtures');

// Consulta existente de referência: 10:00–11:00 UTC (durationMinutes=60)
const EXISTING = { id: 'existing-1', datetime: new Date('2026-08-01T10:00:00Z'), durationMinutes: 60 };

async function checkConflict(t, candidateStart, candidateDurationMinutes, nearby = [EXISTING]) {
  t.mock.method(appointmentsRepository, 'findActiveInWindow', async () => nearby);
  try {
    await appointmentsService.assertNoConflict(
      CLINIC_ID, professional.id, candidateStart, candidateDurationMinutes
    );
    return null; // sem conflito
  } catch (err) {
    return err;
  }
}

test('candidato terminando exatamente quando o existente começa: SEM conflito (encostar é permitido)', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T09:00:00Z'), 60); // 09:00–10:00
  assert.equal(err, null);
});

test('candidato começando exatamente quando o existente termina: SEM conflito', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T11:00:00Z'), 60); // 11:00–12:00
  assert.equal(err, null);
});

test('sobreposição parcial no início: conflito (409)', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T09:30:00Z'), 60); // 09:30–10:30
  assert.ok(err);
  assert.equal(err.statusCode, 409);
});

test('sobreposição parcial no fim: conflito (409)', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T10:30:00Z'), 60); // 10:30–11:30
  assert.ok(err);
  assert.equal(err.statusCode, 409);
});

test('candidato contém totalmente o existente: conflito', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T09:30:00Z'), 120); // 09:30–11:30
  assert.ok(err);
});

test('candidato totalmente contido no existente: conflito', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T10:15:00Z'), 30); // 10:15–10:45
  assert.ok(err);
});

test('candidato idêntico ao existente: conflito', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T10:00:00Z'), 60);
  assert.ok(err);
});

test('agenda vazia: sem conflito', async (t) => {
  const err = await checkConflict(t, new Date('2026-08-01T10:00:00Z'), 60, []);
  assert.equal(err, null);
});

test('excludeId é repassado ao repositório (usado na remarcação, pra não colidir consigo mesma)', async (t) => {
  const findActiveInWindow = t.mock.method(appointmentsRepository, 'findActiveInWindow', async () => []);
  await appointmentsService.assertNoConflict(
    CLINIC_ID, professional.id, new Date('2026-08-01T10:00:00Z'), 60, 'appt-being-edited'
  );
  const args = findActiveInWindow.mock.calls[0].arguments;
  assert.equal(args[4], 'appt-being-edited');
});
