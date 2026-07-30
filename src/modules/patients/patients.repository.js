const prisma = require('../../lib/prisma');

function findMany(clinicId, { search } = {}) {
  return prisma.patient.findMany({
    where: {
      clinicId,
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search } },
        ],
      }),
    },
    orderBy: { name: 'asc' },
  });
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

module.exports = { findMany, findById, create, update, remove };
