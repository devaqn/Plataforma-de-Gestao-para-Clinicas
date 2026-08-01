const prisma = require('../../lib/prisma');

const defaultInclude = {
  patient: { select: { id: true, name: true, phone: true } },
  professional: { select: { id: true, name: true, specialty: true } },
  payment: true,
};

function whereFor(clinicId, { from, to, professionalId, patientId, status } = {}) {
  return {
    clinicId,
    ...(professionalId && { professionalId }),
    ...(patientId && { patientId }),
    ...(status && { status }),
    ...((from || to) && {
      datetime: {
        ...(from && { gte: from }),
        ...(to && { lte: to }),
      },
    }),
  };
}

function findMany(clinicId, { from, to, professionalId, patientId, status, skip, take } = {}) {
  return prisma.appointment.findMany({
    where: whereFor(clinicId, { from, to, professionalId, patientId, status }),
    include: defaultInclude,
    orderBy: { datetime: 'asc' },
    skip,
    take,
  });
}

function count(clinicId, { from, to, professionalId, patientId, status } = {}) {
  return prisma.appointment.count({ where: whereFor(clinicId, { from, to, professionalId, patientId, status }) });
}

function findById(clinicId, id) {
  return prisma.appointment.findFirst({
    where: { id, clinicId },
    include: defaultInclude,
  });
}

/**
 * Consultas ativas do profissional numa janela de tempo — usado pela
 * detecção de conflito. Busca uma janela larga e o service checa a
 * sobreposição exata (datetime + durationMinutes).
 *
 * `client` aceita o client normal (prisma) ou uma transação (tx) — quem
 * chama dentro de uma transação passa `tx` para que a leitura enxergue o
 * mesmo advisory lock/snapshot da escrita que vem em seguida.
 */
function findActiveInWindow(clinicId, professionalId, windowStart, windowEnd, excludeId, client = prisma) {
  return client.appointment.findMany({
    where: {
      clinicId,
      professionalId,
      status: { in: ['SCHEDULED', 'CONFIRMED', 'COMPLETED'] },
      datetime: { gte: windowStart, lt: windowEnd },
      ...(excludeId && { id: { not: excludeId } }),
    },
    select: { id: true, datetime: true, durationMinutes: true },
  });
}

function create(clinicId, data, client = prisma) {
  return client.appointment.create({
    data: { ...data, clinicId },
    include: defaultInclude,
  });
}

function update(clinicId, id, data, client = prisma) {
  return client.appointment.updateMany({ where: { id, clinicId }, data });
}

/**
 * Marca a consulta como COMPLETED e cria o Payment correspondente numa
 * única transação — efeito colateral atômico de "atendimento concluído"
 * (ver appointments.service.js:setStatus). Fica no repository, como todo
 * acesso direto ao Prisma, para manter a camada de service livre de client
 * de banco (e testável mockando só esta função).
 */
function completeWithPayment(id, paymentData) {
  return prisma.$transaction([
    prisma.appointment.update({ where: { id }, data: { status: 'COMPLETED' } }),
    prisma.payment.create({ data: paymentData }),
  ]);
}

// As três funções abaixo são usadas só pelo fluxo de resposta do WhatsApp
// (notifications.service.js / confirmFromWhatsApp), onde a consulta já foi
// localizada por id — sem clinicId de propósito, pelo mesmo motivo de
// findByPhoneSuffix em patients.repository.js.

function findNextScheduled(patientId) {
  return prisma.appointment.findFirst({
    where: { patientId, status: 'SCHEDULED', datetime: { gte: new Date() } },
    orderBy: { datetime: 'asc' },
  });
}

function confirmIfScheduled(id) {
  return prisma.appointment.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'CONFIRMED' } });
}

function cancel(id) {
  return prisma.appointment.update({ where: { id }, data: { status: 'CANCELLED' } });
}

module.exports = {
  findMany, count, findById, findActiveInWindow, create, update, completeWithPayment, defaultInclude,
  findNextScheduled, confirmIfScheduled, cancel,
};
