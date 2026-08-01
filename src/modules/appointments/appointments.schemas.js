const { z } = require('zod');
const { paginationQuerySchema } = require('../../lib/pagination');

// ISO 8601 com offset (ex: "2026-07-22T14:00:00-03:00" ou em UTC com "Z")
const isoDatetime = z.string().datetime({ offset: true, message: 'Use data ISO 8601 com offset' });

// Valor monetário como STRING (ex: "150.00"), não number: um float JSON
// (0.1 + 0.2 = 0.30000000000000004) pode corromper o valor antes mesmo de
// chegar ao Prisma.Decimal. Regex aceita inteiro ou até 2 casas decimais,
// sem sinal (o schema já é "não-negativo" por construção).
const money = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, 'Valor monetário inválido — use algo como "150.00"');

const createAppointmentSchema = z.object({
  professionalId: z.string().uuid(),
  patientId: z.string().uuid(),
  datetime: isoDatetime,
  durationMinutes: z.number().int().min(5).max(480).default(60),
  paymentType: z.enum(['PARTICULAR', 'CONVENIO']),
  value: money,
});

// Remarcação/edição: qualquer subconjunto dos campos
const updateAppointmentSchema = createAppointmentSchema.partial();

const updateStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']),
});

const listAppointmentsQuerySchema = paginationQuerySchema.extend({
  from: isoDatetime.optional(),
  to: isoDatetime.optional(),
  professionalId: z.string().uuid().optional(),
  patientId: z.string().uuid().optional(),
  status: z.enum(['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']).optional(),
});

module.exports = {
  createAppointmentSchema,
  updateAppointmentSchema,
  updateStatusSchema,
  listAppointmentsQuerySchema,
};
