const prisma = require('../../lib/prisma');

const defaultInclude = {
  patient: { select: { id: true, name: true } },
  professional: { select: { id: true, name: true, specialty: true } },
  appointment: { select: { id: true, datetime: true, status: true } },
};

function whereFor(clinicId, { patientId, professionalId } = {}) {
  return {
    clinicId,
    ...(patientId && { patientId }),
    ...(professionalId && { professionalId }),
  };
}

// professionalId opcional restringe ao dono do prontuário (profissional
// só enxerga os próprios). Owner chama sem esse filtro.
function findMany(clinicId, { patientId, professionalId, skip, take } = {}) {
  return prisma.medicalRecord.findMany({
    where: whereFor(clinicId, { patientId, professionalId }),
    include: defaultInclude,
    orderBy: { createdAt: 'desc' },
    skip,
    take,
  });
}

function count(clinicId, { patientId, professionalId } = {}) {
  return prisma.medicalRecord.count({ where: whereFor(clinicId, { patientId, professionalId }) });
}

function findById(clinicId, id) {
  return prisma.medicalRecord.findFirst({
    where: { id, clinicId },
    include: defaultInclude,
  });
}

function findByAppointment(clinicId, appointmentId) {
  return prisma.medicalRecord.findFirst({ where: { clinicId, appointmentId } });
}

function create(clinicId, data) {
  return prisma.medicalRecord.create({
    data: { ...data, clinicId },
    include: defaultInclude,
  });
}

function update(clinicId, id, data) {
  return prisma.medicalRecord.updateMany({ where: { id, clinicId }, data });
}

module.exports = { findMany, count, findById, findByAppointment, create, update };
