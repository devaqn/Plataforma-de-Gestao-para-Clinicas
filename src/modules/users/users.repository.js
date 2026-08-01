const prisma = require('../../lib/prisma');

// Todo método recebe clinicId como primeiro argumento — nenhuma query
// sai daqui sem escopo de tenant.

function findMany(clinicId, { role, skip, take } = {}) {
  return prisma.user.findMany({
    where: { clinicId, ...(role && { role }) },
    orderBy: { name: 'asc' },
    skip,
    take,
  });
}

function count(clinicId, { role } = {}) {
  return prisma.user.count({ where: { clinicId, ...(role && { role }) } });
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

/**
 * Exceção deliberada à regra "todo método recebe clinicId": usada só pelo
 * middleware authenticate, que ainda não SABE o clinicId — é exatamente o
 * que esta busca (pelo `sub` do JWT) devolve. Não usar em nenhum outro lugar.
 */
function findByIdForAuth(id) {
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, clinicId: true, role: true, name: true, active: true, tokenVersion: true },
  });
}

module.exports = { findMany, count, findById, create, update, findByIdForAuth };
