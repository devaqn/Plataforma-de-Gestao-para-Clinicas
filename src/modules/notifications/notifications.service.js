const prisma = require('../../lib/prisma');
const whatsapp = require('../../integrations/whatsapp');
const appointmentsService = require('../appointments/appointments.service');
const env = require('../../config/env');

// Janela do lembrete: consultas que começam entre 23h e 24h a partir de agora.
// O job roda de tempos em tempos e pega cada consulta uma vez (reminderSentAt).
const REMINDER_MIN_MS = 23 * 60 * 60 * 1000;
const REMINDER_MAX_MS = 24 * 60 * 60 * 1000;

function formatDateTime(date) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: env.defaultTimezone,
  }).format(date);
}

function buildConfirmationMessage(appointment) {
  const quando = formatDateTime(appointment.datetime);
  return (
    `Olá, ${appointment.patient.name}! ` +
    `Lembrete da sua consulta com ${appointment.professional.name} ` +
    `em ${quando}.\n` +
    `Responda *SIM* para confirmar ou *NÃO* para cancelar.`
  );
}

/**
 * Busca consultas na janela de ~24h que ainda não receberam lembrete e
 * envia a confirmação por WhatsApp. Marca reminderSentAt para não repetir.
 *
 * Idempotente por consulta: se o envio falhar, reminderSentAt não é gravado
 * e a consulta entra de novo na próxima rodada do job.
 */
async function sendDueReminders(now = new Date()) {
  const windowStart = new Date(now.getTime() + REMINDER_MIN_MS);
  const windowEnd = new Date(now.getTime() + REMINDER_MAX_MS);

  const dueAppointments = await prisma.appointment.findMany({
    where: {
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      reminderSentAt: null,
      datetime: { gte: windowStart, lte: windowEnd },
    },
    include: {
      patient: { select: { id: true, name: true, phone: true } },
      professional: { select: { id: true, name: true } },
    },
  });

  let sent = 0;
  for (const appointment of dueAppointments) {
    try {
      await whatsapp.sendMessage(appointment.patient.phone, buildConfirmationMessage(appointment));
      await prisma.appointment.update({
        where: { id: appointment.id },
        data: { reminderSentAt: new Date() },
      });
      sent += 1;
    } catch (err) {
      // Não interrompe o lote — loga e segue para os demais
      console.error(`[reminders] falha ao enviar para consulta ${appointment.id}:`, err.message);
    }
  }

  if (dueAppointments.length) {
    console.log(`[reminders] ${sent}/${dueAppointments.length} lembretes enviados`);
  }
  return { candidates: dueAppointments.length, sent };
}

/**
 * Interpreta uma resposta recebida do paciente e confirma/cancela a próxima
 * consulta agendada dele. Registrado como handler no adapter de WhatsApp.
 *
 * Encontra o paciente pelo telefone e age sobre a consulta futura mais
 * próxima que ainda está SCHEDULED (aguardando confirmação).
 */
async function handleIncomingReply({ phone, text }) {
  const normalized = normalize(text);
  const intent = parseIntent(normalized);
  if (!intent) return; // resposta que não é SIM/NÃO — ignorada no MVP

  const digits = String(phone).replace(/\D/g, '');
  // Match por final do telefone tolera diferenças de DDI/formatação
  const patient = await prisma.patient.findFirst({
    where: { phone: { endsWith: digits.slice(-8) } },
    select: { id: true },
  });
  if (!patient) return;

  const appointment = await prisma.appointment.findFirst({
    where: { patientId: patient.id, status: 'SCHEDULED', datetime: { gte: new Date() } },
    orderBy: { datetime: 'asc' },
  });
  if (!appointment) return;

  if (intent === 'CONFIRM') {
    await appointmentsService.confirmFromWhatsApp(appointment.id);
    await whatsapp.sendMessage(phone, 'Consulta confirmada! Até lá. 🙌');
  } else {
    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: 'CANCELLED' },
    });
    await whatsapp.sendMessage(phone, 'Consulta cancelada. Se precisar, é só remarcar. 👍');
  }
}

function normalize(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, ''); // remove acentos (marcas combinantes)
}

function parseIntent(normalized) {
  if (['sim', 's', 'confirmar', 'confirmo'].includes(normalized)) return 'CONFIRM';
  if (['nao', 'n', 'cancelar', 'cancela'].includes(normalized)) return 'CANCEL';
  return null;
}

/** Liga o handler de respostas ao adapter — chamado uma vez no boot. */
function registerInboundHandler() {
  whatsapp.onMessage(handleIncomingReply);
}

module.exports = {
  sendDueReminders,
  handleIncomingReply,
  registerInboundHandler,
  buildConfirmationMessage,
  // Exportados para teste unitário direto (funções puras de parsing)
  normalize,
  parseIntent,
};
