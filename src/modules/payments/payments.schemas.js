const { z } = require('zod');

// Registra o pagamento/repasse: define o método e marca como quitado.
const settlePaymentSchema = z.object({
  method: z.string().min(2, 'Informe o método (ex: PIX, dinheiro, cartão)'),
  // Data do pagamento; default = agora (resolvido no service)
  paidAt: z.string().datetime({ offset: true }).optional(),
});

module.exports = { settlePaymentSchema };
