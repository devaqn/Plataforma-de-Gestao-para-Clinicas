const bcrypt = require('bcryptjs');
const usersRepository = require('./users.repository');
const AppError = require('../../errors/AppError');
const { toSkipTake, buildMeta } = require('../../lib/pagination');

/**
 * Remove campos sensíveis antes de devolver um usuário na API.
 * commissionPercent é dado financeiro: só o OWNER e o próprio profissional
 * podem ver.
 */
function sanitize(user, requester) {
  const { passwordHash, commissionPercent, ...safe } = user;
  const canSeeCommission = requester.role === 'OWNER' || requester.id === user.id;
  return canSeeCommission ? { ...safe, commissionPercent } : safe;
}

async function list(requester, { role, page = 1, pageSize = 20 } = {}) {
  const { skip, take } = toSkipTake({ page, pageSize });
  const [users, total] = await Promise.all([
    usersRepository.findMany(requester.clinicId, { role, skip, take }),
    usersRepository.count(requester.clinicId, { role }),
  ]);
  return { data: users.map((u) => sanitize(u, requester)), pagination: buildMeta({ page, pageSize, total }) };
}

async function getById(requester, id) {
  // OWNER vê qualquer usuário da clínica; os demais só o próprio cadastro
  if (requester.role !== 'OWNER' && requester.id !== id) {
    throw AppError.forbidden();
  }
  const user = await usersRepository.findById(requester.clinicId, id);
  if (!user) throw AppError.notFound('Usuário não encontrado');
  return sanitize(user, requester);
}

async function create(requester, data) {
  if (data.role !== 'PROFESSIONAL' && (data.specialty || data.commissionPercent != null)) {
    throw AppError.badRequest('specialty e commissionPercent são exclusivos de PROFESSIONAL');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await usersRepository.create(requester.clinicId, {
    name: data.name,
    email: data.email.toLowerCase(),
    passwordHash,
    role: data.role,
    specialty: data.specialty ?? null,
    commissionPercent: data.commissionPercent ?? null,
  });
  return sanitize(user, requester);
}

async function update(requester, id, data) {
  const existing = await usersRepository.findById(requester.clinicId, id);
  if (!existing) throw AppError.notFound('Usuário não encontrado');

  if (existing.role !== 'PROFESSIONAL' && (data.specialty || data.commissionPercent != null)) {
    throw AppError.badRequest('specialty e commissionPercent são exclusivos de PROFESSIONAL');
  }
  if (existing.role === 'OWNER' && data.active === false) {
    throw AppError.badRequest('O OWNER não pode ser desativado');
  }

  await usersRepository.update(requester.clinicId, id, data);
  const updated = await usersRepository.findById(requester.clinicId, id);
  return sanitize(updated, requester);
}

module.exports = { list, getById, create, update, sanitize };
