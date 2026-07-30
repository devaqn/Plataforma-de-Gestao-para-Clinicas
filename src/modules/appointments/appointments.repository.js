const prisma = require('../../lib/prisma');

const defaultInclude = {
  patient: { select: { id: true, name: true, phone: true } },
  professional: { select: { id: true, name: true, specialty: true } },
  payment: true,
};

function findMany(clinicId, { from, to, professionalId, patientId, status } = {}) {
  return prisma.appointment.findMany({
    where: {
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
    },
    include: defaultInclude,
    orderBy: { datetime: 'asc' },
  });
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

module.exports = { findMany, findById, findActiveInWindow, create, update, defaultInclude };
