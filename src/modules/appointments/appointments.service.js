const { Prisma } = require('@prisma/client');
const prisma = require('../../lib/prisma');
const appointmentsRepository = require('./appointments.repository');
const usersRepository = require('../users/users.repository');
const patientsRepository = require('../patients/patients.repository');
const AppError = require('../../errors/AppError');
const { withAdvisoryLock } = require('../../lib/advisoryLock');
const { toSkipTake, buildMeta } = require('../../lib/pagination');

// Duração máxima permitida no schema (usada para dimensionar a janela de
// busca da detecção de conflito)
const MAX_DURATION_MS = 480 * 60 * 1000;

// Transições de status válidas. COMPLETED / NO_SHOW / CANCELLED são finais.
const TRANSITIONS = {
  SCHEDULED: ['CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'NO_SHOW', 'CANCELLED'],
  COMPLETED: [],
  NO_SHOW: [],
  CANCELLED: [],
};

// Quais status cada role pode aplicar.
// - Recepção gerencia a agenda mas não conclui atendimento (COMPLETED é o
//   evento que gera Payment — fica com quem atendeu ou com o owner).
// - Profissional só mexe na própria agenda (checado à parte).
const STATUS_BY_ROLE = {
  OWNER: ['CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'],
  RECEPTIONIST: ['CONFIRMED', 'NO_SHOW', 'CANCELLED'],
  PROFESSIONAL: ['COMPLETED', 'NO_SHOW'],
};

/** Profissional só enxerga a própria agenda; owner/recepção veem tudo. */
function scopeFilters(requester, filters) {
  if (requester.role === 'PROFESSIONAL') {
    return { ...filters, professionalId: requester.id };
  }
  return filters;
}

async function list(requester, query = {}) {
  const { page = 1, pageSize = 20, ...rest } = query;
  const filters = scopeFilters(requester, {
    ...rest,
    from: rest.from ? new Date(rest.from) : undefined,
    to: rest.to ? new Date(rest.to) : undefined,
  });
  const { skip, take } = toSkipTake({ page, pageSize });
  const [data, total] = await Promise.all([
    appointmentsRepository.findMany(requester.clinicId, { ...filters, skip, take }),
    appointmentsRepository.count(requester.clinicId, filters),
  ]);
  return { data, pagination: buildMeta({ page, pageSize, total }) };
}

async function getById(requester, id) {
  const appointment = await appointmentsRepository.findById(requester.clinicId, id);
  if (!appointment) throw AppError.notFound('Consulta não encontrada');
  if (requester.role === 'PROFESSIONAL' && appointment.professionalId !== requester.id) {
    throw AppError.forbidden('Esta consulta não é da sua agenda');
  }
  return appointment;
}

/** Lança 409 se o horário colidir com outra consulta ativa do profissional. */
async function assertNoConflict(clinicId, professionalId, start, durationMinutes, excludeId, client) {
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  const windowStart = new Date(start.getTime() - MAX_DURATION_MS);

  const nearby = await appointmentsRepository.findActiveInWindow(
    clinicId, professionalId, windowStart, end, excludeId, client
  );

  const conflict = nearby.find((appt) => {
    const apptStart = appt.datetime;
    const apptEnd = new Date(apptStart.getTime() + appt.durationMinutes * 60 * 1000);
    return apptStart < end && apptEnd > start;
  });

  if (conflict) {
    throw AppError.conflict('O profissional já tem consulta neste horário');
  }
}

async function create(requester, data) {
  const professional = await usersRepository.findById(requester.clinicId, data.professionalId);
  if (!professional || professional.role !== 'PROFESSIONAL' || !professional.active) {
    throw AppError.badRequest('Profissional inválido');
  }

  const patient = await patientsRepository.findById(requester.clinicId, data.patientId);
  if (!patient) throw AppError.badRequest('Paciente inválido');

  const start = new Date(data.datetime);

  // Lock + checagem de conflito + escrita na MESMA transação: fecha a
  // janela de corrida entre "ver que está livre" e "gravar" (ver
  // advisoryLock.js). O lock é por professionalId — duas criações para
  // profissionais diferentes não se bloqueiam.
  return prisma.$transaction(async (tx) => {
    await withAdvisoryLock(tx, data.professionalId);
    await assertNoConflict(requester.clinicId, data.professionalId, start, data.durationMinutes, undefined, tx);

    return appointmentsRepository.create(requester.clinicId, {
      professionalId: data.professionalId,
      patientId: data.patientId,
      datetime: start,
      durationMinutes: data.durationMinutes,
      paymentType: data.paymentType,
      value: new Prisma.Decimal(data.value),
    }, tx);
  });
}

/** Remarcação/edição — só enquanto a consulta está ativa (SCHEDULED/CONFIRMED). */
async function update(requester, id, data) {
  const appointment = await getById(requester, id);

  if (!['SCHEDULED', 'CONFIRMED'].includes(appointment.status)) {
    throw AppError.conflict(`Consulta com status ${appointment.status} não pode ser editada`);
  }

  const professionalId = data.professionalId ?? appointment.professionalId;
  if (data.professionalId) {
    const professional = await usersRepository.findById(requester.clinicId, professionalId);
    if (!professional || professional.role !== 'PROFESSIONAL' || !professional.active) {
      throw AppError.badRequest('Profissional inválido');
    }
  }
  if (data.patientId) {
    const patient = await patientsRepository.findById(requester.clinicId, data.patientId);
    if (!patient) throw AppError.badRequest('Paciente inválido');
  }

  const start = data.datetime ? new Date(data.datetime) : appointment.datetime;
  const duration = data.durationMinutes ?? appointment.durationMinutes;
  const needsConflictCheck = Boolean(data.datetime || data.durationMinutes || data.professionalId);

  // Mesma proteção de advisoryLock.js aplicada em create(): lock + checagem
  // + escrita na mesma transação, só quando o horário/profissional muda.
  await prisma.$transaction(async (tx) => {
    if (needsConflictCheck) {
      await withAdvisoryLock(tx, professionalId);
      await assertNoConflict(requester.clinicId, professionalId, start, duration, id, tx);
    }

    await appointmentsRepository.update(requester.clinicId, id, {
      ...(data.professionalId && { professionalId }),
      ...(data.patientId && { patientId: data.patientId }),
      ...(data.datetime && {
        datetime: start,
        // Horário mudou: o lembrete precisa ser reenviado para o novo horário
        reminderSentAt: null,
        // Remarcação volta a aguardar confirmação do paciente
        ...(appointment.status === 'CONFIRMED' && { status: 'SCHEDULED' }),
      }),
      ...(data.durationMinutes && { durationMinutes: duration }),
      ...(data.paymentType && { paymentType: data.paymentType }),
      ...(data.value !== undefined && { value: new Prisma.Decimal(data.value) }),
    }, tx);
  });

  return appointmentsRepository.findById(requester.clinicId, id);
}

/**
 * Transição de status. Ao marcar COMPLETED, gera o Payment na MESMA
 * transação: professionalShare = value * commissionPercent / 100 e
 * clinicShare = restante. O percentual é congelado no Payment
 * (commissionPercentApplied) como trilha de auditoria.
 */
async function setStatus(requester, id, newStatus) {
  const appointment = await getById(requester, id); // já barra profissional em agenda alheia

  if (!STATUS_BY_ROLE[requester.role].includes(newStatus)) {
    throw AppError.forbidden(`Seu perfil não pode marcar consulta como ${newStatus}`);
  }
  if (!TRANSITIONS[appointment.status].includes(newStatus)) {
    throw AppError.conflict(`Transição de ${appointment.status} para ${newStatus} não é permitida`);
  }

  if (newStatus !== 'COMPLETED') {
    await appointmentsRepository.update(requester.clinicId, id, { status: newStatus });
    return appointmentsRepository.findById(requester.clinicId, id);
  }

  // COMPLETED: atualização de status + criação do Payment são atômicas
  const professional = await usersRepository.findById(
    requester.clinicId, appointment.professionalId
  );
  const percent = professional.commissionPercent ?? new Prisma.Decimal(0);
  const value = appointment.value;
  const professionalShare = value.mul(percent).div(100).toDecimalPlaces(2);
  const clinicShare = value.minus(professionalShare);

  await appointmentsRepository.completeWithPayment(id, {
    appointmentId: id,
    amount: value,
    professionalShare,
    clinicShare,
    commissionPercentApplied: percent,
  });

  return appointmentsRepository.findById(requester.clinicId, id);
}

/**
 * Ponto de entrada para o bot de WhatsApp (Baileys) confirmar uma consulta
 * quando o paciente responde "SIM". Não passa pelo middleware HTTP — o bot
 * roda no mesmo processo e chama direto o service.
 */
async function confirmFromWhatsApp(appointmentId) {
  // updateMany com o status na condição faz a checagem "ainda está
  // SCHEDULED?" e a escrita no mesmo comando — sem essa atomicidade, duas
  // respostas "sim" em sequência rápida poderiam ambas passar por um
  // find-then-update separado antes de qualquer uma gravar.
  return appointmentsRepository.confirmIfScheduled(appointmentId);
}

module.exports = {
  list, getById, create, update, setStatus, confirmFromWhatsApp,
  // Exportado para teste unitário direto da matemática de sobreposição
  assertNoConflict,
};
