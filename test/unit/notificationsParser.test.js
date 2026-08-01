const { test } = require('node:test');
const assert = require('node:assert/strict');

const notificationsService = require('../../src/modules/notifications/notifications.service');
const appointmentsService = require('../../src/modules/appointments/appointments.service');
const appointmentsRepository = require('../../src/modules/appointments/appointments.repository');
const patientsRepository = require('../../src/modules/patients/patients.repository');
const whatsapp = require('../../src/integrations/whatsapp');

test('normalize — minúsculas, sem espaço nas pontas, sem acento', () => {
  assert.equal(notificationsService.normalize('  SIM  '), 'sim');
  assert.equal(notificationsService.normalize('Não'), 'nao');
  assert.equal(notificationsService.normalize('CONFIRMO'), 'confirmo');
  assert.equal(notificationsService.normalize(''), '');
  assert.equal(notificationsService.normalize(undefined), '');
});

test('parseIntent — variações aceitas de confirmação e cancelamento', () => {
  for (const word of ['sim', 's', 'confirmar', 'confirmo']) {
    assert.equal(notificationsService.parseIntent(word), 'CONFIRM', `"${word}" deveria confirmar`);
  }
  for (const word of ['nao', 'n', 'cancelar', 'cancela']) {
    assert.equal(notificationsService.parseIntent(word), 'CANCEL', `"${word}" deveria cancelar`);
  }
});

test('parseIntent — texto que não é SIM/NÃO é ignorado (null)', () => {
  for (const word of ['oi', 'talvez', 'bom dia', '👍', '']) {
    assert.equal(notificationsService.parseIntent(word), null);
  }
});

test('normalize + parseIntent juntos — "Não " com espaço e maiúscula ainda cancela', () => {
  assert.equal(notificationsService.parseIntent(notificationsService.normalize('Não ')), 'CANCEL');
});

test('handleIncomingReply — telefone desconhecido: nenhuma ação', async (t) => {
  t.mock.method(patientsRepository, 'findByPhoneSuffix', async () => null);
  const sendMessage = t.mock.method(whatsapp, 'sendMessage', async () => {});

  await notificationsService.handleIncomingReply({ phone: '5511900000000', text: 'sim' });

  assert.equal(sendMessage.mock.callCount(), 0);
});

test('handleIncomingReply — paciente sem consulta SCHEDULED futura: nenhuma ação', async (t) => {
  t.mock.method(patientsRepository, 'findByPhoneSuffix', async () => ({ id: 'patient-1' }));
  t.mock.method(appointmentsRepository, 'findNextScheduled', async () => null);
  const sendMessage = t.mock.method(whatsapp, 'sendMessage', async () => {});

  await notificationsService.handleIncomingReply({ phone: '5511999990001', text: 'sim' });

  assert.equal(sendMessage.mock.callCount(), 0);
});

test('handleIncomingReply — texto não reconhecido: nem consulta o banco', async (t) => {
  const findByPhoneSuffix = t.mock.method(patientsRepository, 'findByPhoneSuffix', async () => ({ id: 'patient-1' }));

  await notificationsService.handleIncomingReply({ phone: '5511999990001', text: 'bom dia' });

  assert.equal(findByPhoneSuffix.mock.callCount(), 0);
});

test('handleIncomingReply — "sim" confirma a consulta e avisa o paciente', async (t) => {
  t.mock.method(patientsRepository, 'findByPhoneSuffix', async () => ({ id: 'patient-1' }));
  t.mock.method(appointmentsRepository, 'findNextScheduled', async () => ({ id: 'appt-1', status: 'SCHEDULED' }));
  const confirmFromWhatsApp = t.mock.method(appointmentsService, 'confirmFromWhatsApp', async () => {});
  const sendMessage = t.mock.method(whatsapp, 'sendMessage', async () => {});

  await notificationsService.handleIncomingReply({ phone: '5511999990001', text: 'SIM' });

  assert.equal(confirmFromWhatsApp.mock.calls[0].arguments[0], 'appt-1');
  assert.equal(sendMessage.mock.callCount(), 1);
  assert.match(sendMessage.mock.calls[0].arguments[1], /confirmada/i);
});

test('handleIncomingReply — "não" cancela a consulta e avisa o paciente', async (t) => {
  t.mock.method(patientsRepository, 'findByPhoneSuffix', async () => ({ id: 'patient-1' }));
  t.mock.method(appointmentsRepository, 'findNextScheduled', async () => ({ id: 'appt-1', status: 'SCHEDULED' }));
  const cancel = t.mock.method(appointmentsRepository, 'cancel', async () => {});
  const sendMessage = t.mock.method(whatsapp, 'sendMessage', async () => {});

  await notificationsService.handleIncomingReply({ phone: '5511999990001', text: 'não' });

  assert.equal(cancel.mock.calls[0].arguments[0], 'appt-1');
  assert.match(sendMessage.mock.calls[0].arguments[1], /cancelada/i);
});
