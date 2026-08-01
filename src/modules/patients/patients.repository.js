const prisma = require('../../lib/prisma');

function whereFor(clinicId, { search } = {}) {
  return {
    clinicId,
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ],
    }),
  };
}

function findMany(clinicId, { search, skip, take } = {}) {
  return prisma.patient.findMany({
    where: whereFor(clinicId, { search }),
    orderBy: { name: 'asc' },
    skip,
    take,
  });
}

function count(clinicId, { search } = {}) {
  return prisma.patient.count({ where: whereFor(clinicId, { search }) });
}

function findById(clinicId, id) {
  return prisma.patient.findFirst({ where: { id, clinicId } });
}

function create(clinicId, data) {
  return prisma.patient.create({ data: { ...data, clinicId } });
}

function update(clinicId, id, data) {
  return prisma.patient.updateMany({ where: { id, clinicId }, data });
}

function remove(clinicId, id) {
  return prisma.patient.deleteMany({ where: { id, clinicId } });
}

/**
 * Localiza paciente pelos últimos dígitos do telefone — usado só pelo fluxo
 * de resposta do WhatsApp (notifications.service.js), onde a única
 * identificação disponível é o número que respondeu, sem clinicId/JWT.
 * Sem escopo de clínica de propósito: o número de telefone já é o dado que
 * autentica a origem da mensagem nesse fluxo.
 */
function findByPhoneSuffix(suffix) {
  return prisma.patient.findFirst({ where: { phone: { endsWith: suffix } }, select: { id: true } });
}

module.exports = { findMany, count, findById, create, update, remove, findByPhoneSuffix };
