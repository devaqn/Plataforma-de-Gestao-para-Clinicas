const { z } = require('zod');

// Período do relatório: mês/ano. Default = mês corrente (resolvido no service).
const monthlyReportQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

module.exports = { monthlyReportQuerySchema };
