// Dados de exemplo compartilhados pelos testes unitários. Não toca banco —
// só objetos simples imitando o formato que o Prisma devolveria.

const { Prisma } = require('@prisma/client');

const CLINIC_ID = 'clinic-1';

const owner = { id: 'user-owner', clinicId: CLINIC_ID, role: 'OWNER', name: 'Ana' };
const receptionist = { id: 'user-recep', clinicId: CLINIC_ID, role: 'RECEPTIONIST', name: 'Bruno' };
const professional = { id: 'user-prof-1', clinicId: CLINIC_ID, role: 'PROFESSIONAL', name: 'Dra. Carla' };
const otherProfessional = { id: 'user-prof-2', clinicId: CLINIC_ID, role: 'PROFESSIONAL', name: 'Dr. Diego' };

const professionalRecord = {
  id: professional.id,
  clinicId: CLINIC_ID,
  role: 'PROFESSIONAL',
  name: 'Dra. Carla',
  specialty: 'Fisioterapia',
  active: true,
  commissionPercent: null, // sobrescrito por teste quando relevante
};

const patient = { id: 'patient-1', clinicId: CLINIC_ID, name: 'João Souza', phone: '5511999990001' };

function makeAppointment(overrides = {}) {
  return {
    id: 'appt-1',
    clinicId: CLINIC_ID,
    professionalId: professional.id,
    patientId: patient.id,
    datetime: new Date('2026-08-01T13:00:00.000Z'),
    durationMinutes: 60,
    status: 'SCHEDULED',
    paymentType: 'PARTICULAR',
    value: new Prisma.Decimal(100),
    ...overrides,
  };
}

module.exports = {
  CLINIC_ID,
  owner,
  receptionist,
  professional,
  otherProfessional,
  professionalRecord,
  patient,
  makeAppointment,
};
