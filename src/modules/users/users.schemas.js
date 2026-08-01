const { z } = require('zod');
const { paginationQuerySchema } = require('../../lib/pagination');

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres'),
  // OWNER adicional não é criado por aqui — uma clínica tem um dono no MVP
  role: z.enum(['RECEPTIONIST', 'PROFESSIONAL']),
  specialty: z.string().min(2).optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  specialty: z.string().min(2).nullable().optional(),
  commissionPercent: z.number().min(0).max(100).nullable().optional(),
  active: z.boolean().optional(),
});

const listUsersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(['OWNER', 'RECEPTIONIST', 'PROFESSIONAL']).optional(),
});

module.exports = { createUserSchema, updateUserSchema, listUsersQuerySchema };
