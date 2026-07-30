const { z } = require('zod');

const registerClinicSchema = z.object({
  clinicName: z.string().min(2, 'Nome da clínica muito curto'),
  ownerName: z.string().min(2, 'Nome muito curto'),
  email: z.string().email('E-mail inválido'),
  password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres'),
});

const loginSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(1, 'Senha obrigatória'),
});

module.exports = { registerClinicSchema, loginSchema };
