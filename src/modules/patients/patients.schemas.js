const { z } = require('zod');

const patientBody = z.object({
  name: z.string().min(2, 'Nome muito curto'),
  phone: z.string().min(8, 'Telefone inválido'),
  // Data de nascimento como "YYYY-MM-DD"
  birthDate: z.string().date('Use o formato YYYY-MM-DD').optional().nullable(),
});

const createPatientSchema = patientBody;
const updatePatientSchema = patientBody.partial();

const listPatientsQuerySchema = z.object({
  // Busca por nome ou telefone (contains, case-insensitive)
  search: z.string().optional(),
});

module.exports = { createPatientSchema, updatePatientSchema, listPatientsQuerySchema };
