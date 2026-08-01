const patientsRepository = require('./patients.repository');
const AppError = require('../../errors/AppError');
const { toSkipTake, buildMeta } = require('../../lib/pagination');

function toDate(birthDate) {
  return birthDate ? new Date(`${birthDate}T00:00:00.000Z`) : null;
}

async function list(requester, { search, page = 1, pageSize = 20 } = {}) {
  const { skip, take } = toSkipTake({ page, pageSize });
  const [data, total] = await Promise.all([
    patientsRepository.findMany(requester.clinicId, { search, skip, take }),
    patientsRepository.count(requester.clinicId, { search }),
  ]);
  return { data, pagination: buildMeta({ page, pageSize, total }) };
}

async function getById(requester, id) {
  const patient = await patientsRepository.findById(requester.clinicId, id);
  if (!patient) throw AppError.notFound('Paciente não encontrado');
  return patient;
}

async function create(requester, data) {
  return patientsRepository.create(requester.clinicId, {
    name: data.name,
    phone: data.phone,
    birthDate: toDate(data.birthDate),
  });
}

async function update(requester, id, data) {
  await getById(requester, id); // 404 se não existir na clínica
  await patientsRepository.update(requester.clinicId, id, {
    ...(data.name !== undefined && { name: data.name }),
    ...(data.phone !== undefined && { phone: data.phone }),
    ...(data.birthDate !== undefined && { birthDate: toDate(data.birthDate) }),
  });
  return patientsRepository.findById(requester.clinicId, id);
}

async function remove(requester, id) {
  await getById(requester, id);
  // Se o paciente tiver consultas/prontuários, o Postgres bloqueia por FK
  // e o errorHandler devolve 409 — histórico clínico não é apagado em cascata.
  await patientsRepository.remove(requester.clinicId, id);
}

module.exports = { list, getById, create, update, remove };
