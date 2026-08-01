const recordsRepository = require('./records.repository');
const appointmentsRepository = require('../appointments/appointments.repository');
const AppError = require('../../errors/AppError');
const { toSkipTake, buildMeta } = require('../../lib/pagination');

/**
 * Controle de acesso ao prontuário — a regra mais sensível do sistema.
 *
 * - OWNER: lê e escreve qualquer prontuário da clínica
 * - PROFESSIONAL: só os prontuários dos próprios atendimentos
 * - RECEPTIONIST: SEM acesso — nem leitura, nem escrita
 *
 * A recepção já é barrada por authorize() nas rotas, mas o service reforça:
 * nenhum caminho aqui devolve conteúdo de prontuário para RECEPTIONIST.
 */
function assertNotReceptionist(requester) {
  if (requester.role === 'RECEPTIONIST') {
    throw AppError.forbidden('Recepção não tem acesso a prontuários');
  }
}

/** Profissional só acessa se for o dono do prontuário. */
function assertCanAccess(requester, record) {
  assertNotReceptionist(requester);
  if (requester.role === 'PROFESSIONAL' && record.professionalId !== requester.id) {
    throw AppError.forbidden('Este prontuário não é seu');
  }
}

async function list(requester, { patientId, page = 1, pageSize = 20 } = {}) {
  assertNotReceptionist(requester);
  // Profissional recebe filtro fixo pelo próprio id; owner vê todos
  const professionalId = requester.role === 'PROFESSIONAL' ? requester.id : undefined;
  const { skip, take } = toSkipTake({ page, pageSize });
  const [data, total] = await Promise.all([
    recordsRepository.findMany(requester.clinicId, { patientId, professionalId, skip, take }),
    recordsRepository.count(requester.clinicId, { patientId, professionalId }),
  ]);
  return { data, pagination: buildMeta({ page, pageSize, total }) };
}

async function getById(requester, id) {
  const record = await recordsRepository.findById(requester.clinicId, id);
  if (!record) throw AppError.notFound('Prontuário não encontrado');
  assertCanAccess(requester, record);
  return record;
}

/**
 * Cria o prontuário de um atendimento. Só o profissional que atendeu (ou o
 * owner) pode registrar. Relação 1:1 com Appointment — segundo registro no
 * mesmo atendimento é bloqueado.
 */
async function create(requester, { appointmentId, notes }) {
  assertNotReceptionist(requester);

  const appointment = await appointmentsRepository.findById(requester.clinicId, appointmentId);
  if (!appointment) throw AppError.badRequest('Atendimento inválido');

  if (requester.role === 'PROFESSIONAL' && appointment.professionalId !== requester.id) {
    throw AppError.forbidden('Você só registra prontuário dos seus atendimentos');
  }

  const existing = await recordsRepository.findByAppointment(requester.clinicId, appointmentId);
  if (existing) throw AppError.conflict('Este atendimento já tem prontuário');

  // O prontuário herda paciente e profissional do atendimento — não confia
  // nesses ids vindos do cliente
  return recordsRepository.create(requester.clinicId, {
    appointmentId,
    patientId: appointment.patientId,
    professionalId: appointment.professionalId,
    notes,
  });
}

async function update(requester, id, { notes }) {
  const record = await getById(requester, id); // já valida acesso
  await recordsRepository.update(requester.clinicId, record.id, { notes });
  return recordsRepository.findById(requester.clinicId, record.id);
}

module.exports = { list, getById, create, update };
