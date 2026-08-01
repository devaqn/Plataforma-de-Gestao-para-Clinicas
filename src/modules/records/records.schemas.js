const { z } = require('zod');
const { paginationQuerySchema } = require('../../lib/pagination');

const createRecordSchema = z.object({
  appointmentId: z.string().uuid(),
  notes: z.string().min(1, 'O prontuário não pode ser vazio'),
});

const updateRecordSchema = z.object({
  notes: z.string().min(1, 'O prontuário não pode ser vazio'),
});

const listRecordsQuerySchema = paginationQuerySchema.extend({
  patientId: z.string().uuid().optional(),
});

module.exports = { createRecordSchema, updateRecordSchema, listRecordsQuerySchema };
