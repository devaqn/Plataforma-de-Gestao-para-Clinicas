const prisma = require('../../lib/prisma');

// Todo método recebe clinicId como primeiro argumento — nenhuma query
// sai daqui sem escopo de tenant.

function findMany(clinicId, { role } = {}) {
  return prisma.user.findMany({
    where: { clinicId, ...(role && { role }) },
    orderBy: { name: 'asc' },
  });
}

function findById(clinicId, id) {
  return prisma.user.findFirst({ where: { id, clinicId } });
}

function create(clinicId, data) {
  return prisma.user.create({ data: { ...data, clinicId } });
}

function update(clinicId, id, data) {
  // updateMany + where composto garante que só atualiza dentro da clínica
  return prisma.user.updateMany({ where: { id, clinicId }, data });
}

module.exports = { findMany, findById, create, update };
