const { test } = require('node:test');
const assert = require('node:assert/strict');

const { dayRangeInZone, zonedDateString, timezoneOffsetMinutes } = require('../../src/lib/timezone');

test('timezoneOffsetMinutes — America/Sao_Paulo é sempre UTC-3 (sem horário de verão desde 2019)', () => {
  const instant = new Date('2026-07-31T02:50:00Z');
  assert.equal(timezoneOffsetMinutes('America/Sao_Paulo', instant), -180);
});

test('timezoneOffsetMinutes — UTC é sempre 0', () => {
  // Data fixa (não `new Date()`) por determinismo: milissegundos != .000
  // fariam o offset reconstruído via Intl (que só tem resolução de segundo)
  // cair em -0 em vez de 0 — equivalente na prática (Object.is(-0,0) só
  // importa pra assert estrito), mas o teste deve ser determinístico.
  assert.equal(timezoneOffsetMinutes('UTC', new Date('2026-07-30T12:00:00.000Z')), 0);
});

test('dayRangeInZone — perto da meia-noite em São Paulo não vaza pro dia errado', () => {
  // 30/jul/2026 23:50 em SP (UTC-3) = 31/jul 02:50 UTC — é isso que quebraria
  // com Date local do servidor se o servidor rodasse em UTC.
  const late = new Date('2026-07-31T02:50:00Z');
  const { start, end } = dayRangeInZone(late, 'America/Sao_Paulo');
  assert.equal(start.toISOString(), '2026-07-30T03:00:00.000Z');
  assert.equal(end.toISOString(), '2026-07-31T03:00:00.000Z');
});

test('dayRangeInZone — vira mês corretamente', () => {
  const lastDayOfJan = new Date('2026-02-01T02:50:00Z'); // 31/jan 23:50 em SP
  const { end } = dayRangeInZone(lastDayOfJan, 'America/Sao_Paulo');
  assert.equal(end.toISOString(), '2026-02-01T03:00:00.000Z');
});

test('dayRangeInZone — UTC é o caso trivial (sem deslocamento)', () => {
  const now = new Date('2026-07-30T15:00:00Z');
  const { start, end } = dayRangeInZone(now, 'UTC');
  assert.equal(start.toISOString(), '2026-07-30T00:00:00.000Z');
  assert.equal(end.toISOString(), '2026-07-31T00:00:00.000Z');
});

test('zonedDateString — reflete o dia calendário do timezone, não do UTC', () => {
  const late = new Date('2026-07-31T02:50:00Z'); // ainda 30/jul em SP
  assert.equal(zonedDateString(late, 'America/Sao_Paulo'), '2026-07-30');
  assert.equal(zonedDateString(late, 'UTC'), '2026-07-31'); // em UTC já é 31/jul
});
